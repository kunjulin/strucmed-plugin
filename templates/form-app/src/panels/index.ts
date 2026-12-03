/**
 * 擴充面板登記處：表單旁邊要多一塊自己的畫面（查詢外部資料、帶入欄位、一鍵執行巨集）時，在這個資料夾寫元件並登記在這裡。
 *
 * - 這個資料夾（src/panels/）是 APP 自己的程式：`scaffold-form-app.mjs --update` 不會覆寫這裡已有的檔案。
 *   範本的其他檔案更新時會被換掉，所以客製程式都放這裡（服務、樣式也放這裡），不要改 src/components、src/services。
 * - 面板只透過 props.bridge（services/formBridge.ts）讀寫表單；欄位編號從 props.fields 取，
 *   來源是 app.config.json 的 panels[範本 ID].fields，不要把 itemid 寫死在程式裡。
 * - 面板不寫 console、不把表單內容或查詢內容送進錯誤回報。
 *
 * 範例（src/panels/DemoPanel.tsx）：
 *   import { PanelProps } from './index';
 *   const DemoPanel = ({ bridge, fields }: PanelProps) => (
 *     <button onClick={() => bridge.setValues({ [fields.note]: '由面板帶入' })}>帶入</button>
 *   );
 *   export default DemoPanel;
 * 然後在下面的 panels 加一行：'<範本 ID>': DemoPanel,
 *
 * 掛點（hooks）：面板要用的另一個服務需要跟著 APP 登入、登出時才填（例如本機代理要用同一組帳密另外取 token）。
 * onLogin 的 payload 含使用者的密碼：只能送到 config.json 的 proxies 列出的同源路徑，不可存起來、不可寫 console、不可送進錯誤回報。
 */
import type { ComponentType } from 'react';
import type { FormBridge } from '../services/formBridge';
import type { LoginPayload, UserInfo } from '../types';

export interface PanelProps {
  templateId: string;
  /** app.config.json 的 panels[範本 ID].fields：名稱 → itemid。 */
  fields: Record<string, number>;
  /** app.config.json 的 panels[範本 ID].options：面板自己的其他設定（不可放帳密或金鑰）。 */
  options: Record<string, unknown>;
  bridge: FormBridge;
  userInfo: UserInfo;
}

/** 範本 ID → 面板元件。沒有登記的表單不顯示面板。 */
export const panels: Record<string, ComponentType<PanelProps>> = {
};

export interface AppHooks {
  /** 站台登入成功後呼叫一次（密碼錯誤時不會呼叫）。丟出的錯誤會被忽略，不影響登入。 */
  onLogin?: (payload: LoginPayload) => void;
  /** 登入狀態被清除時呼叫（token 換新失敗）。一般登出會清掉整個 sessionStorage，放在那裡的東西不必另外清。 */
  onLogout?: () => void;
}

/** 登入、登出掛點。用不到就留空。 */
export const hooks: AppHooks = {
};
