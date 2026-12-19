// form_validate — checks the editor does NOT perform (round-trip verified).
// v1：以 formtree 遞迴走訪（表格格、圖示、群組子項），參照檢查涵蓋 further / reference /
// actionID / furActionID / 計算式與巨集中的 A<n>。
// 嚴重度：本工具新增或修改的部分 → error；既有表單原封保留的部分 → warning（標示「原表單既有」）。
// v0.2：計算式、巨集、HIS 參照的檢查（scriptlint）也依同一套分級；修改類別為 formula。
import { MOUNT_TYPES, TAB_TYPES, LAYOUT_ROW_MAX, LAYOUT_RUNTIME_VER, areaMount, areaLayout, RUNTIME_ROLE, DATATYPES_ALL, ATTACH_KINDS, cellKind, isNoPatient, iotOptionFields, NOPATIENT_CODE, NOPATIENT_SUBJECT, appListOf, APPLIST_RULE_TEXT, TEMPLATE_ID_RE } from './model.mjs';
import { walk, isControl, isArea, referencesOf, areaNode } from './formtree.mjs';
import { lintFormula, lintMacro, lintHisQuery, lintPrompt, platformSplit } from './scriptlint.mjs';
import * as dc from './dictcomment.mjs';
import { captions } from './formula-explain.mjs';
import { suggest, unitOf } from './dictsuggest.mjs';
import { checkSnippets, renderSnippets, scanCustomJs, scriptFunctions } from './script-snippets.mjs';
import { enabled } from './flags.mjs';
import * as embed from './embed.mjs';
import * as PHI from './phi.mjs';
import { firstUnstorable, SUBSTITUTES } from './cp950.mjs';

// 整張 draft 的 embed 檢查（平台 StrucEmbed.validateForm）：以輸出時的 GetData 形狀走訪，回 [{ itemid, code, message }]
export function embedFindings(draft) {
  return embed.validateForm(draft.areas.map(areaNode));
}
// form_add_area／form_update_area 當下就拒絕的 embed 錯誤；E_EMBED_INPUT／E_EMBED_OUTPUT_MISSING 可延後（欄位常在區塊之後才建）
export const EMBED_DEFERRABLE = new Set(['E_EMBED_INPUT', 'E_EMBED_OUTPUT_MISSING']);

// ── 區塊排版屬性 mount、layout（平台 web/js/scripts.js 的 AreaLayoutErrors，編輯器保存前同一組檢查；另加「排在頁籤之後」）──
// 回 { findings: [{ code, message, itemid, fresh }], mounted, rows, used }；fresh：本工具新增或改過排版的區塊（error），原表單原封保留的（warning）
export function layoutFindings(draft) {
  const out = [];
  const nodes = draft.areas.map(a => ({ a, n: areaNode(a), fresh: !a.imported || !!a.layoutTouched }));
  const byId = new Map(nodes.map((x, i) => [String(x.n.itemid), { ...x, i }]));
  const rows = new Map();
  let lastRow = null;
  nodes.forEach(({ a, n, fresh }, i) => {
    const name = `區塊 #${n.itemid}`;
    const push = (code, message, f = fresh) => out.push({ code, message: `${name}：${message}`, itemid: Number(n.itemid), fresh: f });
    const mount = areaMount(a), layout = areaLayout(a);
    if (mount) {
      const host = byId.get(String(mount.tab));
      if (!MOUNT_TYPES.includes(n.itemtype)) push('E_MOUNT_TYPE', `只有文字區塊（form）、固定表格（formtable）可以放入頁籤（這個區塊是 ${n.itemtype}）`);
      if (!host || !TAB_TYPES.includes(host.n.itemtype)) push('E_MOUNT_TARGET', `要放入的頁籤區塊 #${mount.tab} ${host ? `是 ${host.n.itemtype}，不是頁籤（tab1／tab2）` : '不存在'}；runtime 找不到時區塊留在原位`);
      else {
        const pages = host.n.item || [];
        if (!pages.some(p => p.pageid !== undefined && String(p.pageid) === String(mount.page))) push('E_MOUNT_PAGE', `頁籤 #${mount.tab} 沒有這一頁（${mount.page === undefined || mount.page === null || mount.page === '' ? '沒有指定 page' : mount.page}）；可用的頁：${pages.map(p => `${p.pageid === undefined ? '（無 pageid）' : p.pageid}（${p.datatitle || ''}）`).join('、')}。請 form_update_area 重新指定 mount`, fresh || !!host.a.layoutTouched);
        if (host.i > i) push('E_MOUNT_ORDER', `放入頁籤的區塊必須排在頁籤區塊 #${mount.tab} 之後（目前排在它前面）`);
        if (areaMount(host.a)) push('E_MOUNT_TARGET', `頁籤區塊 #${mount.tab} 本身也放進了別的頁籤：不支援巢狀`);
      }
      if (layout) push('E_MOUNT_LAYOUT', '放入頁籤的區塊不能再設定左右並排（layout）');
      return;                                         // 掛載的區塊不算在相鄰關係裡
    }
    const rowid = layout && layout.row !== undefined && layout.row !== null && String(layout.row) !== '' ? String(layout.row) : null;
    if (rowid !== null) {
      const r = rows.get(rowid) || rows.set(rowid, { count: 0, span: 0, fresh: false, ids: [] }).get(rowid);
      if (r.count && lastRow !== rowid) push('E_LAYOUT_ADJACENT', `同一列（${rowid}）的區塊必須相鄰（中間不能隔著其他區塊；放入頁籤的區塊不算）`);
      r.count++; r.fresh = r.fresh || fresh; r.ids.push(n.itemid);
      const span = parseInt(layout.span, 10);
      if (!(span >= 1 && span <= 12)) push('E_LAYOUT_SPAN', `寬度（layout.span）必須是 1～12（目前 ${layout.span}）`);
      r.span += span || 0;
      if (n.itemtype === 'embed' && String(n.height || '') === 'fill') push('E_LAYOUT_EMBED_FILL', '高度填滿視窗的嵌入頁不能左右並排');
    }
    lastRow = rowid;
  });
  for (const [k, r] of rows) {
    const who = `列 ${k}（區塊 ${r.ids.map(i => '#' + i).join('、')}）`;
    const push = (code, message) => out.push({ code, message: `${who}：${message}`, itemid: Number(r.ids[0]), fresh: r.fresh });
    if (r.count < 2) push('E_LAYOUT_ROW_SINGLE', '只有一個區塊：請取消並排（form_update_area layout:false），或讓相鄰的區塊用同一個 row');
    else if (r.count > LAYOUT_ROW_MAX) push('E_LAYOUT_ROW_MAX', `一列最多 ${LAYOUT_ROW_MAX} 個區塊（目前 ${r.count} 個）`);
    else if (r.span !== 12) push('E_LAYOUT_ROW_SUM', `寬度合計必須是 12（目前 ${r.span}）`);
  }
  const used = nodes.filter(x => areaMount(x.a) || areaLayout(x.a));
  return { findings: out, mounted: used.filter(x => areaMount(x.a)).map(x => Number(x.n.itemid)), rows: [...rows.keys()], used: used.length };
}

// 由 scriptlint 以更精確的訊息回報的參照種類
const SCRIPT_REF_KINDS = new Set(['formula', 'actionScript', 'target', 'actionID']);
const TEXT_TARGETS = ['textarea', 'textbox', 'label'];

