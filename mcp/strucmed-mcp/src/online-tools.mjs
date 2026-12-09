// Online tools (mode: online) — call the strucmed V2 API. Listed only when STRUCMED_ONLINE_BASE_URL is set;
// otherwise every call returns E_ONLINE_DISABLED. Browser login and tokens: see online.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { E, fail } from './errors.mjs';
import * as store from './store.mjs';
import * as online from './online.mjs';
import * as site from './site.mjs';
import * as dc from './dictcomment.mjs';
import { verifyScriptBlock } from './script-snippets.mjs';
import { INTEGRITY_ALG, packageHash } from './package.mjs';
import { walk, isControl } from './formtree.mjs';
import { isNoPatient } from './model.mjs';

const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;                       // 與伺服器 TemplatePackage.IsValidId 相同
const CODE_RE = /^[A-Za-z0-9_.-]{1,40}$/;                    // 科部、院區代碼等
const FOLDER_TYPES = ['usr', 'sub', 'dpt', 'sys', 'trash', 'ALL'];

function checkId(v, field) {
  if (!ID_RE.test(String(v ?? ''))) fail(E.INVALID_INPUT, `${field} 格式不正確（英數與 -，最多 64 字）`);
  return String(v);
}
function checkCode(v, field, required) {
  if (v === undefined || v === null || v === '') { if (required) fail(E.INVALID_INPUT, `缺少 ${field}`); return ''; }
  if (!CODE_RE.test(String(v))) fail(E.INVALID_INPUT, `${field} 格式不正確`);
  return String(v);
}

const LARGE_CHARS = 50000;
const SUBFORM_MAX = 30;                                     // online_subform_check 一次最多讀幾張子表單
// javascript 區塊的字數（F-07）：本工具上架的區塊一定有產生器標記註解（// generated-by: strucmed-skill …），只有標記行時沒有任何程式碼，
// 回 js_chars 0 並標 js_marker:true；有程式碼時 js_chars 仍是整個區塊的長度（含標記行）。W_SCRIPT_MODIFIED 的雜湊比對另走 verifyScriptBlock，不受影響
function jsInfo(content) {
  const text = String(content || '');
  const marker = /^\/\/ generated-by:/.test(text);
  const empty = marker && text.replace(/^(\/\/ generated-by:[^\n]*\n?)+/, '').trim() === '';
  return { js_chars: empty ? 0 : text.length, js_marker: marker };
}
const FOLDER_PAGE_DEFAULT = 10;

// 表單預設（片語）是使用者在 HIS 填好後存下的內容，可能含病人資料：online_template_get 一律帶 presets=false（平台 #271），
// 站台回 X-Strucmed-Presets: omitted 時套件的 presets 已是 []、integrity 已以 [] 計算。沒有這個標頭＝舊版站台忽略了參數，
// 在本機把 presets 清成 [] 並重算 integrity（原本的 integrity 就不符時不重算，留給 form_import 判定為竄改），再存檔或回傳。
export const PRESETS_QUERY = { presets: 'false' };
export function stripPresets(pkg, header) {
  if (String(header || '').trim().toLowerCase() === 'omitted') return { site_presets: 'omitted', cleared: 0 };
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return { site_presets: 'unsupported', cleared: 0 };
  const had = Array.isArray(pkg.presets) ? pkg.presets : [];
  const i = pkg.integrity;
  const valid = Array.isArray(pkg.form) && i && i.alg === INTEGRITY_ALG && i.sha256 === packageHash(pkg.form, had);
  pkg.presets = [];
  if (valid) pkg.integrity = { ...i, sha256: packageHash(pkg.form, []) };
  return { site_presets: 'unsupported', cleared: had.length };
}
const presetsWarning = s => `W_SITE_PRESETS_UNSUPPORTED：站台未支援 presets=false（回應沒有 X-Strucmed-Presets: omitted，可能是舊版站台），` +
  `已在本機把表單預設（片語）清成 []${s.cleared ? `（清除 ${s.cleared} 筆）` : ''}並重算 integrity，存檔與回傳都不含片語`;
