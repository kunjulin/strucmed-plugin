/**
 * 表單橋接：APP（外層）操作同源 iframe 內的表單頁（TempHtml）。
 * 擴充面板（src/panels/）只透過這個介面讀寫表單，不要自己碰 iframe 的 DOM，平台改版時只需要改這一個檔。
 *
 * 依賴的表單頁行為（平台 web/js/TempHtml.js；改版時對照這幾點）：
 *  - SetValueByID(itemid, value)：寫欄位，但不觸發 Calx 重算，所以 setValue 之後一定要 recalc。
 *  - performActionByID(itemid)：執行按鈕的巨集；不回傳 Promise。管線結束時記 console.log('Final result: …')，
 *    失敗時記 console.error('Error executing PIPLINE steps…')。runAction 暫時攔截表單頁的 console 判斷完成，結束後還原。
 *  - 欄位元素帶 itemid 屬性；核取方塊的選項是其下的 input[type=checkbox]，value 是選項文字。
 *  - SaveDoc()：存檔。
 * itemid 是表單定義裡的編號：編輯器「重新編號」會改掉它，對應表（app.config.json 的 panels）要跟著改。
 */

export interface FormBridge {
  /** 表單頁是否已載入到可以操作。 */
  ready: () => boolean;
  /** 讀欄位：輸入類欄位回 value，其他回顯示文字；找不到回空字串。 */
  read: (itemid: number) => string;
  /** 寫一個或多個欄位後重算；表單尚未載入回 false。 */
  setValues: (values: Record<number, string>) => boolean;
  /** 勾選核取方塊的某個選項（已勾選就不動）後重算；找不到選項回 false。 */
  checkOption: (itemid: number, option: string) => boolean;
  /** 執行巨集按鈕並等它跑完；失敗或逾時 reject。 */
  runAction: (itemid: number, timeoutMs?: number) => Promise<void>;
  /** 存檔（與「提交表單」相同）；表單尚未載入回 false。 */
  save: () => boolean;
}

type FormWindow = Window & {
  console: Console;
  SetValueByID?: (id: number, val: string) => void;
  performActionByID?: (id: number) => void;
  SaveDoc?: () => void;
  savedoc?: () => void;
  targetid?: string;
  $?: (selector: string) => { calx?: (command: string) => unknown } | null;
};

const DONE_PREFIX = 'Final result: ';
const FAIL_PREFIX = 'Error executing PIPLINE steps';
export const DEFAULT_ACTION_TIMEOUT_MS = 180_000;

const recalc = (win: FormWindow): void => {
  try {
    const container = win.$ && win.targetid ? win.$(win.targetid) : null;
    if (container && typeof container.calx === 'function') {
      container.calx('refresh');
      container.calx('calculate');
    }
  } catch {
    // 表單沒有計算式時 calx 可能不存在
  }
};

/** getWindow 每次呼叫時取目前的 iframe 視窗（表單重新載入後會換一個）。 */
export const createFormBridge = (getWindow: () => Window | null | undefined): FormBridge => {
  const formWindow = () => getWindow() as FormWindow | null | undefined;

  const read = (itemid: number): string => {
    const el = formWindow()?.document.querySelector(`[itemid='${Number(itemid)}']`) as HTMLInputElement | HTMLElement | null;
    if (!el) return '';
    return 'value' in el && typeof el.value === 'string' ? el.value : el.textContent ?? '';
  };

  const setValues = (values: Record<number, string>): boolean => {
    const win = formWindow();
    if (!win || typeof win.SetValueByID !== 'function') return false;
    for (const [id, value] of Object.entries(values)) win.SetValueByID(Number(id), value);
    recalc(win);
    return true;
  };

  const checkOption = (itemid: number, option: string): boolean => {
    const win = formWindow();
    const inputs = win?.document.querySelectorAll<HTMLInputElement>(`[itemid='${Number(itemid)}'] input[type='checkbox']`);
    const target = inputs ? Array.from(inputs).find(i => i.value === option) : undefined;
    if (!win || !target) return false;
    if (!target.checked) target.click();
    recalc(win);
    return true;
  };

  const runAction = (itemid: number, timeoutMs = DEFAULT_ACTION_TIMEOUT_MS): Promise<void> => new Promise((resolve, reject) => {
    const win = formWindow();
    if (!win || typeof win.performActionByID !== 'function') { reject(new Error('表單尚未載入完成')); return; }
    const con = win.console;
    const originalLog = con.log;
    const originalError = con.error;
    let finished = false;
    let timer = 0;
    const finish = (err?: Error) => {
      if (finished) return;
      finished = true;
      con.log = originalLog;
      con.error = originalError;
      window.clearTimeout(timer);
      if (err) reject(err); else resolve();
    };
    con.log = (...args: unknown[]) => {
      originalLog.apply(con, args);
      if (typeof args[0] === 'string' && args[0].startsWith(DONE_PREFIX)) finish();
    };
    con.error = (...args: unknown[]) => {
      originalError.apply(con, args);
      if (typeof args[0] === 'string' && args[0].startsWith(FAIL_PREFIX)) finish(new Error('巨集執行失敗'));
    };
    timer = window.setTimeout(() => finish(new Error('等候巨集完成逾時')), timeoutMs);
    try {
      win.performActionByID(itemid);
    } catch (err) {
      finish(err instanceof Error ? err : new Error(String(err)));
    }
  });

  const save = (): boolean => {
    const win = formWindow();
    if (!win) return false;
    if (typeof win.SaveDoc === 'function') { win.SaveDoc(); return true; }
    if (typeof win.savedoc === 'function') { win.savedoc(); return true; }
    return false;
  };

  const ready = (): boolean => typeof formWindow()?.SetValueByID === 'function';

  return { ready, read, setValues, checkOption, runAction, save };
};