// 單一控制項的計算式／巨集／HIS 參照檢查（validate 與新增、修改工具共用）
export function scriptFindings(c, ctlMap, policy = {}, tableIds = null, scriptFns = null) {
  const ctx = { controls: ctlMap, policy, self: c.itemid, tableIds, scriptFunctions: scriptFns };
  const found = [], ai = [];
  let formulaRefs = null, macroIds = false;
  if (c.formula && (c.datatype === 'label' || c.datatype === 'imgbox')) {
    const r = lintFormula(c.formula, ctx, { context: 'formula', what: c.datatype === 'label' ? '計算式' : '圖片函數網址' });
    found.push(...r.findings);
    if (c.datatype === 'label') formulaRefs = r.refs;
    // 計算式裡的附件容器 id（ATTACHCOUNT(2)）是數字不是 A<n>：編輯器「重新編號」不會更新它（2026-11-15 以真實編輯器實測）
    if (/ATTACH(COUNT|TEXT)\s*\(/i.test(c.formula)) macroIds = true;
    if (c.datatype === 'label' && c.format !== 'formula') found.push({ code: 'E_FORMULA_FORMAT', level: 'error', message: `format 是「${c.format || '（空）'}」但 formula 不是空的：runtime 仍會計算它（TempHtml.js:4368）` });
  }
  if (c.datatype === 'label' && c.format === 'formula' && !String(c.formula || '').trim()) found.push({ code: 'E_FORMULA_EMPTY', level: 'error', message: '計算式是空的：請用 form_update_control 補上 formula' });
  if (c.datatype === 'label' && c.format === 'hisquery') found.push(...lintHisQuery(c.hisquery).findings);
  const emptyAction = (c.datatype === 'action' || c.datatype === 'action2') && !String(c.actionScript || '').trim();
  if (emptyAction) found.push({ code: 'E_ACTION_EMPTY', level: 'error', message: `${c.datatype === 'action' ? '巨集按鈕' : 'LLM 按鈕'}的腳本是空的：按下去不會有任何動作；請用 form_update_control 補上 action_script` });
  if (c.datatype === 'action' && !emptyAction) {
    const r = lintMacro(c.actionScript, ctx);
    found.push(...r.findings);
    if (r.refs.length || r.targets.length) macroIds = true;
    r.ai.forEach(x => ai.push({ itemid: Number(c.itemid), name: c.actionName || '', ...x }));
  }
  if (c.datatype === 'action2') {
    if (!emptyAction) {
      const r = lintPrompt(c.actionScript, ctx);
      found.push(...r.findings);
      if (r.refs.length) macroIds = true;
      r.ai.forEach(x => ai.push({ itemid: Number(c.itemid), name: c.actionName || '', ...x, target: c.actionID }));
    }
    if (!c.actionID) found.push({ code: 'E_MACRO_SYNTAX', level: 'error', message: 'LLM 按鈕沒有設定回覆寫入的 ID（actionID）' });
  }
  if ((c.datatype === 'action' || c.datatype === 'action2') && c.actionID && String(c.actionID) !== '0') {
    const t = ctlMap.get(String(c.actionID));
    if (!t) found.push({ code: 'E_REF_BROKEN', level: 'error', message: `結果回傳 ID #${c.actionID} 不存在` });
    else if (tableIds && tableIds.has(String(c.actionID))) found.push({ code: 'E_MACRO_TARGET_TABLE', level: 'error', message: `結果回傳 ID #${c.actionID} 在動態表格內：每一列共用同一個 itemid，會一次寫入所有列` });
    else if (!TEXT_TARGETS.includes(t.datatype)) found.push({ code: 'E_MACRO_TARGET_TYPE', level: 'error', message: `結果回傳 ID #${c.actionID} 是 ${t.datatype}，必須是 ${TEXT_TARGETS.join(' / ')}` });
  }
  if (c.furActionID) {
    const t = ctlMap.get(String(c.furActionID));
    if (t && t.datatype !== 'action' && t.datatype !== 'action2') found.push({ code: 'E_REF_TYPE', level: 'error', message: `furActionID 指向 #${c.furActionID}（${t.datatype}），必須是巨集按鈕或 LLM 按鈕` });
  }
  return { found, ai, formulaRefs, macroIds };
}
// 動態表格（table1／table2）內所有控制項的 itemid：巨集寫入這些欄位會一次改到所有列
export function tableControlIds(draft) {
  const ids = new Set();
  walk(draft, (n, arr, idx, area) => { if (isControl(n) && cellKind(areaNode(area).itemtype) === 'table') ids.add(String(n.itemid)); });
  return ids;
}
// 新增／修改時可以延後處理的錯誤（參照對象可能稍後才建立）；其餘錯誤當下就拒絕
export const DEFERRABLE = new Set(['E_ATTACH_SOURCE', 'E_REF_BROKEN', 'E_FORMULA_REF_NOT_CALC', 'E_MACRO_TARGET_TYPE', 'E_FORMULA_CYCLE', 'E_REF_TYPE', 'E_FORMULA_EMPTY', 'E_CUSTOMFUNC_UNDEFINED']);

// 文字輸出（GetJsonText）的鍵：[鍵:] 標記，來自頁籤名稱（GetText2 以「[頁籤名稱:]」分段）與說明文字、label
const HIS_KEY_RE = /\[([^\]\r\n]+):\]/g;
export function hisTextKeyFindings(draft, want) {
  const have = new Set();
  const scan = t => { for (const m of String(t || '').matchAll(HIS_KEY_RE)) have.add(m[1].trim()); };
  walk(draft, (n, arr, idx, area) => {
    const type = areaNode(area).itemtype;
    if (n.itemtype === 'td' && (type === 'tab1' || type === 'tab2') && n.datatitle) have.add(String(n.datatitle).trim());
    if (n.datatype === 'text' || n.datatype === 'label') { scan(n.datavalue); scan(n.formula); }
  });
  const lower = new Map([...have].map(k => [k.toLowerCase(), k]));
  const absent = want.filter(k => !have.has(k));
  return { missing: absent.filter(k => !lower.has(k.toLowerCase())), case_mismatch: absent.filter(k => lower.has(k.toLowerCase())).map(k => ({ want: k, found: lower.get(k.toLowerCase()) })) };
}

// 疑似個資的樣式集中在 phi.mjs（預覽頁的審閱意見用同一組）；這裡的行為不變：
// TW_ID 沿用原本較嚴的 [A-Z][12]（TW_ID_STRICT），PHI_WORDS 多認「身份證」的異體字
const TW_ID = PHI.TW_ID_STRICT;
const LONG_DIGITS = PHI.LONG_DIGITS;
const PHI_WORDS = PHI.PHI_WORDS;

// 表單預設（片語）的疑似個資：每筆最多回一則，訊息只寫第幾筆與命中類型，不帶任何內容（名稱本身也可能是病人姓名）。
// 身分證字號或「姓名／病歷號／身分證：」樣式 → error；只有 7–10 位數字 → warning（日期、itemid 也可能命中）
export function presetPhiFindings(presets) {
  const out = [];
  (presets || []).forEach((p, i) => {
    const raw = p && typeof p.xmlContent === 'string' ? p.xmlContent : JSON.stringify((p && p.xmlContent) ?? '');
    const text = `${(p && p.name) || ''}\n${raw}`;
    const hits = [TW_ID.test(text) && '身分證字號', PHI_WORDS.test(text) && '「姓名／病歷號／身分證：」樣式'].filter(Boolean);
    const where = `表單預設第 ${i + 1} 筆${p && p.user === 'all' ? '（公開）' : '（個人）'}`;
    if (hits.length) out.push({ level: 'error', code: 'E_PHI_SUSPECT', message: `${where}疑似含病人資料（${hits.join('、')}），會被 form_export 寫進套件；請 form_update_meta(drop_presets: true) 移除` });
    else if (LONG_DIGITS.test(text)) out.push({ level: 'warning', code: 'W_PHI_SUSPECT', message: `${where}含 7–10 位數字，請確認不是病歷號；不需要這些預設請 form_update_meta(drop_presets: true)` });
  });
  return out;
}