// 範本套件的摘要：online_template_get(save:true) 只回這些，整包留在存檔
function summarize(pkg, chars) {
  const t = (pkg && pkg.template) || {};
  const form = Array.isArray(pkg && pkg.form) ? pkg.form : [];
  let controls = 0;
  const count = n => {
    if (Array.isArray(n)) return n.forEach(count);
    if (!n || typeof n !== 'object') return;
    if (n.datatype && n.itemid !== undefined && n.datatype !== 'text' && n.datatype !== 'newline') controls++;
    for (const k of ['item', 'itemtemp', 'datavalue', 'items', 'columns']) if (Array.isArray(n[k])) count(n[k]);
  };
  const areas = form.filter(x => x && x.itemtype !== 'javascript' && x.itemtype !== 'iot');
  count(areas);
  const types = {};
  for (const a of areas) types[a.itemtype] = (types[a.itemtype] || 0) + 1;
  return { template_id: String(t.templateID || ''), name: String(t.name || ''), shortcut: String(t.shortcut || ''), groups: Array.isArray(t.groups) ? t.groups : [],
    rev: t.rev ?? null, areas: areas.length, area_types: types, controls,
    ...jsInfo((form.find(x => x && x.itemtype === 'javascript') || {}).content),
    presets: Array.isArray(pkg && pkg.presets) ? pkg.presets.length : 0, dictionaries: Array.isArray(pkg && pkg.dictionaries) ? pkg.dictionaries.length : 0, chars };
}

// token 的科部取自登入時帶的 dept_no（online_login 參數或登入頁的科部欄），不是由 HIS 帳號推得（平台 V2NoteEndpoints.VerifyAsync）
const NO_DEPT = 'W_NO_DEPT：這次登入沒有帶科部，所以 dept_no 是空白（科部取自登入時填的科部代碼，不是由 HIS 帳號推得）。' +
  '字典比對、科部資料夾與 form_create 都需要科部：請 online_logout 後重新 online_login，由使用者在登入頁填科部（要自己輸入，淡色預填字不會送出）';

export const ONLINE_TOOLS = [
  {
    name: 'online_login',
    description: '（online）以瀏覽器登入 strucmed 站台（OAuth 2.0 授權碼 + PKCE，回呼到本機 127.0.0.1）。站台自動判斷院內（LVAIW）或院外（使用者設定的網址），回應的 site 標明。' +
      '會以系統瀏覽器開啟站台登入頁，**HIS 帳密由使用者在登入頁輸入，不經過 AI 工具**；本 tool 沒有帳密參數，絕不在對話中索取密碼。' +
      '最多等約 2 分鐘；還沒完成時回 pending:true 與 authorize_url（瀏覽器沒開時請使用者自行開啟），使用者完成後再呼叫一次即可，不會重開新的登入。' +
      '已登入時直接回目前狀態（already:true）。回傳的 login_flow 說明這次是 browser（經瀏覽器登入頁）或 reused（沿用本行程既有登入，沒開登入頁；上一次 browser 登入的回傳弄丟了，例如呼叫被中斷、使用者其實已在登入頁完成登入，下一次也會回 reused，請以 online_me 確認身分與科部），dept_source 說明科部來源：login_page（登入頁送出）、session（沿用上次登入）、none（沒帶科部，另附 W_NO_DEPT）。token 只存在本次 MCP 行程的記憶體，不回傳、不寫檔；access token 30 分鐘，其他線上 tool 會自動以 refresh token 換新，' +
      '同一次登入最長 8 小時，之後或 MCP 重啟（新對話、/reload-plugins）需重新登入。token 只能使用範本、字典與自己的 struNote 清單。',
    inputSchema: { type: 'object', properties: {
      dept_no: str('登入科部（token 的科部，選填）'), hospital: str('院區代碼（選填，預設 CGMH）') } },
    async handler({ dept_no, hospital }) {
      if (dept_no !== undefined) checkCode(dept_no, 'dept_no');
      if (hospital !== undefined) checkCode(hospital, 'hospital');
      const r = await online.login({ dept_no, hospital });
      // 瀏覽器已有 SSO 時不顯示登入頁，或使用者沒填登入頁的科部欄（預填值只是提示字）：登入成功但沒有科部，在這裡就講清楚，不等 online_me
      if (r.logged_in && !r.dept_no) return { ...r, warnings: [NO_DEPT],
        next: '請使用者 online_logout 後重新 online_login，並在登入頁的「科部」欄位自己輸入科部代碼（淡色的預填字只是提示，不會送出）' };
      return r;
    }
  },
  {
    name: 'online_logout',
    description: '（online）登出：呼叫站台 auth/revoke 作廢這次登入的 refresh token，並清除本行程記憶體中的 token。',
    inputSchema: { type: 'object', properties: {} },
    handler() { online.baseUrl(); return online.logout(); }
  },
  {
    name: 'online_folder_list',
    description: '（online，唯讀）列出資料夾中的範本（GET api/v2/folders/{type}/templates）。type 選填，預設 usr：usr 個人、sub 次專科、dpt 科部、sys 系統、trash 垃圾桶、ALL 全部。' +
      '預設每頁 10 筆、只回精簡欄位（template_id、name、shortcut、groups、modify_date、creator），超過時 more 說明還剩幾筆；要找特定範本請帶 q（名稱或捷徑），不要加大 page_size 把整個資料夾灌進對話。',
    inputSchema: { type: 'object', properties: {
      type: str('資料夾（選填，預設 usr 個人）', { enum: FOLDER_TYPES }), q: str('名稱或捷徑關鍵字（選填）'),
      page: { type: 'number', description: '頁次（選填，從 1 起）' }, page_size: { type: 'number', description: '每頁筆數（選填，預設 10，伺服器上限 200）' } } },
    async handler({ type = 'usr', q, page, page_size }) {
      if (!FOLDER_TYPES.includes(type)) fail(E.INVALID_INPUT, `type 必須是 ${FOLDER_TYPES.join('／')}`);
      const size = page_size === undefined ? FOLDER_PAGE_DEFAULT : page_size;
      const r = await online.call('GET', `api/v2/folders/${type}/templates`, { query: { q, page, pageSize: size } }, '讀取資料夾清單');
      // 3.9.3 驗收 F-09：平台每筆帶 description 等欄位，50 筆約 30 KB；這裡只留找範本要用的欄位
      const items = (Array.isArray(r && r.items) ? r.items : []).map(i => ({
        template_id: String(i.templateID || ''), name: String(i.templatename ?? i.name ?? ''), shortcut: String(i.shortcut || ''),
        groups: Array.isArray(i.groups) ? i.groups : [], ...(i.modifyDate && { modify_date: String(i.modifyDate) }), ...(i.creator && { creator: String(i.creator) }) }));
      const pg = Number((r && r.page) || page || 1), ps = Number((r && r.pageSize) || size), total = Number(r && r.total !== undefined ? r.total : items.length);
      const out = { folder: r && r.folder, exists: !!(r && r.exists), total, page: pg, page_size: ps, items };
      if (r && r.duplicates) out.duplicates = r.duplicates;
      if (r && r.corrupt) out.corrupt = r.corrupt;
      if (total > pg * ps) out.more = `還有 ${total - pg * ps} 筆沒列出：帶 q 篩選名稱或捷徑，或 page: ${pg + 1}`;
      return out;
    }
  },
  {
    name: 'online_template_get',
    description: '（online，唯讀）讀取範本套件 v2（GET api/v2/templates/{id}?presets=false，strucmed.template/v2：form、presets、dictionaries、template、integrity）。' +
      '**不含表單預設（片語）**：片語可能含病人資料，presets 一律是 []；站台回標頭 X-Strucmed-Presets: omitted 時 site_presets:"omitted"，' +
      '舊版站台忽略參數時在本機清成 [] 並重算 integrity，回 site_presets:"unsupported" 與 W_SITE_PRESETS_UNSUPPORTED。' +
      'save:true 時另存到 <workspace>/.strucmed/online/<id>.package.json，只回摘要（名稱、捷徑、作業別、rev、區塊與控制項數、JS 字數、存檔路徑；js_chars 只算程式碼：javascript 區塊只有產生器標記註解時回 0 並帶 js_marker:true），' +
      '可接著用 form_import 載入（要更新同一張範本帶 for_update:true）；細節請從存檔讀，不要把整包讀進對話。include_package:true 才連同整包回傳。',
    inputSchema: { type: 'object', required: ['template_id'], properties: {
      template_id: str('範本 ID（templateID）'), save: { type: 'boolean', description: '另存到工作目錄供 form_import 使用（只回摘要）' },
      include_package: { type: 'boolean', description: 'save:true 時仍回傳整包（範本很大時會占用大量對話內容，通常不需要）' } } },
    async handler({ template_id, save, include_package }) {
      const id = checkId(template_id, 'template_id');
      const r = await online.callChecked('GET', `api/v2/templates/${id}`, { query: PRESETS_QUERY }, '讀取範本');
      const pkg = r.json;
      const p = stripPresets(pkg, r.presets);
      const chars = JSON.stringify(pkg).length;
      // 本工具上架的片段 JS 有標記行與雜湊：不符＝上架後被人工改過（docs/13 §七 W_SCRIPT_MODIFIED）
      const script = verifyScriptBlock(((Array.isArray(pkg && pkg.form) ? pkg.form : []).find(x => x && x.itemtype === 'javascript') || {}).content);
      const warnings = [];
      if (p.site_presets !== 'omitted') warnings.push(presetsWarning(p));
      if (chars > LARGE_CHARS && !save) warnings.push(`W_LARGE_RESPONSE：範本約 ${chars} 字元；請改用 save:true（只回摘要，內容存檔）`);
      if (script && !script.matches) warnings.push(`W_SCRIPT_MODIFIED：表單 JS 的片段區塊與標記的雜湊不符（標記 ${script.sha256}、實際 ${script.actual}）：上架後被人工改過，本工具不為改過的內容負責；要以本工具重建請 form_import 後 form_set_script 整份重設`);
      if (!save) return { package: pkg, site_presets: p.site_presets, ...(script && { script }), ...(warnings.length && { warnings }) };
      const ws = store.workspace();
      const dir = path.join(ws.base, 'online');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${id}.package.json`);
      fs.writeFileSync(file, JSON.stringify(pkg, null, 2));
      const saved = path.relative(ws.root, file).split(path.sep).join('/');
      return { saved, summary: summarize(pkg, chars), site_presets: p.site_presets, ...(script && { script }), ...(warnings.length && { warnings }),
        notes: ['summary.rev 是套件裡 template.rev 的值，不是版本號：新建回 rev 1、取回常是 0；版本號以 online_template_versions 的 current_rev 為準',
          'summary.chars 是整個套件（含 dictionaries、integrity）的字元數，比上架計畫的 body_chars（只算 template＋form）大是正常的',
          '套件不含表單預設（片語）：presets 一律是 []（可能含病人資料，不存到本機）；要看或管理片語請在編輯器操作'],
        ...(include_package && { package: pkg }) };
    }
  },
  {
    name: 'online_subform_check',
    description: '（online，唯讀）檢查 draft 裡綁定子表單的段落（textarea 的 from_template_id）：逐一讀線上範本（GET api/v2/templates/{id}?presets=false），' +
      '回每個綁定的狀態：ok／missing（站台沒有這張範本，或已刪除）／forbidden（登入者讀不到）／bad_id。ok 的另外檢查：子表單裡又有綁定子表單的段落（平台只支援一層，E_SUBFORM_NESTED）、' +
      '子表單沒有任何區塊勾「回傳文字」（W_SUBFORM_NO_TEXT，雙擊後帶不回文字）、子表單是非病人表單而母表單不是（W_SUBFORM_CHILD_NOPATIENT）、綁到自己（E_SUBFORM_SELF）。' +
      '沒有範本 ID、雙擊時從清單選的段落列 W_SUBFORM_PICKER。不寫入、不改 draft；子表單內容不回傳（只回名稱、捷徑與檢查結果）。G2 定稿前、母表單上架前呼叫。',
    inputSchema: { type: 'object', required: ['draft_id'], properties: { draft_id: str('母表單的 draft id') } },
    async handler({ draft_id }) {
      const d = store.loadDraft(draft_id);
      const binds = [];
      walk(d, n => { if (isControl(n) && n.datatype === 'textarea' && n.fromTemplate) binds.push({ itemid: Number(n.itemid), template_id: String(n.fromTemplateID || ''), dictionary: n.dictionary || '', dicid: n.dicid || '' }); });
      if (!binds.length) return { bindings: [], errors: [], warnings: [], note: '這個 draft 沒有綁定子表單的段落' };
      const own = new Set([d.source && d.source.iot && d.source.iot.templateID, d.source && d.source.iot && d.source.iot.sheetid, d.published && d.published.templateID].filter(Boolean).map(String));
      const parentNoPatient = isNoPatient(d);
      const ids = [...new Set(binds.map(b => b.template_id).filter(Boolean))];
      if (ids.length > SUBFORM_MAX) fail(E.INVALID_INPUT, `一張表單綁定了 ${ids.length} 張不同的子表單，超過一次檢查的上限 ${SUBFORM_MAX}`);
      const info = new Map();
      for (const id of ids) {
        if (!ID_RE.test(id)) { info.set(id, { status: 'bad_id' }); continue; }
        if (own.has(id)) { info.set(id, { status: 'self' }); continue; }
        const r = await online.callRaw('GET', `api/v2/templates/${id}`, { query: PRESETS_QUERY }, '讀取子表單');
        if (r.status === 404) { info.set(id, { status: 'missing' }); continue; }
        if (r.status === 403) { info.set(id, { status: 'forbidden' }); continue; }
        if (r.status < 200 || r.status >= 300) fail(E.UPSTREAM, `讀取子表單 ${id} 失敗（HTTP ${r.status}）`, { status: r.status, template_id: id });
        const pkg = r.json || {};
        const form = Array.isArray(pkg.form) ? pkg.form : [];
        const iot = form.find(x => x && x.itemtype === 'iot') || {};
        const nested = [];
        const visit = node => {
          if (!node || typeof node !== 'object') return;
          if (node.datatype === 'textarea' && node.fromTemplate) nested.push(Number(node.itemid));
          for (const k of ['item', 'items']) if (Array.isArray(node[k])) node[k].forEach(visit);
        };
        form.forEach(visit);
        const areas = form.filter(x => x && x.itemtype && !['iot', 'javascript'].includes(x.itemtype));
        const t = pkg.template || {};
        info.set(id, { status: 'ok', name: String(t.name || ''), shortcut: String(t.shortcut || ''), nested,
          returns_text: areas.some(a => a.gettext === true), no_patient: iot.f_nopatient === true });
      }
      const errors = [], warnings = [];
      const bindings = binds.map(b => {
        if (!b.template_id) { warnings.push(`W_SUBFORM_PICKER：#${b.itemid} 沒有指定子表單，HIS 內雙擊時從清單選（使用者選哪張就存哪張）；要固定一張請 form_update_control 帶 from_template_id`); return { ...b, status: 'picker' }; }
        const x = info.get(b.template_id);
        const tag = `#${b.itemid}→${b.template_id}`;
        if (x.status === 'bad_id') errors.push(`E_SUBFORM_ID：${tag} 範本 ID 格式不正確（英數與 -，最多 64 字）`);
        if (x.status === 'self') errors.push(`E_SUBFORM_SELF：${tag} 綁到這張表單自己`);
        if (x.status === 'missing') errors.push(`E_SUBFORM_MISSING：${tag} 站台沒有這張範本（未上架或已刪除）；子表單要先上架，再把它的範本 ID 綁進母表單`);
        if (x.status === 'forbidden') warnings.push(`W_SUBFORM_FORBIDDEN：${tag} 登入者讀不到這張範本（可能在別的科部資料夾）；請確認 HIS 使用者開得到它`);
        if (x.status === 'ok') {
          if (x.nested.length) errors.push(`E_SUBFORM_NESTED：${tag}「${x.name}」裡的段落 #${x.nested.join('、#')} 又綁了子表單；平台只支援一層（在子表單裡雙擊會被擋），請先改掉子表單的綁定`);
          if (!x.returns_text) warnings.push(`W_SUBFORM_NO_TEXT：${tag}「${x.name}」沒有任何區塊勾「回傳文字」，雙擊填完帶不回文字`);
          if (x.no_patient && !parentNoPatient) warnings.push(`W_SUBFORM_CHILD_NOPATIENT：${tag}「${x.name}」是非病人表單，掛在病人表單下時子表單紀錄會以病人的病歷號存檔；請確認這是預期的`);
        }
        const { nested, ...rest } = x;
        return { ...b, ...rest, ...(nested && nested.length && { nested_itemids: nested }) };
      });
      return { bindings, errors, warnings, ok: !errors.length };
    }
  },
  {
    name: 'online_me',
    description: '（online，唯讀）目前登入者（GET api/v2/me）：user_id、name、dept_no、可用資料夾代碼（usr／sub／dpt）、是否管理者、token 到期時間。',
    inputSchema: { type: 'object', properties: {} },
    async handler() {
      const r = await online.call('GET', 'api/v2/me', {}, '讀取登入者');
      const out = { user_id: String(r.userId || ''), name: String(r.name || ''), dept_no: String(r.deptNo || ''),
        folders: r.folders && typeof r.folders === 'object' ? r.folders : {}, is_admin: !!r.isAdmin, token_expires_at: r.tokenExpiresAt || null };
      if (!out.dept_no) out.warnings = [NO_DEPT];
      return out;
    }
  },
  {
    name: 'online_features',
    description: '（online，唯讀）站台功能狀態：api/health、api/v2/runtime/features（登入者的存檔／查詢開關與白名單命中；runtime.no_patient＝站台是否支援非病人表單，runtime.app_records＝院外站台讓非病人表單的紀錄經登入後的 records/* 存取（應用紀錄清單可用；這時 save／query 是 false 也不影響非病人表單），' +
      'supported:true 時 chtno 是保留代碼，false 時 reason 說明是站台尚未更新還是停用）、' +
      'api/llm-config（只回 enabled 與 base_url；不回傳任何 token）、api/v2/runtime/apps（嵌入頁 APP 目錄：經啟動橋接頁 app-launch.html 啟動的 APP 代號、名稱、實際主機、送出的欄位；' +
      '寫成本機快取 .strucmed/embed-apps.json，form_validate 據此揭露嵌入頁面資料流）。任一端點失敗只標 available:false 並回 warnings，不中斷。',
    inputSchema: { type: 'object', properties: {} },
    async handler() {
      const user = online.currentUser();
      const out = { site: site.describe(), health: { available: false }, runtime: { available: false }, llm_gateway: { available: false, enabled: false }, embed_apps: { available: false }, warnings: [] };
      if (out.site.profile === 'external') out.warnings.push('W_SITE_EXTERNAL：院外站台沒有 LlmGateway 與 FMapi，模型白名單使用內建靜態表。表單的 LLM 控制項、LLMQUERY、LLMvision 改走站台允許的院外 LLM 服務（目前 OpenAI），VOICETOTEXT 與語音小助手改走院外語音服務（OpenAI、Groq）；使用者自備 API 金鑰（只存在瀏覽器），巨集指定的院內模型代號會被忽略、改用設定畫面選的模型，第一次使用會出現「院外 LLM／語音轉錄使用注意事項」。院內模型（含只經 Gateway 的 nemotron35 系列）的行為請回院內實測；IE 舊版 temp.html 在院外不提供');
      const probe = async (what, fn) => { try { return await fn(); } catch (e) { out.warnings.push(`${what} 無法讀取：${e.message}`); return null; } };
      const h = await probe('api/health', () => online.call('GET', 'api/health', {}, '讀取健康狀態'));
      if (h) out.health = { available: true, ok: !!h.ok, ts: h.ts || null };
      const f = await probe('api/v2/runtime/features', () => online.call('GET', 'api/v2/runtime/features', { query: { user: user.userId, deptNo: user.deptNo } }, '讀取 runtime 功能'));
      // 非病人表單（f_nopatient）：站台回 noPatientChtno（保留代碼）才算支援；沒有這個欄位＝站台尚未更新，空字串＝站台停用
      // app_records（平台 #294，V2:Note:AppRecords）：院外站台不開 save／query（那兩個也管病人紀錄），只讓需要登入的 records/* 處理本人的非病人表單紀錄；
      // 這時 save、query 是 false，但非病人表單照樣能存、應用紀錄清單照樣能用。舊站台沒有這個欄位＝false
      if (f) out.runtime = { available: true, presets: !!f.presets, record_delete: !!f.recordDelete, save: !!f.save, query: !!f.query, app_records: f.appRecords === true,
        no_patient: typeof f.noPatientChtno === 'string' && f.noPatientChtno
          ? { supported: true, chtno: f.noPatientChtno }
          : { supported: false, reason: f.noPatientChtno === '' ? '站台停用非病人表單（保留代碼設成空字串）：f_nopatient 的表單照一般表單處理' : '站台沒有回 noPatientChtno：尚未更新到支援非病人表單的版本，f_nopatient 的表單會被當成一般表單、要求病歷號' } };
      const g = await probe('api/llm-config', () => online.call('GET', 'api/llm-config', { headers: { 'X-Asr-Site': 'strucmed' } }, '讀取 LLM 閘道設定'));
      // 刻意只取狀態欄位：g.token 是瀏覽器型金鑰，不得進入回應、log 或檔案
      if (g) out.llm_gateway = { available: true, enabled: !!g.enabled, base_url: g.enabled ? String(g.baseUrl || '') : null, site: g.site ? String(g.site) : null,
        has_endpoints: Array.isArray(g.endpoints) ? g.endpoints.length > 0 : !!g.endpoints };
      // 嵌入頁 APP 目錄（平台 PLAN-APP-LAUNCH-BRIDGE §5.3）：只有代號、名稱、主機、送出的欄位。舊站台沒有這個端點 → 只列 warning
      const a = await probe('api/v2/runtime/apps', () => online.call('GET', 'api/v2/runtime/apps', {}, '讀取嵌入頁 APP 目錄'));
      if (a) {
        const list = v => (Array.isArray(v) ? v.map(String) : []);
        const apps = (Array.isArray(a.apps) ? a.apps : []).filter(x => x && x.id).map(x => ({ id: String(x.id), name: String(x.name || ''), host: String(x.host || ''),
          sends: list(x.sends), outputs: list(x.outputs), forwardContext: String(x.forwardContext || 'none'), ready: !!x.ready }));
        let origin = '';
        try { origin = new URL(online.baseUrl()).origin; } catch { origin = ''; }
        out.embed_apps = { available: true, enabled: !!a.enabled, apps };
        if (origin) store.saveEmbedApps({ origin, fetched_at: new Date().toISOString(), enabled: !!a.enabled, apps });
      }
      return out;
    }
  },
  {
    name: 'online_dictionary_search',
    description: '（online，唯讀）搜尋線上字典（GET api/v2/dictionaries?scope=match|exact|all&q=）：match＝登入者科部 4 層比對（與編輯器相同），exact＝只比對 token 的科部，' +
      'all＝全院（含他體系，level=other；必須帶 q 或 page），找別科已有的字典做交換引用時用。page／page_size 分頁（has_more 表示還有下一頁）。' +
      '每筆另回 memo_by／memo_at（補述最後由誰、何時寫）；回應的 memo_keys 是站台接受的補述欄位（舊站台沒有 func／usecase／interop）。' +
      '每筆回 level（sys／own／sub／dpt／system）、desc（一行說明）、sys（體系標記：體系管理者升級時寫入，id 與 dic_type 不變；同體系他科也看得到）、memo（補述）、fhir、alias_of、etag（寫 memo 時要帶）；清單體系優先。' +
      'update_index:true 時把結果寫成本機字典索引（取代 dictionary_load 的 CSV），之後 dictionary_search 與 form_add_control 的字典比對、dicid 驗證都依此索引；要完整索引請不帶 q。' +
      'update_index:true 且不帶 q 時只回摘要（index_count、level_counts、duplicates 數、warnings），不回 items；要看內容請帶 q。',
    inputSchema: { type: 'object', properties: {
      q: str('名稱、說明或補述的關鍵字（選填，最多 50 字；scope=all 時必須帶 q 或 page）'), scope: str('match（預設）、exact 或 all', { enum: ['match', 'exact', 'all'] }),
      page: { type: 'number', description: '分頁頁次（從 1 起，選填）' }, page_size: { type: 'number', description: '每頁筆數（預設 100，最多 500）' },
      update_index: { type: 'boolean', description: '把結果寫入本機字典索引（.strucmed/dictionaries.json）；scope=all 時是合併加入（不取代），讓他科字典也能以 id 綁定與推薦；不帶 q 時只回摘要' } } },
    arg_hints: { dept_no: '科部取自登入（登入頁的科部欄），本工具不接受；要找別科的字典請用 scope:"all"' },
    async handler({ q, scope, page, page_size, update_index }) {
      if (q !== undefined && q !== null && String(q).length > 50) fail(E.INVALID_INPUT, 'q 最多 50 字');
      if (scope !== undefined && !['match', 'exact', 'all'].includes(scope)) fail(E.INVALID_INPUT, 'scope 必須是 match、exact 或 all');
      if (scope === 'all' && !String(q || '').trim() && page === undefined) fail(E.INVALID_INPUT, 'scope=all 必須帶 q 或 page（全院字典很多）');
      if (page !== undefined && !(Number.isInteger(page) && page >= 1)) fail(E.INVALID_INPUT, 'page 從 1 起');
      if (page_size !== undefined && !(Number.isInteger(page_size) && page_size >= 1 && page_size <= 500)) fail(E.INVALID_INPUT, 'page_size 必須是 1–500');
      const user = online.currentUser();
      const r = await online.call('GET', 'api/v2/dictionaries', { query: { scope, q, page, pageSize: page_size } }, '搜尋字典');
      const items = Array.isArray(r && r.items) ? r.items : [];
      const deptNo = String((r && r.deptNo) || user.deptNo);
      const entries = items.map(d => dc.fromItem(d, deptNo)).filter(e => e.dicName)
        .sort((a, b) => dc.levelRank(a.level) - dc.levelRank(b.level) || String(b.createDate).localeCompare(String(a.createDate)));
      const result = { dept_no: deptNo, scope: String((r && r.scope) || scope || 'match'), levels: (r && r.levels) || [],
        total: Number.isFinite(r && r.total) ? r.total : entries.length, truncated: !!(r && r.truncated),
        ...(page !== undefined && { page: r && r.page, page_size: r && r.pageSize, has_more: !!(r && r.hasMore) }),
        memo_keys: Array.isArray(r && r.memoKeys) ? r.memoKeys.map(String) : dc.LEGACY_MEMO_KEYS,
        items: entries.map(e => ({ id: e.id, dic_type: e.dicType, level: e.level, name: e.dicName, desc: e.desc, sys: e.sys || null, memo: e.memo || null, fhir: e.fhir || [],
          alias_of: e.alias_of || '', etag: e.etag, memo_by: e.memo_by || '', memo_at: e.memo_at || '', comment: e.dicComment, create_date: e.createDate })), warnings: [] };
      if (!Array.isArray(r && r.memoKeys)) result.warnings.push('W_SERVER_OLD_MEMO_KEYS：站台沒有回報支援的補述欄位，視為舊站台：寫入時會略過 func／usecase／interop');
      store.rememberMemoKeys(result.memo_keys);
      if (items.length && !items.some(d => d.etag !== undefined)) result.warnings.push('W_SERVER_OLD：站台尚未升級字典 JSON 說明（回應沒有 etag／level）；memo 與升級申請工具會失敗，desc／memo 由本機解析 dicComment 推得');
      if (update_index && result.scope === 'all') {
        // 全院結果合併進索引（不取代本科部的比對範圍）：他科字典 level=other，名稱比對不會自動綁它，只能以 id 綁定
        const idx = store.loadDictIndex() || { loadedAt: new Date().toISOString(), source: 'online api/v2/dictionaries scope=all', deptNo, hasIds: true, entries: [], deleted: 0, warnings: [], duplicates: [] };
        let added = 0;
        for (const e of entries) {
          const i = idx.entries.findIndex(x => x.id === e.id);
          if (i >= 0) idx.entries[i] = { ...idx.entries[i], ...e, level: idx.entries[i].level || e.level }; else { idx.entries.push(e); added++; }
        }
        store.saveDictIndex(idx);
        result.index_updated = true;
        result.index_added = added;
        result.index_count = idx.entries.length;
      } else if (update_index) {
        if (q) result.warnings.push('W_INDEX_PARTIAL：索引只包含符合關鍵字的字典；要完整索引請不帶 q 再呼叫一次');
        if (page !== undefined) result.warnings.push('W_INDEX_PARTIAL：索引只包含這一頁；要完整索引請不帶 page 再呼叫一次');
        if (result.truncated) result.warnings.push('W_INDEX_TRUNCATED：伺服器截斷了清單，索引不完整');
        const byName = {};
        for (const e of entries) (byName[e.dicName] ||= []).push(e);
        store.saveDictIndex({ loadedAt: new Date().toISOString(), source: `online api/v2/dictionaries scope=${result.scope}`, deptNo: result.dept_no, hasIds: true, memoKeys: result.memo_keys,
          entries, deleted: 0, warnings: [], duplicates: Object.entries(byName).filter(([, v]) => v.length > 1).map(([name, v]) => ({ name, ids: v.map(x => x.id) })) });
        result.index_updated = true;
        result.index_count = entries.length;
      }
      // 不帶 q 是建索引，不是查詢：全院字典上萬本，items 會超過工具輸出上限（F-17）
      if (update_index && !String(q || '').trim()) {
        const { items: _items, ...summary } = result;
        const level_counts = {};
        for (const e of entries) level_counts[e.level || 'other'] = (level_counts[e.level || 'other'] || 0) + 1;
        const names = entries.map(e => e.dicName);
        return { ...summary, summary_only: true, level_counts, duplicates: new Set(names.filter((n, i) => names.indexOf(n) !== i)).size };
      }
      return result;
    }
  },
  {
    name: 'online_dictionary_usage',
    description: '（online，唯讀）字典使用索引（平台每日掃描全院範本內容得到；只有範本名稱、資料夾與欄位 id，不含病人資料）。' +
      '帶 dic_id：GET api/v2/dictionaries/{id}/usage → 用到這本字典的範本與欄位；不帶：GET api/v2/dictionaries/usage → 各字典的使用表單數，並記進本機索引供 dictionary_suggest 排序。' +
      '索引沒有掃描過（站台未開 V2:ScanEnabled）回 W_USAGE_NOT_SCANNED。',
    inputSchema: { type: 'object', properties: { dic_id: str('字典 id（選填）') } },
    async handler({ dic_id }) {
      const id = dic_id !== undefined && dic_id !== null && dic_id !== '' ? checkId(dic_id, 'dic_id') : '';
      const r = await online.callRaw('GET', id ? `api/v2/dictionaries/${id}/usage` : 'api/v2/dictionaries/usage', {}, '讀取字典使用索引');
      if (r.status === 403 || r.status === 404) fail(E.UPSTREAM, `W_SERVER_OLD：站台尚未開放字典使用索引給 strucmed-mcp（HTTP ${r.status}）`);
      if (r.status === 401) fail(E.AUTH, '登入已過期，請重新 online_login');
      if (r.status !== 200) fail(E.UPSTREAM, `讀取字典使用索引失敗（HTTP ${r.status}）`);
      const j = r.json || {};
      const warnings = j.scannedAt ? [] : ['W_USAGE_NOT_SCANNED：字典使用索引還沒有掃描結果（請平台負責人開啟 V2:ScanEnabled）；使用表單數一律為 0'];
      if (id) {
        const templates = (Array.isArray(j.templates) ? j.templates : []).map(t => ({ template_id: String(t.templateID || ''), name: String(t.templatename || ''), folder: String(t.folder || ''),
          itemids: String(t.itemIds || '').split(',').map(x => x.trim()).filter(Boolean) }));
        return { dic_id: id, scanned_at: j.scannedAt || null, count: Number(j.count) || templates.length, templates, warnings };
      }
      const counts = j.counts && typeof j.counts === 'object' ? Object.fromEntries(Object.entries(j.counts).map(([k, v]) => [k, Number(v) || 0])) : {};
      const idx = store.loadDictIndex();
      if (idx) store.saveDictIndex({ ...idx, usage: { scannedAt: j.scannedAt || null, counts } });
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => ({ dic_id: k, count: v, name: (idx && (idx.entries.find(e => e.id === k) || {}).dicName) || '' }));
      return { scanned_at: j.scannedAt || null, dictionaries: Object.keys(counts).length, top, index_updated: !!idx, warnings };
    }
  }
];