// ── 非病人表單（iot f_nopatient）──────────────────────────────────────────
// 平台以保留代碼開啟，沒有病人：讀病人資料或以病歷號查詢的寫法都不成立（平台 runtime 不送出並提示一次；
// 嵌入頁 params 帶 {chtno}／{opdno} 是 E_EMBED_NOPATIENT，編輯器擋存檔、runtime 不載入）。
// 紀錄表頭（院方 2026-11-22 核定）：chtno＝保留代碼、deptNo＝APP、opdno＝APP（紀錄主體）、recNo＝紀錄鍵。
// 函數名稱以字串以外的部分比對（提示詞文字裡提到函數名不算）。
export const NOPATIENT_FUNCS = {
  HISQUERY: 'E_NOPATIENT_HISQUERY', AIRESULT: 'E_NOPATIENT_AIRESULT',
  LOOKUPDW: 'E_NOPATIENT_LOOKUPDW', DWLOOKUP: 'E_NOPATIENT_LOOKUPDW', LOOKUPDEFAULTSETTING: 'E_NOPATIENT_LOOKUPDW',
  SETLOOKUPDEFAULT: 'E_NOPATIENT_LOOKUPDW', LOOKUPIOT: 'E_NOPATIENT_LOOKUPDW',
  G_CHTNO: 'E_NOPATIENT_CHTNO_FUNC', GETCHTNO: 'E_NOPATIENT_CHTNO_FUNC',
  G_OPDNO: 'W_NOPATIENT_OPDNO_FUNC', GETOPDNO: 'W_NOPATIENT_OPDNO_FUNC', GETPACSNO: 'W_NOPATIENT_OPDNO_FUNC',
  LOADDOC: 'W_NOPATIENT_LOADDOC', LOADXML: 'W_NOPATIENT_LOADDOC'
};
const NOPATIENT_WHY = {
  E_NOPATIENT_HISQUERY: '會在 HIS 端以病歷號讀取病人資料；非病人表單沒有病人，平台執行時不送出，請移除',
  E_NOPATIENT_AIRESULT: '會以病歷號查病人最近一次 AI 推論結果；非病人表單沒有病人，平台執行時不送出，請移除',
  E_NOPATIENT_LOOKUPDW: `會以病歷號查倉儲；非病人表單的病歷號是所有人共用的保留代碼（預設 ${NOPATIENT_CODE}），平台執行時不送出，請移除`,
  E_NOPATIENT_CHTNO_FUNC: `讀到的是保留代碼（預設 ${NOPATIENT_CODE}），不是病歷號，請移除`,
  W_NOPATIENT_OPDNO_FUNC: `非病人表單沒有就醫／檢查號：G_OPDNO()／GETOPDNO() 讀到的是紀錄主體代碼（現行固定 ${NOPATIENT_SUBJECT}），GETPACSNO() 不是檢查號（表單頁忽略傳入的 pacsno）；不要當成就醫號使用，請確認是否需要`,
  W_NOPATIENT_LOADDOC: '平台只取回這張表單、同一個紀錄鍵（recNo；struNote 不帶，是 none）、自己建立的紀錄，不會跨表單或取到別人的；請確認是否需要'
};
const stripStrings = s => String(s || '').replace(/"[^"]*"|'[^']*'/g, '""');
export function noPatientFindings(c) {
  const out = [];
  const push = (code, what) => out.push({ code, level: code.startsWith('E_') ? 'error' : 'warn', message: `非病人表單：${what}${NOPATIENT_WHY[code]}` });
  if (c.datatype === 'label' && c.format === 'hisquery') push('E_NOPATIENT_HISQUERY', 'label 的 HIS 參照');
  const texts = [];
  if (c.formula && (c.datatype === 'label' || c.datatype === 'imgbox')) texts.push(c.formula);
  if ((c.datatype === 'action' || c.datatype === 'action2') && c.actionScript) {
    // 舊式整段以引號包住的步驟（W_MACRO_QUOTED_STEP）：先去掉步驟外層的引號再比對
    texts.push(String(c.actionScript).replace(/(^|,)\s*(["'])([A-Za-z_]+\s*\([\s\S]*?\))\2\s*(?=,|$)/g, '$1$3'));
  }
  const seen = new Set();
  for (const t of texts) {
    for (const m of stripStrings(t).matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) {
      const name = m[1].toUpperCase();
      const code = NOPATIENT_FUNCS[name];
      if (!code || seen.has(name)) continue;
      seen.add(name);
      push(code, `${name}() `);
    }
  }
  return out;
}

// 相同代碼、相同內容（去掉開頭的「#n：」）的警告合併成一則，列出所有控制項：
// 例如每個 LLM 按鈕都用 nemotron35 時，W_LLM_MODEL_GATEWAY_ONLY 只列一次，不把其他警告淹沒
export function mergeRepeated(list) {
  const groups = new Map(), out = [];
  for (const w of list) {
    const base = String(w.message).replace(/^#\d+：/, '');
    const key = `${w.code}|${base}`;
    const g = groups.get(key);
    if (g) { if (w.itemid !== undefined && !g.ids.includes(w.itemid)) g.ids.push(w.itemid); continue; }
    const e = { w, base, ids: w.itemid !== undefined ? [w.itemid] : [] };
    groups.set(key, e);
    out.push(e);
  }
  return out.map(({ w, base, ids }) => (ids.length > 1
    ? { ...w, message: `${base}（共 ${ids.length} 處：${ids.map(i => `#${i}`).join('、')}）`, itemids: ids }
    : w));
}

export function validateDraft(draft, dictIndex, policy = {}) {
  const errors = [], warnings = [];
  const touched = new Set((draft.touched || []).map(String));
  const tf = draft.touchedFields || {};
  // 依「改了什麼」決定嚴重度：新產生（非匯入區塊）或新增的控制項 → 全面；修改 → 只有被改到的類別
  const cats = node => tf[node.itemid] || tf[String(node.itemid)] || [];
  const freshFor = (node, area, ...wanted) => !area.imported || cats(node).includes('added') || wanted.some(c => cats(node).includes(c));
  // 依來源決定嚴重度
  const report = (fresh, code, message, itemid) => {
    const entry = { code, message: fresh ? message : `${message}（原表單既有）`, ...(itemid !== undefined && { itemid: Number(itemid) }) };
    (fresh ? errors : warnings).push(entry);
  };
  const warn = (code, message, itemid) => warnings.push({ code, message, ...(itemid !== undefined && { itemid: Number(itemid) }) });
  const m = draft.meta;
  // 非病人表單：本工具新建、或這次才設成非病人的（noPatientSet）→ 違規一律 error；
  // 原表單本來就是非病人表單的改版 → 原封保留的部分照慣例列 warning（原表單既有）
  const noPatient = isNoPatient(draft);
  const npAll = noPatient && (!draft.source || draft.noPatientSet === true);

  if (!m.name || !m.name.trim()) report(true, 'E_INVALID_INPUT', '表單名稱不可空白');
  if ((m.name || '').length > 36) report(true, 'E_INVALID_INPUT', '表單名稱超過 36 字（平台 web/editor.html:463）');
  // 名稱、捷徑、Info 原樣寫進資料夾清單（平台 kunjulin/strucmed#299）：存不下的字元會把清單項目存壞，平台 #299 起保存時回 400
  for (const [k, label] of [['name', '表單名稱'], ['shortcut', '捷徑'], ['description', 'Info']]) {
    const bad = firstUnstorable(m[k] || '');
    if (bad) report(true, 'E_META_NON_BIG5', `${label}含有倉儲（Big5／CP950）無法保存的字元「${bad.char}」（${bad.code}，第 ${bad.index + 1} 字）：` +
      `平台保存時回 400；較舊的站台會把資料夾清單的這一筆存壞，表單存了卻不在清單裡。${SUBSTITUTES[bad.char] ? `請改成「${SUBSTITUTES[bad.char]}」` : '請改用文字，emoji 請刪除'}（form_update_meta）`);
  }
  if ((m.groups || []).length && !m.shortcut) warn('W_NO_SHORTCUT', '有作業別但沒有捷徑名稱：表單不會出現在 HIS 清單（GB:biao-dan-shi-yong/biao-dan-shang-jia）；測試表單或不上架時不要帶作業別，請 form_update_meta(groups: [])');
  if (!draft.areas.length) report(true, 'E_INVALID_INPUT', '表單沒有任何區塊');

  const ids = new Map();          // itemid → [{fresh}]
  const controls = [];            // { node, fresh }
  const addId = (id, fresh) => { const k = String(id); (ids.get(k) || ids.set(k, []).get(k)).push(fresh); };

  for (const a of draft.areas) {
    if (a.imported) continue;
    const where = `區塊 #${a.itemid}`;
    if (!a.hidden && !(a.authread || []).includes(RUNTIME_ROLE)) warn('W_AREA_AUTH', `${where}：所有人未勾「顯示」且未宣告 hidden，runtime 會隱藏`, a.itemid);
    if (!(a.authwrite || []).includes(RUNTIME_ROLE)) warn('W_AREA_AUTH', `${where}：所有人未勾「編輯」，runtime 會鎖定`, a.itemid);
    if (a.gettext !== true && a.return_text !== false) warn('W_AREA_AUTH', `${where}：未勾「回傳文字」且未宣告 return_text:false，不會帶回 HIS`, a.itemid);
    if (!a.structured && !a.items.some(i => i.itemid !== undefined)) warn('W_EMPTY_AREA', `${where} 沒有控制項`, a.itemid);
    // 區塊 title 不會出現在 HIS 表單上：有 title 的文字區塊或固定表格，第一行要有可見的文字（說明文字或純文字型 label）
    if (String(a.title || '').trim() && (!a.structured || a.area.itemtype === 'formtable')) {
      const stream = a.structured ? ((((a.area.item[0] || {}).item || [])[0] || {}).item || []) : a.items;
      // 只有空白的說明文字等於沒有說明，看下一個節點
      const first = stream.find(i => i.datatype !== 'newline' && !(i.datatype === 'text' && !String(i.datavalue || '').trim()));
      const visible = first && (first.datatype === 'text' ? String(first.datavalue || '').trim() : first.datatype === 'label' && (first.format || 'defaultValue') === 'defaultValue');
      if (!visible) warn('W_AREA_NO_VISIBLE_HEADING', `${where}「${a.title}」：區塊標題不會顯示在表單上，第一行也沒有說明文字，HIS 畫面上這個區塊沒有標題；請用 form_add_area 的 visible_title，或在第一個控制項加說明文字`, a.itemid);
    }
    if (a.structured && a.area.itemtype !== 'embed') {
      // 表格／頁籤：每一格都要有控制項，否則 HIS 端會出現空白格或空白頁籤
      const cells = a.area.itemtype === 'formtable' ? a.area.item.flatMap((r, ri) => r.item.map((c, ci) => [`第 ${ri} 列第 ${ci} 欄`, c.item]))
        : a.area.item.map((c, i) => [`「${c.datatitle || i}」`, c.item]);
      // 頁籤頁裡只放掛進來的區塊（mount）不算空白
      const hostedPages = new Set(draft.areas.filter(x => areaMount(x) && String(areaMount(x).tab) === String(a.area.itemid)).map(x => String(areaMount(x).page)));
      const isHosting = i => TAB_TYPES.includes(a.area.itemtype) && a.area.item[i] && a.area.item[i].pageid !== undefined && hostedPages.has(String(a.area.item[i].pageid));
      const empty = cells.filter(([, items], i) => !items.some(x => x.itemid !== undefined) && !isHosting(i)).map(([w]) => w);
      if (empty.length) warn('W_EMPTY_AREA', `${where}（${a.area.itemtype}）有空白格子：${empty.join('、')}`, a.itemid);
      // 固定表格的報告文字把同一列各格直接相接（例：「 - 身高：170體重：65」）：
      // 前一格以控制項結尾、下一格說明文字又不是空白或標點開頭時，兩個值會黏在一起（references/LayoutPatterns.md §3）
      if (a.area.itemtype === 'formtable') {
        const sep = /^[\s　,，;；:：、.。()（）/／|｜-]/;
        const glued = [];
        a.area.item.forEach((row, ri) => row.item.forEach((cell, ci) => {
          const next = row.item[ci + 1];
          if (!next) return;
          const items = cell.item.filter(i => i.datatype !== 'newline');
          const last = items[items.length - 1];
          const first = next.item.find(i => i.datatype !== 'newline');
          if (!last || last.itemid === undefined || !first) return;
          // 前一格以「純文字型 label」結尾（format=defaultValue）：它的文字（或其前的說明文字）以冒號等收尾就算有分隔
          if (last.datatype === 'label' && (last.format || 'defaultValue') === 'defaultValue') {
            const before = items[items.length - 2];
            const tail = String(last.datavalue || '') || (before && before.datatype === 'text' ? String(before.datavalue || '') : '');
            if (/[\s　,，;；:：、.。()（）/／|｜-]$/.test(tail)) return;
          }
          const firstText = first.datatype === 'text' ? String(first.datavalue || '') : '';
          if (first.datatype === 'text' && sep.test(firstText)) return;
          glued.push(`第 ${ri} 列第 ${ci} 欄→第 ${ci + 1} 欄`);
        }));
        if (glued.length) warn('W_LAYOUT_CELL_SEP', `${where}（formtable）相鄰格子的報告文字會直接相接：${glued.join('、')}；請在下一格的說明文字開頭加空白、單位或標點（例「 cm 體重：」）`, a.itemid);
      }
    }
  }

  walk(draft, (n, arr, idx, area) => {
    if (isArea(n) && n.itemid !== undefined) { addId(n.itemid, !area.imported); return; }
    if (n.datatype === 'text') {
      const next = arr[idx + 1];
      const fresh = !area.imported || (next && next.itemid !== undefined && freshFor(next, area, 'label'));
      if (TW_ID.test(n.datavalue || '') || PHI_WORDS.test(n.datavalue || '')) report(fresh, 'E_PHI_SUSPECT', `文字疑似含個資：「${String(n.datavalue).slice(0, 20)}…」`);
      return;
    }
    if (!isControl(n)) return;
    addId(n.itemid, freshFor(n, area));
    controls.push({ node: n, area, touched: !area.imported || touched.has(String(n.itemid)) });
  });

  // ── 區塊排版屬性 mount、layout（平台 ${LAYOUT_RUNTIME_VER}）──
  const lay = layoutFindings(draft);
  for (const f of lay.findings) report(f.fresh, f.code, f.message, f.itemid);
  if (lay.used) warn('W_LAYOUT_RUNTIME', `表單用了區塊排版屬性（${[lay.mounted.length && `放入頁籤 mount：區塊 ${lay.mounted.map(i => '#' + i).join('、')}`, lay.rows.length && `左右並排 layout：列 ${lay.rows.join('、')}`].filter(Boolean).join('；')}）：需要平台 TempHtml.js ${LAYOUT_RUNTIME_VER} 以上（2.0 runtime 的 TempHtml.html、temp2.html）。` +
    'IE11 的 temp.html 與尚未同步的舊站 /go/ 不認得，會降級為依範本順序由上往下排列（放入頁籤的區塊排在頁籤下方、並排的區塊上下排列），欄位值、報告文字與存檔不受影響；上架前請確認站台的 runtime 版本（交付時必須告知使用者）');

  for (const [id, list] of ids) if (list.length > 1) report(list.some(Boolean), 'E_DUP_ITEMID', `itemid ${id} 重複 ${list.length} 次（編輯器不檢查）`, id);

  const existing = new Set([...ids.keys()]);
  const subforms = [];            // 子表單綁定：{ itemid, template_id, fresh }
  const ownIds = new Set([draft.source && draft.source.iot && draft.source.iot.templateID, draft.source && draft.source.iot && draft.source.iot.sheetid,
    draft.published && draft.published.templateID].filter(Boolean).map(String));
  const knownIds = new Set(dictIndex ? dictIndex.entries.map(e => e.id).filter(Boolean) : []);
  for (const { node: c, area } of controls) {
    const fresh = freshFor(c, area);
    if (fresh && !draft.source && !DATATYPES_ALL.includes(c.datatype)) report(true, 'E_UNSUPPORTED_DATATYPE', `datatype ${c.datatype} 不在本工具支援範圍`, c.itemid);
    // 附件容器（平台 web/js/attachbox.js）：內容不存檔、不參與計算、不綁字典、不能放動態表格。本工具新增或修改的 → error；原表單既有的 → warning
    if (c.datatype === 'attachbox') {
      const aFresh = freshFor(c, area, 'shape', 'flags', 'dict', 'moved');
      if ((!area.imported || cats(c).includes('added')) && !enabled('attachBox')) report(true, 'E_FEATURE_DISABLED', `#${c.itemid}：本工具新增的附件容器需要 feature flag attachBox（目前關閉）：開啟 flag，或以 form_remove_control 移除`, c.itemid);
      if (cellKind(areaNode(area).itemtype) === 'table') report(aFresh, 'E_ATTACH_IN_TABLE', `#${c.itemid}：附件容器不能放在動態表格（每一列共用同一個 itemid）`, c.itemid);
      if (c.tocalc !== false) report(aFresh, 'E_ATTACH_TOCALC', `#${c.itemid}：附件容器不參與計算（tocalc 必須 false）`, c.itemid);
      if (c.required) report(aFresh, 'E_ATTACH_REQUIRED', `#${c.itemid}：附件容器不能設必填（內容不存檔）`, c.itemid);
      if (c.dicid || c.dictionary || (c.dicrole && c.dicrole !== 'nohis')) report(aFresh, 'E_ATTACH_DICT', `#${c.itemid}：附件容器的內容不存檔，不能綁字典`, c.itemid);
      const kinds = String(c.attachkinds || 'image').split(/[\s,]+/).filter(Boolean);
      const badKinds = kinds.filter(k => !ATTACH_KINDS.includes(k));
      if (badKinds.length) report(aFresh, 'E_ATTACH_KINDS', `#${c.itemid}：attachkinds 有不認得的類型「${badKinds.join('、')}」（可用：${ATTACH_KINDS.join('、')}）`, c.itemid);
      const inRange = (v, lo, hi) => v === undefined || v === '' || (Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi);
      if (!inRange(c.attachmax, 1, 30)) report(aFresh, 'E_ATTACH_LIMIT', `#${c.itemid}：attachmax 必須是 1–30（目前 ${c.attachmax}）`, c.itemid);
      if (!inRange(c.attachpages, 1, 100)) report(aFresh, 'E_ATTACH_LIMIT', `#${c.itemid}：attachpages 必須是 1–100（目前 ${c.attachpages}）`, c.itemid);
    }
    // v1：表格與頁籤格子的規則（實測 load→save 與 runtime 行為）
    const kind = cellKind(areaNode(area).itemtype);
    if (kind === 'table') {
      if ((c.dicrole && c.dicrole !== 'nohis') || c.dicid) {
        report(freshFor(c, area, 'dict', 'moved'), 'E_CELL_DICT', `#${c.itemid}：動態表格內的欄位執行時不上傳 HIS，編輯器載入時也會把字典角色改成 nohis（目前 ${c.dicrole}${c.dictionary ? `，字典 ${c.dictionary}` : ''}）`, c.itemid);
      }
      if (c.tocalc !== false) report(freshFor(c, area, 'flags', 'moved'), 'E_TABLE_TOCALC', `#${c.itemid}：動態表格每一列共用同一個 itemid，欄位不能參與計算（tocalc 必須 false）`, c.itemid);
      if (['action', 'action2'].includes(c.datatype) || (c.datatype === 'label' && (c.formula || c.format === 'hisquery'))) {
        report(freshFor(c, area, 'formula', 'moved'), 'E_TABLE_SCRIPT', `#${c.itemid}：動態表格每一列會複製同一組欄位，計算式、HIS 參照與巨集請放在表格外`, c.itemid);
      }
    }
    for (const r of referencesOf(c)) {
      if (SCRIPT_REF_KINDS.has(r.kind)) continue;
      const refFresh = r.kind === 'further' ? freshFor(c, area, 'shape') : fresh;
      if (!existing.has(r.id)) report(refFresh, 'E_REF_BROKEN', `${r.kind} 指向不存在的 itemid ${r.id}`, c.itemid);
    }
    const dictFresh = freshFor(c, area, 'dict');
    const valueFresh = freshFor(c, area, 'value', 'shape');
    if (c.dicid) {
      if (dictIndex && !knownIds.has(c.dicid)) {
        if (dictFresh) report(true, 'E_DICT_UNKNOWN_ID', `dicid ${c.dicid} 不在字典 CSV 中`, c.itemid);
        else warn('W_DICT_NOT_IN_INDEX', `dicid ${String(c.dicid).slice(0, 8)}… 不在已載入的字典 CSV（可能屬上層科部；原表單既有）`, c.itemid);
      } else if (!dictIndex && dictFresh) report(true, 'E_DICT_UNKNOWN_ID', `指定了 dicid ${c.dicid}，但尚未載入字典 CSV，無法驗證`, c.itemid);
    }
    // 編輯器以名稱配對字典時，頁籤欄位維持 nohis（scripts.js:4596）：線上上架會先建字典取得 id，離線匯入才有這個問題
    if ((dictFresh || cats(c).includes('moved')) && !c.dicid && c.dictionary && kind === 'tab') warn('W_TAB_DICT_BY_NAME', `#${c.itemid}：頁籤內只以名稱綁定「${c.dictionary}」：匯入編輯器後角色維持 nohis、不會寫入。線上上架不受影響；離線匯入後請在編輯器設定角色`, c.itemid);
    else if (dictFresh && !c.dicid && c.dictionary && c.dicrole !== 'tohis') warn('W_DICT_ROLE_FORCED', `只以名稱綁定「${c.dictionary}」：匯入後角色一律變成 tohis`, c.itemid);
    if (!c.dicid && !c.dictionary && c.dicrole && c.dicrole !== 'nohis') report(dictFresh, 'E_DICT_REQUIRED', `dicrole=${c.dicrole} 但沒有綁字典（匯入後會被改成 nohis）`, c.itemid);
    // 子表單綁定（段落「指定子表單」）：本工具新增或改過綁定、字典、位置的 → error；原表單既有的 → warning
    if (c.datatype === 'textarea' && c.fromTemplate) {
      const sfFresh = freshFor(c, area, 'subform', 'dict', 'moved');
      const tid = String(c.fromTemplateID || '');
      subforms.push({ itemid: Number(c.itemid), template_id: tid, fresh: sfFresh });
      if (!c.dicid && !c.dictionary) report(sfFresh, 'E_SUBFORM_DICT', `#${c.itemid}：綁定子表單的段落沒有綁字典：子表單紀錄以這個字典 ID 對回母表單，編輯器存檔也會擋；請 form_update_control 綁字典`, c.itemid);
      if (kind === 'table') report(sfFresh, 'E_SUBFORM_IN_TABLE', `#${c.itemid}：綁定子表單的段落在動態表格內（不能綁字典、每一列共用 itemid）；請移到文字區塊、固定表格或頁籤`, c.itemid);
      if (tid && !TEMPLATE_ID_RE.test(tid)) report(sfFresh, 'E_SUBFORM_ID', `#${c.itemid}：子表單範本 ID「${tid.slice(0, 70)}」格式不正確（英數與 -，最多 64 字）`, c.itemid);
      if (tid && ownIds.has(tid)) report(sfFresh, 'E_SUBFORM_SELF', `#${c.itemid}：子表單綁定到這張表單自己（${tid}）`, c.itemid);
    }
    const dv = (typeof c.datavalue === 'string' ? c.datavalue : '') + ' ' +
      (Array.isArray(c.option) ? c.option.map(o => (typeof o === 'string' ? o : (o && o.value) || '')).join(' ') : '');
    if (TW_ID.test(dv)) report(valueFresh, 'E_PHI_SUSPECT', '預設值或選項疑似含身分證字號', c.itemid);
    else if (typeof c.datavalue === 'string' && LONG_DIGITS.test(c.datavalue)) warn('W_PHI_SUSPECT', '預設值含 7–10 位數字，請確認不是病歷號', c.itemid);
  }

  if (subforms.length) {
    const list = subforms.map(x => `#${x.itemid}→${x.template_id || '（雙擊時從清單選）'}`).join('、');
    warn('W_SUBFORM_BINDING', `有 ${subforms.length} 個段落綁定子表單（${list}）：HIS 內雙擊段落開子表單、填完帶回文字，段落本身唯讀；子表單裡的段落不能再綁子表單（平台只支援一層）。` +
      '離線預覽開不了子表單（要向站台取紀錄），上架前請以 online_subform_check 確認子表單都已上架、沒有再綁子表單，上架後在 HIS 實際雙擊一次（交付時必須告知使用者）');
    if (noPatient) warn('W_SUBFORM_NOPATIENT', '非病人表單（struNote）綁定子表單：子表單紀錄以保留代碼存檔，平台尚未在 struNote 實測子表單，上架後請先實測再交付');
  }

  // ── v0.2：計算式、巨集、HIS 參照 ──
  const ctlMap = new Map(controls.map(x => [String(x.node.itemid), x.node]));
  const tableIds = tableControlIds(draft);
  const scriptFns = enabled('formScript') ? scriptFunctions(draft) : null;
  const ai = [];
  const embeds = [];              // 嵌入頁面資料流：embed 區塊與 OPENPANEL（W_EMBED_DATAFLOW、manifest、review.md）
  const formulaGraph = new Map();
  let macroIds = false;
  for (const { node: c, area } of controls) {
    const sFresh = freshFor(c, area, 'formula');
    const r = scriptFindings(c, ctlMap, policy, tableIds, scriptFns);
    const found = r.found;
    if (r.formulaRefs) formulaGraph.set(String(c.itemid), r.formulaRefs);
    if (r.macroIds) macroIds = true;
    ai.push(...r.ai);
    const seen = new Set();
    for (const f of found) {
      const key = f.code + f.message;
      if (seen.has(key)) continue;
      seen.add(key);
      if (f.code === 'W_EMBED_DATAFLOW' && f.host) {
        const lb = embed.launchBridge(f.url);
        embeds.push({ kind: 'openpanel', itemid: Number(c.itemid), name: c.actionName || '', host: f.host, url: f.url, params: [], inputs: [], outputs: [], source: area.imported ? 'imported' : 'new',
          ...(lb && { bridge: embed.resolveBridge(lb, policy.embed_apps) }) });
      }
      if (f.level === 'warn') warn(f.code, `#${c.itemid}：${f.message}`, c.itemid);
      // 落日模型：原表單既有、這次沒動到的巨集只提醒（改版不擋）；新增或改到的照 error
      else if (f.code === 'E_LLM_MODEL_SUNSET' && !sFresh) warn('W_LLM_MODEL_SUNSET', `#${c.itemid}：${f.message}（原表單既有：這次沒有改到這個巨集所以只提醒，下架日前請改版換掉）`, c.itemid);
      else report(sFresh, f.code, `#${c.itemid}：${f.message}`, c.itemid);
    }
    if (noPatient) {
      for (const f of noPatientFindings(c)) {
        if (f.level === 'warn') warn(f.code, `#${c.itemid}：${f.message}`, c.itemid);
        else report(npAll || sFresh, f.code, `#${c.itemid}：${f.message}`, c.itemid);
      }
      // 字典角色「讀取／讀寫」＝開表單時以病歷號從倉儲帶值，與 LOOKUPDW 同一件事
      if (['fromhis', 'puthis'].includes(c.dicrole) && (c.dicid || c.dictionary)) {
        report(npAll || freshFor(c, area, 'dict'), 'E_NOPATIENT_DICT_READ', `#${c.itemid}：非病人表單：字典「${c.dictionary}」的角色是 ${c.dicrole}（開表單時以病歷號從倉儲帶值）；病歷號是所有人共用的保留代碼（預設 ${NOPATIENT_CODE}），會帶到別人存的值，請改 tohis 或 nohis`, c.itemid);
      }
    }
  }
  // 兩顆巨集按鈕有 3 個以上相同的步驟（例：「口述並擷取」與「依逐字稿重新擷取」）：平台沒有讓按鈕呼叫另一顆按鈕的函數，
  // 只能各寫一份；提醒之後修改要兩邊同步（W_MACRO_DUPLICATE_STEPS，只列本工具新增或修改的按鈕）
  const stepSets = controls.filter(x => x.node.datatype === 'action' && x.touched && String(x.node.actionScript || '').trim())
    .map(x => ({ id: x.node.itemid, steps: new Set(platformSplit(String(x.node.actionScript)).steps.map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)) }));
  for (let i = 0; i < stepSets.length; i++) {
    for (let j = i + 1; j < stepSets.length; j++) {
      const same = [...stepSets[j].steps].filter(s => stepSets[i].steps.has(s)).length;
      if (same >= 3) warn('W_MACRO_DUPLICATE_STEPS', `#${stepSets[j].id}：與 #${stepSets[i].id} 有 ${same} 個相同的巨集步驟；平台沒有讓按鈕呼叫另一顆按鈕的函數，只能各寫一份，之後修改提示詞或模型時兩顆都要改`, stepSets[j].id);
    }
  }
  // 計算式循環參照（只看 label 計算式之間）
  const state = new Map();
  const cycles = [];
  const dfs = (id, stack) => {
    state.set(id, 1);
    for (const nx of formulaGraph.get(id) || []) {
      if (!formulaGraph.has(nx)) continue;
      if (state.get(nx) === 1) cycles.push([...stack.slice(stack.indexOf(nx)), nx]);
      else if (!state.get(nx)) dfs(nx, [...stack, nx]);
    }
    state.set(id, 2);
  };
  for (const id of formulaGraph.keys()) if (!state.get(id)) dfs(id, [id]);
  for (const cyc of cycles) {
    if (cyc.length === 2) continue;   // 自我參照已由 scriptlint 回報
    const fresh = cyc.some(id => { const x = controls.find(k => String(k.node.itemid) === id); return x && freshFor(x.node, x.area, 'formula'); });
    report(fresh, 'E_FORMULA_CYCLE', `計算式循環參照：${cyc.map(id => 'A' + id).join(' → ')}`, cyc[0]);
  }
  // 文字預覽 TEXTPREVIEW 的目標（段落輸入框）：內容是整張表單的報告文字，不該綁字典存進倉儲；所在區塊建議不回傳文字
  const previewTargets = new Map();
  for (const { node: c } of controls) {
    if (c.datatype !== 'action' || !/TEXTPREVIEW/.test(String(c.actionScript || ''))) continue;
    for (const mm of String(c.actionScript).matchAll(/TEXTPREVIEW\s*\(\s*["']?(\d+)/g)) previewTargets.set(mm[1], c.itemid);
  }
  for (const [tid, from] of previewTargets) {
    const t = controls.find(x => String(x.node.itemid) === tid);
    if (!t || t.node.datatype !== 'textarea') continue;
    if (t.node.dicid || t.node.dictionary || (t.node.dicrole && t.node.dicrole !== 'nohis')) warn('W_TEXTPREVIEW_DICT', `#${tid}：文字預覽欄位（#${from} 的 TEXTPREVIEW 目標）綁了字典${t.node.dictionary ? `「${t.node.dictionary}」` : ''}：整份報告文字會再存一份進倉儲；預覽欄位請不要綁字典（角色 nohis）`, tid);
    if (areaNode(t.area).gettext !== false) warn('W_TEXTPREVIEW_AREA', `#${tid}：文字預覽欄位所在的區塊 #${areaNode(t.area).itemid} 會回傳文字：預覽欄位本身不進報告文字，但同區塊的標題、按鈕說明會；建議把預覽欄位放在 return_text:false 的獨立區塊`, tid);
  }
  if (macroIds) warn('W_RENUMBER_MACRO', '表單有巨集或 LLM 按鈕：編輯器「重新編號」不會更新巨集內容中的 A<n>、目標 id 與附件容器 id（計算式裡的 ATTACHCOUNT 也是；只有 TEXTPREVIEW 的目標 id 與區塊的 mount.tab 在平台編輯器 20261212 起會跟著改），匯入後請勿按「重新編號」');
  // AIRESULT 不送表單內容給 LLM，是以病歷號取回 AI 推論結果：另外提醒，不算進 W_AI_DATAFLOW 的 LLM 步驟數（manifest「AI 資料流」照樣列出）
  const aiResults = ai.filter(x => x.kind === 'AIRESULT');
  if (aiResults.length) warn('W_AIRESULT_DATAFLOW', `有 ${aiResults.length} 個 AIRESULT 步驟：以網址上的病歷號、使用者與科部經 strucmed 伺服器向醫科 LatestAIResult 取回病人最近一次 AI 推論結果（院內站台設定 V2:AiResult:Url 才有作用、院外不提供）；結果是 AI 產生的參考資訊，目標欄位建議用段落輸入框、不綁字典，接 LLMQUERY 時會再送進 LLM（清單見 manifest「AI 資料流」；交付時必須告知使用者）`);
  const llmSteps = ai.filter(x => x.kind !== 'AIRESULT');
  if (llmSteps.length) {
    warn('W_AI_DATAFLOW', `有 ${llmSteps.length} 個 AI 步驟會把表單內容送到院內 LLM／語音服務；在院外站台（cgmh.ddns.net、struNote）開啟時改送站台允許的院外 LLM 服務（目前 OpenAI）與院外語音服務（OpenAI、Groq），使用者自備 API 金鑰、第一次使用會出現注意事項，巨集指定的院內模型代號會被忽略（清單見 manifest「AI 資料流」；交付時必須告知使用者）`);
    if (!Array.isArray(policy.gateway_models) && policy.site_external) warnings.push({ code: 'W_LLM_WHITELIST_STALE', expected: true, message: '院外預期：院外站台沒有 LlmGateway，模型名稱只以內建靜態表檢查；院外站台的 AI 巨集改用使用者在設定畫面選的院外模型（巨集指定的院內模型代號會被忽略），院內模型的行為請回院內以 llmgateway_models 更新後實測' });
    else if (!Array.isArray(policy.gateway_models)) warn('W_LLM_WHITELIST_STALE', '模型白名單尚未從 LlmGateway 取得（llmgateway_models），只以內建靜態表檢查模型名稱');
    else if (policy.gateway_stale) warn('W_LLM_WHITELIST_STALE', `LlmGateway 白名單快取已 ${policy.gateway_age_days} 天，建議重新 llmgateway_models`);
  }

  // ── 嵌入頁面（embed 區塊）：規則與平台 web/js/embed-block.js 相同（embed.mjs）──
  // 本工具新增（或以 form_update_area 修改）的 embed、或 inputs／outputs 指到本次新增修改的欄位 → error；原表單原封保留的 → warning。
  // flag embedArea 關閉時本工具新增的 embed 不能輸出（站台編輯器尚未支援）；匯入的 embed 一律原樣保留並檢查。
  const embedAreas = draft.areas.filter(a => areaNode(a).itemtype === 'embed');
  if (embedAreas.length) {
    const added = embedAreas.filter(a => !a.imported);
    if (added.length && !enabled('embedArea')) errors.push({ code: 'E_FEATURE_DISABLED', message: `draft 有 ${added.length} 個本工具新增的嵌入頁面區塊（${added.map(a => '#' + areaNode(a).itemid).join('、')}），但 feature flag embedArea 已關閉：不能輸出；請 form_remove_area 移除，或把 flag 開回來` });
    const touchedIds = new Set([...touched, ...Object.keys(tf).filter(k => (tf[k] || []).length)]);
    const freshEmbed = new Map(embedAreas.map(a => {
      const n = areaNode(a);
      const refs = [...Object.values(n.inputs && typeof n.inputs === 'object' ? n.inputs : {}), ...Object.values(n.outputs && typeof n.outputs === 'object' ? n.outputs : {})].map(v => String(v).trim());
      return [String(n.itemid), !a.imported || !!a.embedTouched || refs.some(id => touchedIds.has(id))];
    }));
    for (const f of embedFindings(draft)) report(freshEmbed.get(f.itemid), f.code, `嵌入頁面 #${f.itemid}：${f.message}`, f.itemid);
    for (const a of embedAreas) {
      const s = embed.summarize(areaNode(a));
      // 網址是站台的啟動橋接頁：真正的目的地是登錄表裡的 APP，以站台目錄快取補上（沒有目錄就明講「以站台登錄表為準」，不猜）
      if (s.bridge) {
        const b = s.bridge = embed.resolveBridge(s.bridge, policy.embed_apps);
        const who = `嵌入頁面 #${s.itemid}${s.title ? `「${s.title}」` : ''}`;
        if (b.status === 'invalid') warn('W_EMBED_BRIDGE_APP', `${who}的網址是站台的啟動橋接頁，但缺少 APP 代號或格式不合（應為 ${embed.BRIDGE_PAGE}?app=<代號>，代號是小寫英數字與減號）：橋接頁會顯示錯誤、不啟動任何 APP`, s.itemid);
        else if (b.status === 'unknown') warn('W_EMBED_BRIDGE_APP', `${who}經啟動橋接頁啟動 APP ${b.app}，但站台目錄${b.site_enabled ? '沒有這個 APP（未登錄或未啟用）' : '顯示啟動橋接尚未啟用'}：表單開啟時橋接頁會顯示未開放；請站台管理者登錄後執行 online_features 再檢查（目錄取得時間 ${b.fetched_at || '不明'}）`, s.itemid);
        else if (b.status === 'listed' && !b.ready) warn('W_EMBED_BRIDGE_APP', `${who}經啟動橋接頁啟動 APP ${b.app}，但站台目錄顯示它尚未就緒（沒有金鑰或設定不合）：表單開啟時橋接頁會顯示未開放`, s.itemid);
        if (b.status === 'listed') {
          const dropped = s.outputs.map(o => o.key).filter(k => !b.app_outputs.includes(k));
          if (dropped.length) warn('W_EMBED_BRIDGE_OUTPUT', `${who}的寫回欄位 ${dropped.join('、')} 不在站台登錄表允許 APP ${b.app} 寫回的 key 內（允許：${b.app_outputs.length ? b.app_outputs.join('、') : '無'}）：橋接頁會丟棄這些值，欄位不會被寫入；請站台管理者在登錄表的 Outputs 加上，或移除這些 outputs`, s.itemid);
        }
        if (s.params.length) warn('W_EMBED_BRIDGE_APP', `${who}的網址是啟動橋接頁卻另外帶了網址參數（${s.params.map(p => p.key).join('、')}）：橋接頁只讀 app，病歷號等由 strucmed.context 取得，請移除 params`, s.itemid);
      }
      if (noPatient) {
        const keysOf = ph => s.params.filter(p => String(p.value).trim() === ph).map(p => p.key);
        const cht = keysOf('{chtno}'), opd = keysOf('{opdno}');
        if (cht.length) report(npAll || freshEmbed.get(String(s.itemid)), 'E_NOPATIENT_EMBED_CHTNO', `嵌入頁面 #${s.itemid}：非病人表單：網址參數 ${cht.join('、')} 用了 {chtno}；非病人表單沒有病人，平台編輯器不讓這樣的表單存檔、runtime 不載入這個嵌入頁（E_EMBED_NOPATIENT），請移除這個參數`, s.itemid);
        if (opd.length) report(npAll || freshEmbed.get(String(s.itemid)), 'E_NOPATIENT_EMBED_OPDNO', `嵌入頁面 #${s.itemid}：非病人表單：網址參數 ${opd.join('、')} 用了 {opdno}；非病人表單沒有門診序號，平台編輯器不讓這樣的表單存檔、runtime 不載入這個嵌入頁（E_EMBED_NOPATIENT），請移除這個參數`, s.itemid);
        warn('W_NOPATIENT_EMBED_CONTEXT', `嵌入頁面 #${s.itemid}：非病人表單：runtime 送出的 strucmed.context 裡 chtno、opdno 是空字串，另帶 noPatient: true（不送保留代碼）；嵌入頁要能處理沒有病人的情境、不可以空的病歷號查詢，請與嵌入頁的維護者確認`, s.itemid);
      }
      embeds.push({ kind: 'embed', ...s, itemid: Number(s.itemid), source: a.imported ? 'imported' : 'new' });
      if (embed.isLocalHost(s.host)) warn('W_EMBED_LOCALHOST', `嵌入頁面 #${s.itemid}${s.title ? `「${s.title}」` : ''}的網址是本機（${s.host}）：只有執行該服務的電腦開得到，其他工作站開這張表單時嵌入頁空白；只用於示範與測試，部署到院內主機後請改網址再更新範本`, s.itemid);
      warn('W_EMBED_DATAFLOW', `嵌入頁面 #${s.itemid}${s.title ? `「${s.title}」` : ''}會在表單載入時開啟院內頁面：${embed.summaryText(s)}；載入後 runtime 另以 strucmed.context 送出${noPatient ? '科別、使用者（非病人表單：病歷號與門診序號是空字串，另帶 noPatient: true）' : '病歷號、科別、使用者、門診序號'}${s.inputs.length ? '與送出欄位的值' : ''}${s.outputs.length ? '，嵌入頁回傳的值會寫進寫回欄位並隨表單存檔' : ''}（交付時必須告知使用者；清單見 manifest「嵌入頁面資料流」）`, s.itemid);
    }
  }

  // 應用紀錄清單（f_applist*）只對非病人表單有效：一般表單帶了平台一律忽略，編輯器保存時存成 f_applist:false
  const appList = appListOf(draft);
  if (!noPatient && appList) report(!draft.source, draft.source ? 'W_APPLIST_NOT_NOPATIENT' : 'E_APPLIST_NOT_NOPATIENT',
    '應用紀錄清單（options.app_list／iot f_applist）只對非病人表單有效：一般表單帶了平台一律忽略，編輯器保存時存成 f_applist:false。' +
    '要用清單請一併設成非病人表單（options.no_patient:true），否則以 options.app_list:{ enabled:false } 關閉');
  if (noPatient) {
    const iot = draft.source ? draft.source.iot : iotOptionFields(m.options);
    const on = [iot.f_chtno === true && '依病歷號查近期紀錄（f_chtno）', iot.f_opdno === true && '依就醫號查當次（f_opdno）', iot.f_hideprevicon !== true && '顯示「上次紀錄」圖示'].filter(Boolean);
    if (on.length) warn('W_NOPATIENT_OPTION', `非病人表單卻開啟了${on.join('、')}：病歷號是保留代碼，平台的「上次紀錄」只看自己的；沒有特別理由請用 form_update_meta 的 options 關閉（f_chtno:false、f_opdno:false、hide_prev_icon:true）`);
    // 開了應用紀錄清單時，紀錄由清單以 recNo 開啟（一律載入既有紀錄），不需要這個選項
    if (iot.f_autoLoadOnOpen !== true && !appList) warn('W_NOPATIENT_AUTOLOAD', '非病人表單沒有開啟「開啟時自動取出」（f_autoLoadOnOpen）：從 struNote 的表單清單開啟不帶紀錄鍵（recNo），每人每張表單只有一筆；沒勾時開頁是空白表單，存檔會覆寫上次存的那一筆。除非每次都要從空白開始，請用 form_update_meta 的 options 開啟（auto_load_on_open:true）；以 recNo 開啟的應用紀錄清單與 APP 不受影響（帶 recNo 一律載入既有紀錄）。每人要填多筆時改開應用紀錄清單（options.app_list）');
    if (appList) {
      // 清單的顯示欄位取自存檔的明細（dictName），要是這張表單綁定的字典
      const bound = new Set(controls.flatMap(x => [x.node.dictionary, x.node.dicid]).filter(Boolean).map(String));
      const unbound = appList.fields.filter(f => !bound.has(f));
      if (unbound.length) warn('W_APPLIST_FIELD_UNBOUND', `應用紀錄清單的顯示欄位 ${unbound.map(f => `「${f}」`).join('、')} 不是這張表單綁定的字典：清單只能顯示綁了字典、有存檔的欄位，這些欄位在清單上會是空白；請改成表單裡欄位綁定的字典名稱（form_fields 可查）`);
      if (!appList.fields.length) warn('W_APPLIST_FIELD_UNBOUND', '應用紀錄清單沒有設定顯示欄位（options.app_list.fields）：清單只顯示紀錄鍵與存檔日期；建議挑 1～3 個綁了字典的欄位（第一個當標題）');
      warn('W_NOPATIENT_APPLIST', `應用紀錄清單已開啟${appList.title ? `（「${appList.title}」）` : ''}：上架後以「<站台>/note/?app=<範本ID>」開啟，列出填寫者本人在這張表單的紀錄，` +
        `新增時的紀錄鍵（recNo）是${APPLIST_RULE_TEXT[appList.key]}${appList.key_label ? `，畫面上叫「${appList.key_label}」` : ''}。` +
        '紀錄鍵只能用英數字與 _ . -（最多 64 字），不可放病歷號、身分證號、姓名；清單上的「刪除」是硬刪除、無法復原（每次存檔另寫的純文字紀錄不會一起刪）。' +
        '只有本人的紀錄（主管或他人看不到）；沒有分頁與日期範圍，最多列 500 筆。HIS 內沒有這個清單畫面（交付時必須告知使用者）');
    }
    if ((m.groups || []).length && m.shortcut) warn('W_NOPATIENT_HIS_LIST', `非病人表單設了捷徑與作業別（${m.groups.join('、')}），會出現在 HIS 清單：HIS 內開啟時 HIS 仍帶真實病歷號，存檔會被平台拒絕（站台關閉 API 存檔或退回直連倉儲時擋不到，紀錄會存在該病歷號下）。這類表單目前只在 struNote／表單頁使用，請 form_update_meta(groups: []) 拿掉作業別`);
    const writers = controls.map(x => x.node).filter(c => ['tohis', 'puthis'].includes(c.dicrole) && (c.dicid || c.dictionary));
    if (writers.length) warn('W_NOPATIENT_DICT_WRITE', `非病人表單有 ${writers.length} 個欄位寫入字典（${writers.slice(0, 8).map(c => '#' + c.itemid).join('、')}${writers.length > 8 ? '…' : ''}）：值會以保留代碼（預設 ${NOPATIENT_CODE}）存進倉儲，所有人的紀錄都在同一個代碼下，但只有建立者本人查得到、下載得到（資料下載對原作者與管理者也只含本人的紀錄），目前無法彙整他人的紀錄；不要用倉儲以病歷號查詢這類紀錄，不需要統計的欄位請不要綁字典`);
    warn('W_NOPATIENT_FORM', `非病人表單（f_nopatient）：struNote 不需病歷號，平台以保留代碼（預設 ${NOPATIENT_CODE}）開啟；紀錄表頭 chtno＝${NOPATIENT_CODE}、deptNo＝APP、opdno＝${NOPATIENT_SUBJECT}（紀錄主體）、recNo＝紀錄鍵（${appList ? '應用紀錄清單以 recNo 區分多筆' : 'struNote 的表單清單不帶，每人每張表單一筆；要多筆請開應用紀錄清單'}）。紀錄只有填寫者本人查得到、下載得到，查詢須帶 sheetid；HIS 內開啟時存檔會被平台拒絕，請從 struNote 使用。院內、院外站台都已支援（2026-11-22）；其他站台以 online_features 的 runtime.no_patient 為準，不支援的站台會把它當一般表單、要求病歷號，這時不要在該站台使用（不輸入真實病歷號，也不自行輸入保留代碼）。不要用倉儲以病歷號查詢這類紀錄（交付時必須告知使用者）`);
  }

  const pending = draft.pendingDictionaries || [];
  if (pending.length) warn('W_NEW_DICTIONARY', `有 ${pending.length} 個新字典：必須用「匯入表單及字典」匯入，否則綁定會靜默消失（04 結論 2）`);
  if (draft.source && draft.source.javascript) {
    warn('W_CUSTOM_JS', `保留原表單 JS（${draft.source.javascript.length} 字元），本工具未審查其內容，請人工審查後再使用`);
    // flag 開啟時另以片段同一套禁用 token 掃描原 JS：只告知，不擋、不改（docs/13 §三）
    if (enabled('formScript')) {
      const hits = scanCustomJs(draft.source.javascript);
      if (hits.length) warn('W_CUSTOM_JS_FINDINGS', `原表單 JS 含 ${hits.map(h => `「${h.token}」（${h.why}）`).join('、')}：這些在白名單片段是禁用的；人工審查時請特別看這幾處`);
    }
  }
  // 白名單片段（docs/13）：參數重新檢查（itemid 可能已被刪）、渲染後掃禁用 token；flag 關閉時不得輸出
  const snippets = (draft.script && draft.script.snippets) || [];
  if (snippets.length) {
    if (!enabled('formScript')) errors.push({ code: 'E_FEATURE_DISABLED', message: `draft 有 ${snippets.length} 個表單 JS 片段，但 feature flag formScript 已關閉：開啟 flag，或 form_set_script 帶空陣列清除` });
    const chk = checkSnippets(draft, snippets);
    for (const f of chk.findings) (f.level === 'error' ? errors : warnings).push({ code: f.code, message: f.message });
    const r = renderSnippets(draft);
    for (const f of r.findings) errors.push({ code: f.code, message: f.message });
    warn('W_FORM_SCRIPT', `表單有 ${r.snippets.length} 個 JS 片段（${r.snippets.map(s => `${s.template}#${s.id}${s.advanced ? '（進階）' : ''}${s.affects.length ? '→#' + s.affects.join(',#') : ''}`).join('；')}）：只在 2.0 runtime 執行、不影響 HIS 文字輸出與倉儲，樣式會影響列印版面；定稿計畫會原樣列出渲染後的程式碼`);
  }

  if ((m.hisTextKeys || []).length) {
    const { missing, case_mismatch } = hisTextKeyFindings(draft, m.hisTextKeys);
    if (missing.length || case_mismatch.length) {
      const parts = [missing.length && `缺 ${missing.join('、')}`, case_mismatch.length && `大小寫不同 ${case_mismatch.map(x => `${x.want}（表單上是 ${x.found}）`).join('、')}`].filter(Boolean);
      warnings.push({ code: 'W_HIS_TEXT_KEYS', message: `HIS 接收端要的文字鍵在頁籤名稱與 label 文字中找不到對應的 [鍵:]：${parts.join('；')}`, missing, case_mismatch });
    }
  }

  const nodes = controls.map(x => x.node);
  // 同一本字典被多個欄位寫入：key-value 以字典為鍵，存檔只留第一個有值的欄位（平台 scripts.js:570）；編輯器只提示不阻擋，這裡也一樣
  const writers = new Map();
  for (const c of nodes) {
    if (!['tohis', 'puthis'].includes(c.dicrole) || !(c.dicid || c.dictionary)) continue;
    const key = c.dicid || c.dictionary;
    writers.set(key, [...(writers.get(key) || []), c]);
  }
  for (const list of writers.values()) {
    if (list.length > 1) warn('W_DICT_DUP_WRITE', `字典「${list[0].dictionary}」被 ${list.map(c => '#' + c.itemid).join('、')} 寫入：存檔只留第一個有值的欄位，其他欄位的值不會進倉儲`, list[0].itemid);
  }
  // 先找再建：待新建字典的欄位，比對範圍內已有高信心候選時要改綁或寫出理由
  if (pending.length && dictIndex) {
    const names = captions(draft);
    for (const c of nodes.filter(n => !n.dicid && pending.some(p => p.name === n.dictionary))) {
      const caption = names.get(String(c.itemid)) || '';
      const hit = caption && suggest(dictIndex, { caption, datatype: c.datatype, unit: (draft.units || {})[c.itemid] || unitOf(caption) }, { deptNo: m.dept_no, limit: 3 }).find(x => x.confidence === 'high');
      if (hit) warn('W_DICT_CANDIDATE_EXISTS', `#${c.itemid}「${caption}」擬新建字典「${c.dictionary}」，但已有字典「${hit.name}」（${hit.id.slice(0, 8)}…，${hit.level}）：請改綁，或在計畫寫出不採用的理由`, c.itemid);
    }
  }
  // 字典補述與層級（docs/14）：綁定的字典沒有 memo、或只是科部層級（own／sub／dpt）→ 統計供計畫與審查用
  const dictOf = id => dictIndex ? dc.enrich(dictIndex.entries.find(e => e.id === id), m.dept_no) : null;
  const boundEntries = nodes.filter(c => c.dicid).map(c => dictOf(c.dicid)).filter(Boolean);
  const dictMissingMemo = boundEntries.filter(e => !e.memo).length + pending.filter(p => !p.memo).length;
  const dictDeptLevel = boundEntries.filter(e => ['own', 'sub', 'dpt'].includes(dc.level(e.dicType, m.dept_no))).length;
  // 表單預設（片語，F6）：使用者存下的填寫值，form_export 會原樣寫進套件（上架本文不含）
  const presets = (draft.source && draft.source.presets) || [];
  if (presets.length) {
    const found = presetPhiFindings(presets);
    found.forEach(f => (f.level === 'error' ? errors : warnings).push({ code: f.code, message: f.message }));
    if (!found.some(f => f.level === 'error')) warn('W_PRESETS_EXPORTED', `draft 帶有 ${presets.length} 筆表單預設（片語），form_export 會原樣寫進套件（上架不會）；不需要請 form_update_meta(drop_presets: true)`);
  }
  return {
    valid: errors.length === 0,
    ...(noPatient && { no_patient: true }),
    errors, warnings: mergeRepeated(warnings), ai, embeds,
    stats: {
      areas: draft.areas.length, controls: nodes.length,
      new_or_modified: controls.filter(x => x.touched).length,
      dict_bound: nodes.filter(c => c.dicid).length,
      dict_new: pending.length,
      dict_missing_memo: dictMissingMemo,
      dict_dept_level: dictDeptLevel,
      required: nodes.filter(c => c.required).length,
      formulas: nodes.filter(c => c.formula).length,
      macros: nodes.filter(c => c.datatype === 'action' || c.datatype === 'action2').length,
      ai_steps: ai.length,
      snippets: snippets.length,
      embeds: embedAreas.length,
      openpanels: embeds.filter(x => x.kind === 'openpanel').length
    }
  };
}
