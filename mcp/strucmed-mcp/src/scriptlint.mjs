// v0.2：計算式、巨集、HIS 參照的離線檢查。
// 每條規則都對應平台 runtime 的實際行為（平台 web/js/TempHtml.js），不是一般 Excel 規則。
// finding：{ code, level:'error'|'warn', message }。level=error 的項目由 validate 依「是否本次新增／修改」
// 決定要當 error 還是 warning（原表單既有）；level=warn 一律是 warning。
import { check } from './calx.mjs';
import { classify, STEP, AIRESULT_RUNTIME_VER, FORMULA_REPLACED, LLM_MODELS, LLM_ALIASES, LLM_REMOVED, VISION_MODELS, ASR_PROVIDERS, ASR_REMOVED, ATTACH_MODELS, GATEWAY_ONLY_MODELS, GATEWAY_MODEL_MAX_BYTES, LLM_SUNSET, LLM_DEFAULT_MODEL, LLM_DEFAULT_RUNTIME_VER, sunsetModel, sunsetPassed, ATTACH_KINDS, ATTACH_KIND_LABELS } from './calx-catalog.mjs';
import { checkAlias, gatewayModelFor } from './policy.mjs';
import { checkUrl, launchBridge, BRIDGE_PAGE } from './embed.mjs';
import { enabled } from './flags.mjs';

// 需要 numeral.js／jStat 的內建函數（2026-09-28 以 tools/v0-harness/calx-parity.html 在真實 Calx 2.2.8 實測）。
// 舊版 TempHtml.html 沒有載入這兩個套件：
//   numeral.js 缺 → "#NAME?"：DOLLAR FIXED TEXT VALUE
//   jStat 缺 → "#ERROR_JSTAT_JS_REQUIRED!"：44 個統計函數
//   jStat 缺且沒有防呆 → 直接拋錯：STDEVA ERF ERFC
// 新版平台已補載入（實測全部可用），但 HIS 端要等該版本部署後才生效 → 只列警告。
// 確認已部署後，可在 .strucmed/policy.json 設 "runtime_has_numeral_jstat": true 關閉此警告。
export const UNAVAILABLE = new Map([
  ...['DOLLAR', 'FIXED', 'TEXT', 'VALUE'].map(n => [n, '缺 numeral.js，回傳 #NAME?']),
  ...['AVEDEV', 'AVERAGEA', 'BETADIST', 'BETAINV', 'BINOMDIST', 'BINOMINV', 'CHISQDIST', 'CHISQINV', 'CONFIDENCENORM', 'CONFIDENCET', 'CORREL', 'COVARIANCEP', 'COVARIANCES', 'DEVSQ', 'EXPONDIST', 'FDIST', 'FINV', 'FORECAST', 'GAMMA', 'GAMMALN', 'GAUSS', 'GEOMEAN', 'KURT', 'LINEST', 'LOGNORMDIST', 'LOGNORMINV', 'MEDIAN', 'NEGBINOMDIST', 'NORMDIST', 'NORMINV', 'NORMSDIST', 'NORMSINV', 'PEARSON', 'POISSONDIST', 'SKEW', 'SKEWP', 'SLOPE', 'STDEVPA', 'STEYX', 'TDIST', 'TINV', 'TRIMMEAN', 'VARA', 'VARPA'].map(n => [n, '缺 jStat，回傳 #ERROR_JSTAT_JS_REQUIRED!']),
  ...['STDEVA', 'ERF', 'ERFC'].map(n => [n, '缺 jStat，執行時拋錯'])
]);

const err = (code, message) => ({ code, level: 'error', message });
const warn = (code, message) => ({ code, level: 'warn', message });

// ── 平台的步驟與參數切分（平台 web/js/TempHtml.js extractPiplineSteps，20261124b 起；kunjulin/strucmed#264）──
// 引號（" 或 '，以同一種引號結束）內的逗號與括號不算分隔與深度；沒有反斜線跳脫（"" 是結束後立刻再開始，自然成立）。
// IE11 的 web/temp.html（20261118）與編輯器 scripts.js 的 AttachSplitTop 同一套切法。
export function platformSplit(s) {
  const steps = [];
  let cur = '', depth = 0, q = '';
  for (const ch of String(s)) {
    if (q) { if (ch === q) q = ''; cur += ch; continue; }
    if (ch === ',' && depth === 0) { steps.push(cur.trim()); cur = ''; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    cur += ch;
  }
  if (cur) steps.push(cur.trim());
  return { steps, depth, unterminated: !!q };
}
// 20261124b 以前的 runtime：只計算括號深度，不理會引號（HIS 端還沒部署新版時，字串裡的逗號或括號會被切開）
export function legacySplit(s) {
  const steps = [];
  let cur = '', depth = 0;
  for (const ch of String(s)) {
    if (ch === ',' && depth === 0) { steps.push(cur.trim()); cur = ''; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    cur += ch;
  }
  if (cur) steps.push(cur.trim());
  return { steps, depth };
}
const sameSplit = (a, b) => JSON.stringify(a.steps) === JSON.stringify(b.steps);
// Calx 字串的切分（Calx 的字串可用 \" 跳脫；runtime 切分不認反斜線）：用來偵測 runtime 切分與 Calx 解析不一致
export function calxSplit(s) {
  const steps = [];
  let cur = '', depth = 0, q = null;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (q) {
      cur += ch;
      if (ch === '\\' && i + 1 < str.length) { cur += str[++i]; continue; }
      if (ch === q) q = null;
      continue;
    }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === ',' && depth === 0) { steps.push(cur.trim()); cur = ''; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    cur += ch;
  }
  if (cur) steps.push(cur.trim());
  return { steps, depth, unterminated: !!q };
}

const isIntLiteral = t => /^\s*\d+\s*$/.test(t);
const strLiteral = t => { const m = /^\s*(["'])([\s\S]*)\1\s*$/.exec(t); return m ? m[2] : null; };

// ctx：{ controls: Map<string itemid, node>, policy: {llm_models?:string[]}, self?: itemid }
function refFindings(info, ctx, out, what) {
  const refs = [];
  for (const c of info.cells) {
    if (c.fixed) { out.push(err('E_FORMULA_REF', `${what}使用固定參照（$ 符號）：表單中取不到值（實測回傳 FALSE），請改寫成 ${c.addr}`)); continue; }
    const m = /^A(\d+)$/.exec(c.addr);
    if (!m) { out.push(err('E_FORMULA_REF', `${what}參照了「${c.addr}」：只能用 A<itemid> 參照控制項`)); continue; }
    refs.push(m[1]);
    if (!ctx.controls) continue;
    const n = ctx.controls.get(m[1]);
    if (!n) out.push(err('E_REF_BROKEN', `${what}參照的 A${m[1]} 不存在`));
    else if (n.tocalc === false) out.push(err('E_FORMULA_REF_NOT_CALC', `${what}參照的 A${m[1]}（${n.datatype}）沒有勾「參與計算」，runtime 取不到值`));
    if (ctx.self !== undefined && String(ctx.self) === m[1] && what === '計算式') out.push(err('E_FORMULA_CYCLE', `計算式參照自己（A${m[1]}）`));
  }
  if (info.ranges.length) out.push(warn('W_FORMULA_RANGE', `${what}使用範圍參照（${info.ranges.map(r => `${r.from}:${r.to}`).join('、')}）：itemid 不連續時會包含無關的欄位`));
  for (const r of info.ranges) {
    const a = /^A(\d+)$/.exec(r.from), b = /^A(\d+)$/.exec(r.to);
    if (a && b) for (let i = Number(a[1]); i <= Number(b[1]) && i - Number(a[1]) < 500; i++) refs.push(String(i));
  }
  if (info.sheets.length) out.push(err('E_FORMULA_REF', `${what}使用跨表參照（${info.sheets.map(s => s.sheet).join('、')}），表單中沒有其他工作表`));
  for (const v of info.variables) {
    if (!['TRUE', 'FALSE', 'NULL'].includes(v.name.toUpperCase())) {
      out.push(err('E_FORMULA_UNDEFINED_VARIABLE', `${what}中的「${v.name}」不是函數、字串或 A<itemid>，runtime 會得到 #UNDEFINED_VARIABLE!（文字請加引號）`));
    }
  }
  for (const s of info.strings) {
    if (/(^|[^A-Za-z0-9_])[Aa]\d+/.test(s.text)) {
      out.push(warn('W_RENUMBER_STRING', `${what}的字串「${s.text.slice(0, 20)}」含 A<數字> 樣式：編輯器「重新編號」會把它當成參照一起改掉`));
    }
  }
  return refs;
}

// context：'formula'（label 計算式、imgbox 函數網址）或 'macro'（巨集步驟、LLM 控制項 prompt）
function functionFindings(info, context, out, what, ctx = {}, src) {
  for (const f of info.functions) {
    const cls = classify(f.name);
    if (cls === null) {
      const stepName = Object.keys(STEP).find(k => k.toUpperCase() === f.name);
      if (stepName) out.push(err('E_MACRO_STEP_POSITION', `${stepName} 只能是巨集步驟的開頭，而且大小寫必須是「${stepName}」；寫在其他位置會得到 #NAME?`));
      else out.push(err('E_FORMULA_UNKNOWN_FUNCTION', `未知的函數 ${f.raw}()：runtime 會得到 #NAME?`));
      continue;
    }
    if (UNAVAILABLE.has(f.name) && !(ctx.policy && ctx.policy.runtime_has_numeral_jstat)) {
      out.push(warn('W_FORMULA_FN_NEEDS_DEPLOY', `${f.raw}() 需要新版平台部署到 HIS 端後才可用（舊版${UNAVAILABLE.get(f.name)}）`));
    }
    if (cls === 'custom') {
      // CUSTOMFUNC("name", …)＝window[name].apply（平台 TempHtml.js:465）：只放行本 draft 片段渲染出的函數，且第一個參數必須是字串字面值
      // ctx.scriptFunctions：null＝flag formScript 關（一律禁止）；陣列＝本 draft 目前定義的函數名（片段可以晚於巨集建立，缺的延後到 form_validate）
      const list = Array.isArray(ctx.scriptFunctions) ? ctx.scriptFunctions.map(String) : null;
      const arg = src !== undefined ? argText(src, f, 0) : null;
      const name = arg === null ? null : strLiteral(arg);
      if (context === 'formula') out.push(err('E_FORBIDDEN_FUNCTION', `${f.raw}() 不能放在計算式（每次重算都會執行）；只能在巨集呼叫本 draft 以 form_set_script 的 lookup 片段定義的函數`));
      else if (list === null) out.push(err('E_FORBIDDEN_FUNCTION', `${f.raw}() 不在本工具允許範圍（任意函數名）；feature flag formScript 開啟時只允許呼叫本 draft 以 form_set_script 的 lookup 片段（trigger customfunc）定義的函數`));
      else if (name === null) out.push(err('E_FORBIDDEN_FUNCTION', `${f.raw}() 的第一個參數必須是字串字面值（本 draft 片段定義的函數名）`));
      else if (!list.includes(name)) out.push(err('E_CUSTOMFUNC_UNDEFINED', `${f.raw}("${name}") 不是本 draft 片段定義的函數（${list.length ? `目前有 ${list.join('、')}` : '目前沒有'}）：請用 form_set_script 加 lookup 片段（trigger customfunc、name「${name.replace(/^sm_/, '')}」）`));
      continue;
    }
    if (cls === 'panel') {
      // OPENPANEL(url, title)：StrucForm 1.10.9 起開在右側子面板（更早開浮動面板，不取代表單），非 HIS 退回 window.open；網址規則與 embed 區塊的 url 相同（embed.mjs，
      // 平台 web/js/embed-block.js 的 checkUrl）。flag embedArea 關閉時與其他開網址函數一樣禁用；ctx.embedArea 可覆寫（測試用）
      const on = ctx.embedArea !== undefined ? !!ctx.embedArea : enabled('embedArea');
      if (!on) { out.push(err('E_FORBIDDEN_FUNCTION', `${f.raw}() 需要 feature flag embedArea（3.11.0 起預設開，目前被關閉）；flag 關閉時本工具不產生開網址的函數`)); continue; }
      if (context === 'formula') { out.push(err('E_FORMULA_MACRO_ONLY', `${f.raw}() 是巨集專用函數，不能放在計算式（每次重算都會開面板）`)); continue; }
      const arg = src !== undefined ? argText(src, f, 0) : null;
      const url = arg === null ? null : strLiteral(arg);
      if (url === null) { out.push(err('E_EMBED_URL', `${f.raw}() 的網址必須是字串字面值（不能用欄位或運算式組網址，離線才檢查得了 https 與主機）`)); continue; }
      const r = checkUrl(url);
      for (const e of r.errors) out.push(err(e.code, `${f.raw}()：${e.message}`));
      if (r.ok) out.push({ ...warn('W_EMBED_DATAFLOW', `${f.raw}() 按下時開啟院內頁面 ${r.host}（右側子面板或浮動面板；不帶參數、不送 strucmed.context、不寫回欄位）`), host: r.host, url: r.url });
      // 啟動橋接頁要收到 strucmed.context 才會向站台換啟動網址；OPENPANEL 不送 context，APP 永遠不會啟動
      if (r.ok && launchBridge(r.url)) out.push(warn('W_EMBED_BRIDGE_PANEL', `${f.raw}() 開的是站台的啟動橋接頁（${BRIDGE_PAGE}）：橋接頁要收到 strucmed.context 才啟動 APP，${f.raw}() 不送 context，面板只會停在「這個頁面要從結構化表單開啟」；請改用 embed 區塊`));
      continue;
    }
    if (cls === 'attach') {
      // ATTACHCOUNT／ATTACHTEXT（平台 web/js/attachbox.js）：flag attachBox 關閉時本工具不產生；第一個參數必須是附件容器的 itemid
      if (!attachOn(ctx)) { out.push(err('E_FEATURE_DISABLED', `${f.raw}() 需要 feature flag attachBox（附件容器，目前關閉）`)); continue; }
      if (context === 'formula' && f.name === 'ATTACHTEXT') { out.push(err('E_FORMULA_MACRO_ONLY', `${f.raw}() 只能用在巨集步驟或 LLM 按鈕的 prompt：放在計算式每次重算都會取一次容器全文`)); continue; }
      const arg = src !== undefined ? argText(src, f, 0) : null;
      if (arg === null || !isIntLiteral(arg)) out.push(err('E_ATTACH_SOURCE', `${f.raw}() 的第一個參數必須是附件容器的 itemid（直接寫數字）`));
      else attachSource(arg.trim(), ctx, out, f.raw + '()');
      continue;
    }
    if (cls === 'forbidden') out.push(err('E_FORBIDDEN_FUNCTION', `${f.raw}() 不在本工具允許範圍（任意程式、開網址、存檔、改寫身分或文件 header、連外）；確有需要請匯入後由人工在編輯器加入並審查`));
    else if (context === 'formula' && ['lookup', 'write', 'ai'].includes(cls)) out.push(err('E_FORMULA_MACRO_ONLY', `${f.raw}() 是巨集專用函數，不能放在計算式`));
    else if (cls === 'setting') out.push(warn('W_SETTING_FUNCTION', `${f.raw}() 會改變整張表單的行為（${what}）`));
    else if (cls === 'lookup') out.push(warn('W_PATIENT_DATA_READ', `${f.raw}() 會在 HIS 端讀取病人資料`));
  }
}

// ── 附件容器（flag attachBox）──────────────────────────────────────────────
const attachOn = ctx => (ctx.attachBox !== undefined ? !!ctx.attachBox : enabled('attachBox'));
// 容器可放入的類型：沒有 attachkinds 的舊容器只收影像（平台 attachbox.js kindsOf）
export function attachKindsOf(n) {
  const list = String((n && n.attachkinds) || 'image').split(/[\s,]+/).filter(k => ATTACH_KINDS.includes(k));
  return list.length ? list : ['image'];
}
// 檢查一個容器 id；回 { itemid, kinds } 或 null（不存在、不是容器）
function attachSource(id, ctx, out, fn) {
  if (!ctx.controls) return { itemid: Number(id), kinds: null };
  const n = ctx.controls.get(String(id));
  if (!n) { out.push(err('E_REF_BROKEN', `${fn} 的附件容器 #${id} 不存在`)); return null; }
  if (n.datatype !== 'attachbox') { out.push(err('E_ATTACH_SOURCE', `${fn} 的來源 #${id} 是 ${n.datatype}，必須是附件容器（attachbox）`)); return null; }
  return { itemid: Number(id), kinds: attachKindsOf(n) };
}
// 巨集步驟的容器清單（LLMATTACH 第四個以後、ATTACHTRANSCRIBE 全部）：平台不經計算，只把參數接回去、去掉引號，再以空白／逗號／分號切開
function attachSources(params, ctx, out, fn) {
  const text = params.join(',').replace(/["']/g, '').trim();
  if (!text) {
    // 省略＝頁面上所有容器
    if (!ctx.controls) return [];
    const all = [...ctx.controls.values()].filter(n => n.datatype === 'attachbox').map(n => ({ itemid: Number(n.itemid), kinds: attachKindsOf(n) }));
    if (!all.length) out.push(err('E_ATTACH_SOURCE', `${fn} 沒有指定容器，表單裡也沒有附件容器（attachbox）`));
    return all;
  }
  const found = [];
  for (const id of text.split(/[\s,;]+/).filter(Boolean)) {
    if (!/^\d+$/.test(id)) { out.push(err('E_ATTACH_SOURCE', `${fn} 的容器 id「${id.slice(0, 20)}」必須直接寫 itemid 數字：這個位置不經計算，A12 或運算式都無效`)); continue; }
    const s = attachSource(id, ctx, out, fn);
    if (s) found.push(s);
  }
  return found;
}
const kindsText = list => [...new Set(list.flatMap(s => s.kinds || []))].map(k => ATTACH_KIND_LABELS[k]).join('、');

// ── 計算式 ────────────────────────────────────────────────────────────────
export function lintFormula(text, ctx = {}, { context = 'formula', what = '計算式' } = {}) {
  const out = [];
  const src = String(text || '');
  if (!src.trim()) return { findings: out, refs: [], functions: [] };
  if (context === 'formula') {
    for (const bad of FORMULA_REPLACED) {
      if (src.includes(bad)) out.push(err('E_FORMULA_REPLACED', `計算式含「${bad}」（連字串內也算）：runtime 會把整條計算式換成錯誤訊息`));
    }
  }
  const r = check(src);
  if (!r.ok) { out.push(err(r.code, `${what}語法錯誤：${r.message}`)); return { findings: out, refs: [], functions: [] }; }
  const refs = refFindings(r, ctx, out, what);
  functionFindings(r, context, out, what, ctx, src);
  if (context === 'macro') {
    const nested = r.functions.filter(f => f.name === 'LLMQUERY');
    if (nested.length) out.push(warn('W_LLM_NOT_AWAITED', `${what}在一般運算式中呼叫 LLMQUERY：不受 IF 控制、每次都會執行，而且不會等待回覆就繼續下一步`));
  }
  return { findings: out, refs, functions: r.functions.map(f => f.name), info: r, src };
}

// 從 parse 資訊取出某函數第 n 個參數的原始文字
function argText(src, f, n) {
  const span = f.args && f.args[n];
  return span ? src.slice(span[0], span[1]).trim() : null;
}

function checkTarget(idText, ctx, out, fn, { want } = {}) {
  if (idText === null) return null;
  // runtime 先以 Calx 求值目標 id（TempHtml.js pipelineFunction）：A10 求出的是欄位 #10 的內容，不是 itemid 10
  const cell = /^\s*[Aa](\d+)\s*$/.exec(idText);
  if (cell) {
    out.push(err('E_MACRO_TARGET_REF', `${fn} 的目標寫成「${idText.trim()}」：runtime 會先求值，得到欄位 #${cell[1]} 的內容而不是 itemid，回覆寫不到 #${cell[1]}；請直接寫數字 ${cell[1]}（form_build 的 {C3} 在目標位置會自動換成數字）`));
    return null;
  }
  if (!isIntLiteral(idText)) { out.push(warn('W_MACRO_TARGET_DYNAMIC', `${fn} 的目標 id 是運算式「${idText.slice(0, 30)}」，無法離線檢查`)); return null; }
  const id = idText.trim();
  if (id === '0') return id;
  if (!ctx.controls) return id;
  const n = ctx.controls.get(id);
  if (!n) out.push(err('E_REF_BROKEN', `${fn} 的目標 #${id} 不存在`));
  else if (want && !want.includes(n.datatype)) out.push(err('E_MACRO_TARGET_TYPE', `${fn} 的目標 #${id} 是 ${n.datatype}，必須是 ${want.join(' / ')}`));
  // 動態表格每一列共用同一個 itemid：SetValueByID 會一次寫入所有列（v0 harness 實測）
  if (n && ctx.tableIds && ctx.tableIds.has(id)) out.push(err('E_MACRO_TARGET_TABLE', `${fn} 的目標 #${id} 在動態表格內：每一列共用同一個 itemid，會一次寫入所有列`));
  return id;
}

function checkModel(modelText, ctx, out, fn) {
  const omitted = modelText === null;
  let lit = omitted ? '' : strLiteral(modelText);
  const cell = omitted ? null : /^\s*[Aa](\d+)\s*$/.exec(modelText);
  if (lit === null && cell) {
    // 模型從欄位讀取：只能檢查該欄位的預設值
    const n = ctx.controls && ctx.controls.get(cell[1]);
    if (!n) { if (ctx.controls) out.push(err('E_REF_BROKEN', `${fn} 的模型來源 A${cell[1]} 不存在`)); return null; }
    if (typeof n.datavalue !== 'string' || !n.datavalue.trim()) {
      out.push(warn('W_LLM_MODEL_DYNAMIC', `${fn} 的模型取自 A${cell[1]}（沒有預設值 → 預設模型）；使用者輸入的值無法離線檢查`));
      return null;
    }
    lit = n.datavalue.trim();
  }
  if (lit === null) {
    if (/^\s*[A-Za-z_][A-Za-z0-9_]*\s*$/.test(modelText)) {
      out.push(err('E_LLM_MODEL_UNQUOTED', `${fn} 的模型「${modelText.trim()}」沒有加引號：會被當成未定義變數，靜默改用預設模型`));
    } else out.push(warn('W_LLM_MODEL_DYNAMIC', `${fn} 的模型是運算式，無法離線檢查`));
    return null;
  }
  const m = lit.toLowerCase();
  if (m === '') out.push(defaultModelWarn(fn));
  if (fn === 'LLMATTACH') return checkAttachModel(lit, ctx, out, omitted);
  const table = fn === 'LLMvision' ? VISION_MODELS : LLM_MODELS;
  // 停用模型不是未知模型：只回一則附替代寫法的結果
  const sunset = sunsetFinding(fn, lit, m, ctx);
  if (sunset) out.push(sunset);
  else if (!(m in table)) {
    const removed = LLM_REMOVED.includes(m) ? '（已於 20260905 移除）' : '';
    out.push(err('E_LLM_MODEL_UNKNOWN', `${fn} 的模型「${lit}」不在清單${removed}：runtime 會靜默改用預設模型 ${LLM_DEFAULT_MODEL}。可用：${Object.keys(table).filter(Boolean).join('、')}`));
  }
  else if (GATEWAY_ONLY_MODELS.includes(m)) out.push(gatewayOnlyWarn(fn, lit));
  const allowed = ctx.policy && Array.isArray(ctx.policy.llm_models) ? ctx.policy.llm_models : null;
  // 允許清單與閘道白名單以實際使用的代號檢查（停用模型＝替代代號）
  const canon = sunset ? sunset.replacement : (fn === 'LLMQUERY' && LLM_ALIASES[m]) || m;
  if (allowed && !omitted && !allowed.includes(canon) && !allowed.includes(m) && !(m === '' && allowed.includes(LLM_DEFAULT_MODEL))) out.push(err('E_LLM_MODEL_POLICY', `模型「${lit || '（預設）'}」不在本院允許清單（.strucmed/policy.json）：${allowed.join('、') || '（空）'}`));
  // LlmGateway 白名單快取（llmgateway_models）：別名對應到閘道模型後檢查存在、狀態、視覺能力
  const gw = ctx.policy && Array.isArray(ctx.policy.gateway_models) ? checkAlias(canon, fn === 'LLMvision' ? 'LLMvision' : 'LLMQUERY', ctx.policy.gateway_models) : null;
  if (gw && gw.gateway_model) {
    const shown = lit || '（預設）';
    if (!gw.found) out.push(err('E_LLM_MODEL_NOT_ON_GATEWAY', `${fn} 的模型「${shown}」對應的閘道模型 ${gw.gateway_model} 不在 LlmGateway 白名單（金鑰可用的模型）`));
    else if (/^deprecated$/i.test(gw.status)) out.push(err('E_LLM_MODEL_DEPRECATED', `${fn} 的模型「${shown}」（${gw.gateway_model}）在 LlmGateway 標示為 deprecated，請換模型`));
    else if (/^maintenance$/i.test(gw.status)) out.push(warn('W_LLM_MODEL_MAINTENANCE', `${fn} 的模型「${shown}」（${gw.gateway_model}）目前 maintenance，上線前請確認`));
    else if (fn === 'LLMvision' && !gw.vision) out.push(err('E_LLM_MODEL_NO_VISION', `LLMvision 的模型「${shown}」（${gw.gateway_model}）在 LlmGateway 沒有視覺能力，會被拒絕`));
  }
  return m;   // AI 資料流照表單寫的代號列出
}

// 沒有指定模型（省略、空字串、LLM 控制項）：說明平台的預設模型與前提
function defaultModelWarn(fn) {
  const how = fn === 'LLM 控制項' ? 'LLM 控制項不能指定模型，要換模型請改用巨集按鈕（action）＋LLMQUERY' : '建議明寫模型代號；長篇病歷與長文件用 nemotron35（262,144 token）';
  return warn('W_LLM_MODEL_DEFAULT', `${fn} 沒有指定模型：平台預設是 ${LLM_DEFAULT_MODEL}（Gemma-4-31b，不思考，上下文 65,536 token，一次請求上限 8 MiB；TempHtml.js ${LLM_DEFAULT_RUNTIME_VER} 起，更舊的站台會送到已停用的模型），只經院內 LlmGateway，站台沒有啟用 Gateway 時不送出；院外站台用使用者在設定畫面選的模型。${how}`);
}

// 停用模型（calx-catalog.mjs LLM_SUNSET）：level=error，validate 依「是否本次新增／修改」決定：
// 新增或改到的巨集 → E_LLM_MODEL_SUNSET（停用日起 E_LLM_MODEL_DEPRECATED）；原表單既有、沒動到的 → W_LLM_MODEL_SUNSET。
function sunsetFinding(fn, lit, name, ctx) {
  const hit = sunsetModel(name, fn);
  if (!hit) return null;
  const to = hit.replacement;
  const passed = sunsetPassed(ctx.policy && ctx.policy.now);
  const think = to.startsWith('t');
  return { ...err(passed ? 'E_LLM_MODEL_DEPRECATED' : 'E_LLM_MODEL_SUNSET',
    `${fn} 的模型「${lit}」${passed ? '已於' : '將於'} ${LLM_SUNSET.date} 停止服務（${LLM_SUNSET.family}），平台 ${LLM_DEFAULT_RUNTIME_VER} 起執行時自動改用 ${to}；新寫或改到的巨集不得使用，請改用 "${to}"（上下文 65,536 token；長篇病歷與長文件改用 "${think && fn !== 'LLMvision' ? 'tnemotron35' : 'nemotron35'}"；都只經院內 LlmGateway）`), sunset: true, replacement: to };
}

// LLMQUERY 第 4 個參數 temp（選填，0～1 的 temperature；平台 TempHtml.js 20261209）：
// runtime 的 llmTemperatureArg 對超出範圍的值取 0 或 1，空字串、不是數字時改用模型代號的預設值；第 5 個以後的參數不看。
// 更舊的 runtime 只在參數剛好 3 個時取 model：4 個參數會把 model 當成空的、默默改用預設模型，所以有寫就提醒平台版本。
function llmTempFindings(params, out, no) {
  if (params.length > 4) out.push(err('E_MACRO_SYNTAX', `${no} LLMQUERY 最多 4 個參數（回覆寫入的 id、提示詞、模型、temp）：多出來的參數 runtime 不看，請確認是不是提示詞的引號或逗號寫錯`));
  if (params.length < 4) return;
  const raw = params[3].trim();
  const lit = strLiteral(raw);
  const text = lit !== null ? lit.trim() : raw;
  if (text === '') out.push(warn('W_LLM_TEMP_RANGE', `${no} LLMQUERY 的第 4 個參數 temp 是空的：runtime 改用模型代號的預設值，不需要時請把這個參數拿掉`));
  else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) {
    const n = Number(text);
    if (n < 0 || n > 1) out.push(warn('W_LLM_TEMP_RANGE', `${no} LLMQUERY 的第 4 個參數 temp「${text}」超出 0～1：runtime 會取 ${n < 0 ? 0 : 1}`));
  } else if (lit !== null) out.push(warn('W_LLM_TEMP_RANGE', `${no} LLMQUERY 的第 4 個參數 temp「${lit}」不是數字：runtime 改用模型代號的預設值，請寫 0～1 的數字（例：0.1）`));
  out.push(warn('W_LLM_TEMP_PLATFORM', 'LLMQUERY 的第 4 個參數 temp 需要平台 TempHtml.js 20261209 以上（舊站 /go/ 要以平台 deploy/go-llmtemp 同步）：更舊的 runtime 遇到 4 個參數會把模型當成空的、默默改用預設模型；院外站台不看這個參數。計畫的 AI 資料流要寫明這個前提'));
}

// 只經 LlmGateway 的模型代號（nemotron35 系列，平台 20261124；gemma4_31b 系列，平台 20261127）：站台沒啟用 Gateway 時 LLMQUERY 顯示提示、不送出；
// LLMvision／LLMATTACH 自平台 20261225 起相同（之前改用 gemma3:12b）。LLMATTACH 另以模型的請求上限（兩個模型同一個上游，8 MiB）在送出前擋下
function gatewayOnlyWarn(fn, lit) {
  const fallback = '顯示「這個模型只能經院內 LLM Gateway 使用」、不送出';
  const gm = gatewayModelFor(lit, fn === 'LLMvision' || fn === 'LLMATTACH' ? fn : 'LLMQUERY') || 'Nemotron-3.5-Super-VL';
  const max = GATEWAY_MODEL_MAX_BYTES[gm];
  const size = fn === 'LLMvision' && max ? `；一次請求上限 ${max / 1048576} MiB，LLMvision 不縮圖，原始檔約 6 MB 以上的影像會被拒絕` : fn === 'LLMATTACH' && max ? `；這個模型一次請求上限 ${max / 1048576} MiB（影像與 PDF 頁面影像都算），超過時平台在送出前擋下，請控制容器的 attachmax／attachpages` : '';
  return warn('W_LLM_MODEL_GATEWAY_ONLY', `${fn} 的模型「${lit}」只經院內 LlmGateway（${gm}）：站台沒有啟用 Gateway 時${fallback}；院外站台用使用者在設定畫面選的模型${size}`);
}

// LLMATTACH 的模型：代號表與 LLMvision 相同；不在表內的名稱經 LlmGateway 時原樣當模型 id 送出（平台 attachbox.js buildRequest），所以不是錯誤
function checkAttachModel(lit, ctx, out, omitted = false) {
  const sunset = sunsetFinding('LLMATTACH', lit, lit.toLowerCase(), ctx);
  if (sunset) out.push(sunset);
  const m = sunset ? sunset.replacement : lit.toLowerCase();
  const known = m in ATTACH_MODELS;
  if (known && !sunset && GATEWAY_ONLY_MODELS.includes(m)) out.push(gatewayOnlyWarn('LLMATTACH', lit));
  if (!known) out.push(warn('W_LLM_MODEL_PASSTHROUGH', `LLMATTACH 的模型「${lit}」不是內建代號（${Object.keys(ATTACH_MODELS).filter(Boolean).join('、')}）：經 LlmGateway 時原樣當模型 id 送出（必須與 llmgateway_models 的 id 完全相同），站台沒有啟用 Gateway 時不送出；院外站台用使用者在設定畫面選的模型`));
  const allowed = ctx.policy && Array.isArray(ctx.policy.llm_models) ? ctx.policy.llm_models : null;
  if (allowed && !omitted && !allowed.includes(known ? m : lit) && !(m === '' && allowed.includes(LLM_DEFAULT_MODEL))) out.push(err('E_LLM_MODEL_POLICY', `模型「${lit || '（預設）'}」不在本院允許清單（.strucmed/policy.json）：${allowed.join('、') || '（空）'}`));
  const models = ctx.policy && Array.isArray(ctx.policy.gateway_models) ? ctx.policy.gateway_models : null;
  if (models) {
    const shown = lit || '（預設）';
    const gw = known ? checkAlias(m, 'LLMATTACH', models) : (() => {
      const hit = models.find(x => String(x.id || '') === lit);
      return hit ? { gateway_model: lit, found: true, status: String(hit.status || ''), vision: !!hit.vision } : { gateway_model: lit, found: false };
    })();
    if (gw && gw.gateway_model) {
      if (!gw.found) out.push(err('E_LLM_MODEL_NOT_ON_GATEWAY', `LLMATTACH 的模型「${shown}」對應的閘道模型 ${gw.gateway_model} 不在 LlmGateway 白名單（金鑰可用的模型；名稱大小寫要完全相同）`));
      else if (/^deprecated$/i.test(gw.status)) out.push(err('E_LLM_MODEL_DEPRECATED', `LLMATTACH 的模型「${shown}」（${gw.gateway_model}）在 LlmGateway 標示為 deprecated，請換模型`));
      else if (/^maintenance$/i.test(gw.status)) out.push(warn('W_LLM_MODEL_MAINTENANCE', `LLMATTACH 的模型「${shown}」（${gw.gateway_model}）目前 maintenance，上線前請確認`));
      else if (!gw.vision) out.push({ ...warn('W_LLM_MODEL_NO_VISION', `LLMATTACH 的模型「${shown}」（${gw.gateway_model}）在 LlmGateway 沒有視覺能力`), novision: true });
    }
  }
  return known && !sunset ? m : lit;
}

// HISQUERY("id,查詢;id2,查詢2")：runtime 以 ; 再以 , 切開，逗號數不對的組合會被靜默略過（TempHtml.js:878-893）
function lintHisQueryPairs(argSrc, ctx, out) {
  const lit = strLiteral(argSrc);
  if (lit === null) { out.push(warn('W_HISQUERY_DYNAMIC', 'HISQUERY 的參數是運算式，無法離線檢查')); return []; }
  const targets = [];
  const examByItem = new Map(); // EXAMDATA 以 InItem 指定代碼的查詢，依其餘搜尋條件分組
  for (const pair of lit.replace(/[\r\n]+/g, '').split(';')) {
    if (!pair.trim()) continue;
    const parts = pair.split(',');
    if (parts.length !== 2) { out.push(err('E_HISQUERY_PAIR', `HISQUERY 的「${pair.trim().slice(0, 40)}」不是「id,查詢」兩段（查詢內不能有逗號），runtime 會靜默略過`)); continue; }
    const key = parts[0].trim();
    if (key !== '0') {
      targets.push(key);
      if (!/^\d+$/.test(key)) out.push(err('E_HISQUERY_PAIR', `HISQUERY 的目標「${key}」不是 itemid`));
      else if (ctx.controls && !ctx.controls.get(key)) out.push(err('E_REF_BROKEN', `HISQUERY 的目標 #${key} 不存在`));
    }
    const q = parts[1].trim();
    for (const f of lintHisQuery(q).findings) out.push(f);
    const ex = /^EXAMDATA((?:\.[A-Za-z]+\([^)]*\))*?)\.InItem\(([^)]*)\)((?:\.[A-Za-z]+\([^)]*\))*?)\.[A-Za-z]+\([^)]*\)\s*$/i.exec(q);
    if (ex) {
      const group = (ex[1] + '|' + ex[3]).toLowerCase();
      if (!examByItem.has(group)) examByItem.set(group, []);
      examByItem.get(group).push(ex[2].trim());
    }
  }
  // 同一個 HISQUERY 裡多行 EXAMDATA…InItem(代碼)：每行各呼叫一次檢查報告 package；
  // GetValueByItem 在搜尋條件相同時只呼叫一次（GB:JJ/ji-suan-shi-his-can-zhao/examdata-jian-cha-bao-gao，2026-11-28）
  for (const items of examByItem.values()) {
    if (items.length < 2) continue;
    out.push(warn('W_HISQUERY_PREFER_BYITEM', `HISQUERY 有 ${items.length} 行 EXAMDATA 以 InItem 指定代碼（${items.join('、')}），每行各呼叫一次檢查報告 package；` +
      '只需要各代碼最新一筆時，改成相同的搜尋條件加 GetValueByItem(代碼)（例：EXAMDATA.InDays(1080).GetValueByItem(N73-016)），只呼叫一次 package'));
  }
  return targets;
}

// ── 巨集（action.actionScript）──────────────────────────────────────────
export function lintMacro(script, ctx = {}) {
  const out = [];
  const steps = [];
  let s = String(script || '');
  if (!s.trim()) return { findings: [err('E_MACRO_EMPTY', '巨集沒有任何步驟')], steps, refs: [], targets: [], ai: [] };
  if (s.startsWith('PIPLINE(') && s.endsWith(')')) { s = s.slice(8, -1); out.push(warn('W_MACRO_PIPLINE', '舊式 PIPLINE(...) 寫法，runtime 會自動拆開')); }
  const plat = platformSplit(s);
  const cx = calxSplit(s);
  if (plat.unterminated) out.push(err('E_MACRO_SYNTAX', '巨集有未結束的字串引號'));
  if (plat.depth !== 0) out.push(err('E_MACRO_PARENS', '巨集的括號不對稱'));
  if (!sameSplit(plat, cx)) {
    out.push(err('E_MACRO_SPLIT', `字串內的 \\" 在 runtime 切分時不算跳脫（runtime 切成 ${plat.steps.filter(Boolean).length} 步，Calx 解析應為 ${cx.steps.filter(Boolean).length} 步）；含雙引號的文字請改用單引號包住，或用 CHAR(34)`));
    return { findings: out, steps, refs: [], targets: [], ai: [] };
  }
  // 舊版 runtime（20261124b 以前）只算括號：步驟或參數切法不同時提醒一次（HIS 端部署後可在 policy 關閉）
  let legacyWarned = !!(ctx.policy && ctx.policy.runtime_quote_aware_split);
  // fixed：只比對前幾個參數，之後的是容器清單（LLMATTACH 第四個以後、ATTACHTRANSCRIBE 全部），runtime 會接回去再切，舊版切開也沒有影響
  const legacyCheck = (text, split, where, fixed = Infinity) => {
    const norm = st => fixed === Infinity ? st : [...st.slice(0, fixed), st.slice(fixed).join(',').replace(/["'\s]/g, '')];
    if (legacyWarned || JSON.stringify(norm(split.steps)) === JSON.stringify(norm(legacySplit(text).steps))) return;
    legacyWarned = true;
    out.push(warn('W_MACRO_SPLIT_NEEDS_DEPLOY', `${where}${/[A-Za-z0-9]$/.test(where) ? " " : ""}的字串含半形逗號或括號：平台 TempHtml.js 20261124b（kunjulin/strucmed#264）起 runtime 看引號、切分正確；舊版 runtime 會把字串切開（按鈕沒有反應）。HIS 端部署新版前，可改用全形標點或 CHAR(44)／CHAR(40)／CHAR(41)`));
  };
  // 參數切分：與步驟切分同一套（runtime 對步驟內的參數也呼叫 extractPiplineSteps）
  const splitParams = (inner, where, fixed) => {
    const p = platformSplit(inner), c = calxSplit(inner);
    if (!sameSplit(p, c)) { out.push(err('E_MACRO_SPLIT', `${where}${/[A-Za-z0-9]$/.test(where) ? " " : ""}的字串內的 \\" 在 runtime 切分時不算跳脫（runtime 切成 ${p.steps.length} 個參數，Calx 解析應為 ${c.steps.length} 個）；含雙引號的文字請改用單引號包住，或用 CHAR(34)`)); return null; }
    legacyCheck(inner, p, where, fixed);
    return p.steps;
  };
  const refs = [], targets = [], ai = [];
  plat.steps.forEach((raw, i) => {
    let step = raw.trim();
    const no = `第 ${i + 1} 步`;
    if (!step) return;
    if ((step.startsWith('"') && step.endsWith('"')) || (step.startsWith("'") && step.endsWith("'"))) {
      step = step.slice(1, -1);
      out.push(warn('W_MACRO_QUOTED_STEP', `${no}整段被引號包住，runtime 會先去掉引號再執行（相容舊寫法）`));
    } else if (/^["']/.test(step)) {
      // 舊式整段以引號包住的步驟裡又有同一種引號的字串：字串內的逗號落在引號外，runtime 會在這裡切開
      out.push(err('E_MACRO_SPLIT', `${no}「${step.slice(0, 30)}」以引號開頭但沒有以同一種引號結束：整段以引號包住的舊式步驟裡，同一種引號的字串內的逗號會被 runtime 切開；請去掉步驟外層的引號`));
      return;
    }
    const sub = (f, o) => f.forEach(x => out.push({ ...x, message: `${o}：${x.message}` }));
    const head = /^([A-Za-z]+)\s*\(/.exec(step);
    const kind = Object.keys(STEP).find(k => step.indexOf(k) === 0);
    if (kind === 'LLMQUERY' || kind === 'LLMvision' || kind === 'VOICETOTEXT') {
      const open = step.indexOf('('), close = step.lastIndexOf(')');
      if (open < 0 || close < open) { out.push(err('E_MACRO_SYNTAX', `${no} ${kind} 缺少括號`)); return; }
      if (step.slice(close + 1).trim()) out.push(err('E_MACRO_TRAILING', `${no} ${kind}(...) 之後的「${step.slice(close + 1).trim().slice(0, 20)}」會被忽略`));
      const params = splitParams(step.substring(open + 1, close), `${no} ${kind}`);
      if (!params) return;
      const need = kind === 'VOICETOTEXT' ? 1 : 2;
      if (params.length < need) { out.push(err('E_MACRO_SYNTAX', `${no} ${kind} 至少需要 ${need} 個參數`)); return; }
      params.forEach((p, j) => {
        const r = lintFormula(p, ctx, { context: 'macro', what: `${no} ${kind} 第 ${j + 1} 個參數` });
        sub(r.findings, no);
        refs.push(...r.refs);
      });
      const want = kind === 'LLMQUERY' ? ['textarea', 'textbox', 'label'] : ['textarea'];
      const target = checkTarget(params[0], ctx, out, kind, { want });
      if (target && target !== '0') targets.push(target);
      if (kind === 'VOICETOTEXT') {
        const p = params[1] !== undefined ? strLiteral(params[1]) : 'ASUS';
        if (p === null || !ASR_PROVIDERS.includes(p)) out.push(err('E_ASR_PROVIDER', `${no} VOICETOTEXT 的語音服務${p !== null && ASR_REMOVED[String(p).toUpperCase()] ? `「${p}」${ASR_REMOVED[String(p).toUpperCase()]}，請改用` : '必須是'} ${ASR_PROVIDERS.map(x => `'${x}'`).join(' 或 ')}`));
        ai.push({ step: i + 1, kind, target, provider: p, inputs: [] });
      } else {
        const model = checkModel(params[2] !== undefined ? params[2] : null, ctx, out, kind);
        if (kind === 'LLMQUERY') llmTempFindings(params, out, no);
        const pr = lintFormula(params[1], {}, { context: 'macro' });
        ai.push({ step: i + 1, kind, target, model: model === null ? '（無法判斷）' : model, inputs: [...new Set(pr.refs)], sources: promptSources(pr.functions) });
        identifierWarning(pr.functions, out, `${no} ${kind}`);
        promptDesignWarnings(params[1], pr, out, `${no} ${kind}`);
        hisInputWarning(pr.refs, ctx, out, `${no} ${kind}`);
      }
      steps.push({ step: i + 1, kind });
      return;
    }
    if (kind === 'LLMATTACH' || kind === 'ATTACHTRANSCRIBE') {
      if (!attachOn(ctx)) { out.push(err('E_FEATURE_DISABLED', `${no} ${kind} 需要 feature flag attachBox（附件容器，目前關閉）`)); steps.push({ step: i + 1, kind }); return; }
      const open = step.indexOf('('), close = step.lastIndexOf(')');
      if (open < 0 || close < open) { out.push(err('E_MACRO_SYNTAX', `${no} ${kind} 缺少括號`)); return; }
      if (step.slice(close + 1).trim()) out.push(err('E_MACRO_TRAILING', `${no} ${kind}(...) 之後的「${step.slice(close + 1).trim().slice(0, 20)}」會被忽略`));
      const params = splitParams(step.substring(open + 1, close), `${no} ${kind}`, kind === 'LLMATTACH' ? 3 : 0);
      if (!params) return;
      if (kind === 'ATTACHTRANSCRIBE') {
        const boxes = attachSources(params, ctx, out, `${no} ${kind}`);
        if (boxes.length && boxes.every(b => b.kinds && !b.kinds.includes('audio'))) out.push(warn('W_ATTACH_NO_AUDIO', `${no} ATTACHTRANSCRIBE 指到的容器都不收音檔（請在容器的 attach_kinds 加 audio）：這一步不會做任何事`));
        ai.push({ step: i + 1, kind, target: null, provider: '語音服務（院內 ASUS；院外為使用者選的語音服務商）', inputs: [], attachments: boxes, sources: boxes.length ? [`附件容器 ${boxes.map(b => '#' + b.itemid).join('、')} 的音檔`] : [] });
        steps.push({ step: i + 1, kind });
        return;
      }
      if (params.length < 2) { out.push(err('E_MACRO_SYNTAX', `${no} LLMATTACH 至少需要 2 個參數（回覆寫入的 id、提示詞）`)); return; }
      params.slice(0, 3).forEach((p, j) => {
        const r = lintFormula(p, ctx, { context: 'macro', what: `${no} LLMATTACH 第 ${j + 1} 個參數` });
        sub(r.findings, no);
        refs.push(...r.refs);
      });
      const target = checkTarget(params[0], ctx, out, kind, { want: ['textarea', 'textbox', 'label'] });
      if (target && target !== '0') targets.push(target);
      const boxes = attachSources(params.slice(3), ctx, out, `${no} LLMATTACH`);
      const before = out.length;
      const model = checkModel(params[2] !== undefined ? params[2] : null, ctx, out, kind);
      // 沒有視覺能力的模型：容器會收影像（或 PDF 可一併送頁面影像）才是問題；只收試算表、文字、音檔時文字模型也能用
      const sendsImages = boxes.some(b => !b.kinds || b.kinds.includes('image') || b.kinds.includes('pdf'));
      for (let k = before; k < out.length; k++) {
        if (!out[k].novision) continue;
        const { novision, ...f } = out[k];
        out[k] = sendsImages ? { ...f, code: 'E_LLM_MODEL_NO_VISION', level: 'error', message: `${f.message}，容器會送出影像，請換能讀影像的模型` } : { ...f, message: `${f.message}（容器只收文字類附件，可以使用）` };
      }
      const pr = lintFormula(params[1], {}, { context: 'macro' });
      const audio = boxes.some(b => b.kinds && b.kinds.includes('audio'));
      ai.push({ step: i + 1, kind, target, model: model === null ? '（無法判斷）' : model, inputs: [...new Set(pr.refs)], attachments: boxes,
        sources: [...promptSources(pr.functions), ...(boxes.length ? [`附件容器 ${boxes.map(b => '#' + b.itemid).join('、')} 的內容${kindsText(boxes) ? `（${kindsText(boxes)}）` : ''}：影像以影像送出，文件與逐字稿以文字附在提示詞後面`] : []),
          ...(audio ? ['還沒轉寫的音檔會先送語音服務轉成逐字稿'] : [])] });
      identifierWarning(pr.functions, out, `${no} ${kind}`);
      hisInputWarning(pr.refs, ctx, out, `${no} ${kind}`);
      steps.push({ step: i + 1, kind });
      return;
    }
    if (kind === 'TEXTPREVIEW') {
      // 平台 TempHtml.js 20261212：TEXTPREVIEW(id[, "auto"])。開表單時 runtime 以正規式掃描範本（TextPreviewScan）找出目標與 "auto"，
      // 所以 id 必須直接寫數字、"auto" 必須是字串字面值；編輯器「重新編號」也只認數字（TextPreviewRemapScript）
      const open = step.indexOf('('), close = step.lastIndexOf(')');
      if (open < 0 || close < open) { out.push(err('E_MACRO_SYNTAX', `${no} TEXTPREVIEW 缺少括號`)); return; }
      if (step.slice(close + 1).trim()) out.push(err('E_MACRO_TRAILING', `${no} TEXTPREVIEW(...) 之後的「${step.slice(close + 1).trim().slice(0, 20)}」會被忽略`));
      const params = splitParams(step.substring(open + 1, close), `${no} TEXTPREVIEW`);
      if (!params) return;
      if (!params.length || !params[0].trim() || params.length > 2) { out.push(err('E_MACRO_SYNTAX', `${no} TEXTPREVIEW 必須寫成 TEXTPREVIEW(id) 或 TEXTPREVIEW(id, "auto")`)); return; }
      const lit = strLiteral(params[0]);
      const idText = lit !== null && /^\s*\d+\s*$/.test(lit) ? lit : params[0];
      if (/^\s*[Aa]\d+\s*$/.test(idText)) checkTarget(idText, ctx, out, 'TEXTPREVIEW');      // E_MACRO_TARGET_REF
      else if (!isIntLiteral(idText)) out.push(err('E_TEXTPREVIEW_TARGET', `${no} TEXTPREVIEW 的目標「${idText.trim().slice(0, 30)}」必須直接寫段落輸入框的 itemid 數字：開表單時 runtime 以掃描範本找出預覽欄位，運算式找不到，預覽欄位會被當成一般欄位收進報告文字`));
      else {
        const target = checkTarget(idText, ctx, out, 'TEXTPREVIEW', { want: ['textarea'] });
        if (target && target !== '0') targets.push(target);
        else if (target === '0') out.push(err('E_TEXTPREVIEW_TARGET', `${no} TEXTPREVIEW 的目標不能是 0：必須是段落輸入框（textarea）的 itemid`));
      }
      if (params.length === 2) {
        const mode = strLiteral(params[1]);
        if (mode === null) out.push(warn('W_TEXTPREVIEW_MODE', `${no} TEXTPREVIEW 的第二個參數不是字串字面值：只有直接寫 "auto" 才會在開表單時就自動更新`));
        else if (mode.toLowerCase() !== 'auto') out.push(err('E_TEXTPREVIEW_MODE', `${no} TEXTPREVIEW 的第二個參數只能是 "auto"（欄位變動時自動更新）或省略，「${mode.slice(0, 20)}」無效`));
      }
      if (!(ctx.policy && ctx.policy.runtime_area_layout)) out.push(warn('W_TEXTPREVIEW_NEEDS_DEPLOY', `${no} TEXTPREVIEW 需要平台 TempHtml.js 20261212 以上：舊版 runtime 把它當一般運算式，按鈕顯示 #NAME?、預覽欄位維持空白（不影響其他欄位與存檔）；HIS 端部署後可在 .strucmed/policy.json 設 "runtime_area_layout": true 關閉此警告`));
      steps.push({ step: i + 1, kind });
      return;
    }
    if (kind === 'AIRESULT') {
      // 平台 TempHtml.js 20261216c（kunjulin/strucmed#344）：AIRESULT(id)。runtime 以 Calx 求值 id，結果以 SetValueByID 寫入；
      // 後續步驟以 A<id> 讀取。id 空字串＝不寫欄位（步驟的回傳值不會進下一步的運算式）。只查網址上的病人（不能帶病歷號），非病人表單不查詢
      const open = step.indexOf('('), close = step.lastIndexOf(')');
      if (open < 0 || close < open) { out.push(err('E_MACRO_SYNTAX', `${no} AIRESULT 缺少括號`)); return; }
      if (step.slice(close + 1).trim()) out.push(err('E_MACRO_TRAILING', `${no} AIRESULT(...) 之後的「${step.slice(close + 1).trim().slice(0, 20)}」會被忽略`));
      const params = splitParams(step.substring(open + 1, close), `${no} AIRESULT`);
      if (!params) return;
      if (params.length !== 1 || !params[0].trim()) { out.push(err('E_MACRO_SYNTAX', `${no} AIRESULT 必須寫成 AIRESULT(id) 或 AIRESULT("")（只查網址上的病人，不能指定病歷號）`)); return; }
      let target = null;
      if (strLiteral(params[0]) === '') out.push(warn('W_AIRESULT_NO_TARGET', `${no} AIRESULT("") 只查詢、不寫欄位：runtime 不會把結果交給下一步的運算式，後續步驟讀不到；請寫目標欄位 id，下一步以 A<id> 讀取`));
      else {
        target = checkTarget(params[0], ctx, out, 'AIRESULT', { want: ['textarea', 'textbox', 'label'] });
        if (target && target !== '0') targets.push(target);
      }
      ai.push({ step: i + 1, kind, target, provider: '醫科 LatestAIResult（經 strucmed 伺服器轉送；送出網址上的病歷號、使用者與科部）', inputs: [], sources: ['病人最近一次 AI 推論結果（AI 產生的參考資訊）'] });
      if (!(ctx.policy && ctx.policy.runtime_ai_result)) out.push(warn('W_AIRESULT_NEEDS_DEPLOY', `${no} AIRESULT 需要平台 TempHtml.js ${AIRESULT_RUNTIME_VER} 以上，而且站台設定了 V2:AiResult:Url：舊版 runtime 把它當一般運算式（按鈕顯示 #NAME?、之後的步驟不執行）；舊站 /go/ 不支援。HIS 端部署並設定後可在 .strucmed/policy.json 設 "runtime_ai_result": true 關閉此警告`));
      steps.push({ step: i + 1, kind });
      return;
    }
    if (kind === 'MACRO') {
      const norm = step.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
      if (norm !== step.trim() && /["'][^"']*(\n|\s{2,})[^"']*["']/.test(step)) out.push(warn('W_MACRO_WHITESPACE', `${no} MACRO 執行前會把換行與連續空白壓成一個空白（字串內也是）`));
      const m = norm.match(/MACRO\(([^,]+),\s*(.+)\)/);
      if (!m) { out.push(err('E_MACRO_SYNTAX', `${no} MACRO 必須寫成 MACRO(id, 運算式)`)); return; }
      const tail = norm.slice(m.index + m[0].length).trim();
      if (tail) out.push(err('E_MACRO_TRAILING', `${no} MACRO(...) 之後的「${tail.slice(0, 20)}」會被忽略`));
      const r1 = lintFormula(m[1], ctx, { context: 'macro', what: `${no} MACRO 目標` });
      if (r1.findings.some(f => f.level === 'error')) out.push(err('E_MACRO_SYNTAX', `${no} MACRO 的第一個參數（目標 id）不能含逗號或運算錯誤：「${m[1].slice(0, 30)}」`));
      const target = checkTarget(m[1], ctx, out, 'MACRO');
      if (target && target !== '0') targets.push(target);
      const r2 = lintFormula(m[2], ctx, { context: 'macro', what: `${no} MACRO 運算式` });
      sub(r2.findings, no);
      refs.push(...r2.refs);
      steps.push({ step: i + 1, kind });
      return;
    }
    if (head && Object.keys(STEP).some(k => k.toLowerCase() === head[1].toLowerCase())) {
      const right = Object.keys(STEP).find(k => k.toLowerCase() === head[1].toLowerCase());
      if (right === 'LLMQUERY') out.push(warn('W_LLM_NOT_AWAITED', `${no} 寫成「${head[1]}」：大小寫與「LLMQUERY」不同，runtime 不會等待回覆就執行下一步`));
      else { out.push(err('E_MACRO_STEP_CASE', `${no} 寫成「${head[1]}」：必須是「${right}」（區分大小寫），否則 runtime 得到 #NAME?`)); return; }
    }
    // 一般步驟：整段交給 Calx evaluate
    const r = lintFormula(step, ctx, { context: 'macro', what: '運算式' });
    sub(r.findings, no);
    refs.push(...r.refs);
    if (r.info) {
      for (const f of r.info.functions) {
        if (f.name === 'SETVALUEBYID' || f.name === 'SETDICTATIONBYID') {
          const t = checkTarget(argText(r.src, f, 0), ctx, out, f.name);
          if (t && t !== '0') targets.push(t);
        }
        if (f.name === 'HISQUERY') {
          const a = argText(r.src, f, 0);
          if (a !== null) targets.push(...lintHisQueryPairs(a, ctx, out));
        }
        if (f.name === 'LLMQUERY') ai.push({ step: i + 1, kind: 'LLMQUERY（巢狀）', target: argText(r.src, f, 0), model: '（未檢查）', inputs: [] });
      }
    }
    steps.push({ step: i + 1, kind: 'calx' });
  });
  if (!out.some(f => f.code === 'E_MACRO_SPLIT')) legacyCheck(s, plat, '巨集');
  // LLMvision 只適合「描述所見」；推論要交給之後的 LLMQUERY 接力（PromptPatterns.md §4 D；GitBook 生成式 AI 巨集函數）
  const lastVision = steps.map(s => s.kind).lastIndexOf('LLMvision');
  if (lastVision >= 0 && !steps.slice(lastVision + 1).some(s => s.kind === 'LLMQUERY')) {
    out.push(warn('W_VISION_NO_FOLLOWUP', `第 ${steps[lastVision].step} 步 LLMvision 之後沒有 LLMQUERY 接力：視覺模型只適合描述影像，整理或推論請用文字模型接續（只要描述可忽略）`));
  }
  return { findings: out, steps, refs: [...new Set(refs)], targets: [...new Set(targets)], ai };
}

// ── HIS 參照（label format=hisquery、HISQUERY 巨集）──────────────────────────
// 鏈式語法 <函數>.<搜尋條件>….<取值條件>（01 §6.4；GB:JJ/ji-suan-shi-his-can-zhao/*，2026-11-25 逐頁核對；EXAMDATA.GetValueByItem 2026-11-28）
// maxDays：文件寫明「最多 180 天」的才擋上限；planned：文件標「規劃中」的條件；require：必填的搜尋條件；
// values：文件列出的參數值（GetValueByName 的欄位名稱、IPDDATA 的 InName）
const HIS_ROOTS = {
  LABDATA: { search: ['InDays', 'InDr', 'InName', 'InItem', 'InAbnormal'], get: ['GetValueByName', 'GetDateByName', 'GetAllString', 'GetLatestString', 'GetAllJson'], maxDays: 180 },
  OPDDATA: { label: '門診紀錄', search: ['InDays', 'InDr'], get: ['GetAllString', 'GetLatestString'], maxDays: 180, planned: ['InDr'] },
  ERDDATA: { label: '急診紀錄', search: ['InDays', 'InDr'], get: ['GetAllString', 'GetLatestString'], maxDays: 180, planned: ['InDr'] },
  IPDDATA: { label: '住院會診', search: ['InName', 'InDays'], get: ['GetAllString', 'GetLatestString', 'GetAllJson'],
    require: { InName: 'IPDDATA 必須指定 InName(consultation)（查詢會診紀錄必填）' }, values: { InName: ['consultation'] } },
  OPDATA: { label: '手術紀錄', search: ['InDays', 'InDuration', 'InADM', 'InSource', 'InDr'], get: ['GetAllString', 'GetLatestString', 'GetAllJson', 'GetValueByName', 'GetDateByName'],
    values: { GetValueByName: ['PreOpAssessment', 'PostOpAssessment', 'Explanation', 'finding'] } },
  EXAMDATA: { label: '檢查報告', search: ['InDays', 'InADM', 'InItem'], get: ['GetAllString', 'GetLatestString', 'GetAllJson', 'GetValueByName', 'GetDateByName', 'GetValueByItem'],
    values: { GetValueByName: ['Date', 'Department', 'DepartmentName', 'Item', 'ItemName', 'Abstract', 'Report'] } },
  Procedure: { search: ['InName', 'AddParameter'], get: ['GetValueByName'], require: { InName: 'Procedure 必須指定 InName(<套件.程序>)' } }
};
// OPDATA（手術）與 OPDDATA（門診）只差一個字母（GitBook OPDATA 頁的提醒）
const HIS_LOOKALIKE = { OPDATA: 'OPDDATA', OPDDATA: 'OPDATA' };
function hisRootTitle(r) { return HIS_ROOTS[r].label ? `${r}（${HIS_ROOTS[r].label}）` : r; }
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
function validYmd(s) {
  const y = +s.slice(0, 4), m = +s.slice(4, 6), d = +s.slice(6, 8);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
export function lintHisQuery(q) {
  const out = [];
  const s = String(q || '').trim();
  if (!s) return { findings: [err('E_HISQUERY_EMPTY', 'HIS 參照是空的')], root: null };
  // 以括號外的 . 切段
  const segs = [];
  let cur = '', depth = 0;
  for (const ch of s) {
    if (ch === '.' && depth === 0) { segs.push(cur); cur = ''; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    cur += ch;
  }
  segs.push(cur);
  if (depth !== 0) return { findings: [err('E_HISQUERY_SYNTAX', `HIS 參照括號不對稱：「${s.slice(0, 40)}」`)], root: null };
  const rootName = Object.keys(HIS_ROOTS).find(r => r.toLowerCase() === segs[0].trim().toLowerCase());
  if (!rootName) {
    const given = segs[0].trim();
    const dist = Object.keys(HIS_ROOTS).map(r => [r, editDistance(given.toUpperCase(), r.toUpperCase())]);
    const best = Math.min(...dist.map(([, n]) => n));
    const near = best <= 2 ? dist.filter(([, n]) => n === best).map(([r]) => r) : [];
    let hint = '';
    if (near.length) {
      hint = `；是不是 ${near.map(hisRootTitle).join('、')}？`;
      if (near.some(r => HIS_LOOKALIKE[r])) hint += 'OPDATA（手術紀錄）與 OPDDATA（門診紀錄）只差一個字母，請確認要查的是哪一種';
    }
    return { findings: [err('E_HISQUERY_SYNTAX', `HIS 參照必須以 ${Object.keys(HIS_ROOTS).join(' / ')} 開頭：「${given.slice(0, 20)}」${hint}`)], root: null };
  }
  if (rootName !== segs[0].trim()) out.push(warn('W_HISQUERY_CASE', `「${segs[0].trim()}」大小寫與文件寫法「${rootName}」不同`));
  const spec = HIS_ROOTS[rootName];
  const argOf = m => String(m.arg ?? '').trim();
  const methods = segs.slice(1).map(x => {
    const m = /^\s*([A-Za-z]+)\s*(?:\(([\s\S]*)\))?\s*$/.exec(x);
    return m ? { name: m[1], arg: m[2] } : { bad: x };
  });
  for (const m of methods) {
    if (m.bad !== undefined) { out.push(err('E_HISQUERY_SYNTAX', `HIS 參照無法解析「${m.bad.slice(0, 30)}」`)); continue; }
    if (![...spec.search, ...spec.get].includes(m.name)) {
      const twin = HIS_LOOKALIKE[rootName];
      const inTwin = twin && [...HIS_ROOTS[twin].search, ...HIS_ROOTS[twin].get].includes(m.name);
      out.push(warn('W_HISQUERY_METHOD', `${rootName} 的「${m.name}」不在文件列出的條件中，請確認拼字` +
        (inTwin ? `；「${m.name}」是 ${hisRootTitle(twin)} 的條件，${rootName} 是${spec.label}，請確認沒有把 ${twin} 寫成 ${rootName}` : '')));
      continue;
    }
    if (spec.planned?.includes(m.name)) out.push(warn('W_HISQUERY_PLANNED', `${rootName} 的 ${m.name} 在文件標示為「規劃中」，平台可能還不支援，結果可能沒有依此篩選`));
    if (m.name === 'InDays') {
      const n = Number(argOf(m));
      const max = spec.maxDays;
      if (!/^\d+$/.test(argOf(m)) || n < 1 || (max && n > max)) out.push(err('E_HISQUERY_INDAYS', max ? `InDays(${m.arg ?? ''}) 必須是 1–${max} 的整數` : `InDays(${m.arg ?? ''}) 必須是正整數`));
    }
    if (m.name === 'InAbnormal' && !['H', 'L'].includes(argOf(m))) out.push(err('E_HISQUERY_SYNTAX', 'InAbnormal 只接受 H 或 L'));
    if (m.name === 'InSource' && !['O', 'I'].includes(argOf(m))) out.push(err('E_HISQUERY_SYNTAX', `InSource(${m.arg ?? ''}) 只接受 O（門診）或 I（住院）`));
    if (m.name === 'InADM' && argOf(m)) out.push(err('E_HISQUERY_SYNTAX', `InADM() 不帶參數（只查當次住院）：「InADM(${argOf(m).slice(0, 20)})」`));
    if (m.name === 'InDuration') {
      const d = /^(\d{8})-(\d{8})$/.exec(argOf(m));
      if (!d) out.push(err('E_HISQUERY_DURATION', `InDuration(${m.arg ?? ''}) 要寫成 InDuration(yyyyMMdd-yyyyMMdd)，例：InDuration(20260101-20260630)`));
      else if (!validYmd(d[1]) || !validYmd(d[2])) out.push(err('E_HISQUERY_DURATION', `InDuration(${argOf(m)}) 的日期不存在`));
      else if (d[1] > d[2]) out.push(err('E_HISQUERY_DURATION', `InDuration(${argOf(m)}) 起日晚於訖日`));
    }
    if (m.name === 'GetValueByItem') {
      // 取出指定收費代碼最新一筆的報告（GitBook EXAMDATA 頁，2026-11-28）
      const code = argOf(m);
      if (!code) out.push(warn('W_HISQUERY_VALUE', `${rootName}.GetValueByItem() 沒有指定收費代碼（例：GetValueByItem(N73-060)）`));
      else if (!/^[A-Za-z0-9]+-[A-Za-z0-9]+$/.test(code)) out.push(warn('W_HISQUERY_VALUE', `${rootName}.GetValueByItem(${code.slice(0, 30)}) 看起來不是收費代碼（例：N73-060、X75-011）`));
      if (methods.some(x => x.name === 'InItem')) out.push(warn('W_HISQUERY_METHOD', `${rootName} 已用 GetValueByItem 指定代碼，不必再加 InItem；兩者代碼不同時可能查不到資料`));
    }
    const allowed = spec.values?.[m.name];
    if (allowed && !argOf(m)) out.push(warn('W_HISQUERY_VALUE', `${rootName}.${m.name}() 沒有指定名稱（文件列出：${allowed.join(' / ')}）`));
    if (allowed && argOf(m)) {
      const v = argOf(m);
      const hit = allowed.find(x => x.toLowerCase() === v.toLowerCase());
      if (!hit) out.push(warn('W_HISQUERY_VALUE', `${rootName}.${m.name}(${v.slice(0, 30)}) 不在文件列出的名稱中（${allowed.join(' / ')}）`));
      else if (hit !== v) out.push(warn('W_HISQUERY_CASE', `${rootName}.${m.name}(${v}) 大小寫與文件寫法「${hit}」不同`));
    }
  }
  const last = methods[methods.length - 1];
  if (!last || !last.name || !spec.get.includes(last.name)) out.push(err('E_HISQUERY_NO_GETTER', `HIS 參照必須以取值條件結尾（${spec.get.join(' / ')}）`));
  for (const [name, msg] of Object.entries(spec.require || {})) {
    if (!methods.some(m => m.name === name)) out.push(err('E_HISQUERY_SYNTAX', msg));
  }
  out.push(warn('W_PATIENT_DATA_READ', `HIS 參照會在 HIS 端讀取病人資料（${rootName}）`));
  return { findings: out, root: rootName };
}

// ── LLM 控制項（action2）：actionScript 整段經 Calx 求值後當作 prompt（TempHtml.js:3923-3928）──
export function lintPrompt(text, ctx = {}) {
  // 整段是 LLMQUERY(...)：這是巨集按鈕（action）的腳本，不是 LLM 按鈕的 prompt；用錯檢查種類時只提示改用 kind=macro
  if (/^\s*LLMQUERY\s*\(/i.test(String(text || ''))) {
    const m = lintMacro(text, ctx);
    return { findings: [warn('W_KIND_MISMATCH', '內容以 LLMQUERY( 開頭，是巨集按鈕（action）的腳本：請用 formula_check 的 kind=macro 檢查；LLM 按鈕（action2）的 prompt 只寫要送出的文字運算式'),
      ...m.findings.filter(f => f.code !== 'W_LLM_NOT_AWAITED')], refs: m.refs, ai: m.ai };
  }
  const r = lintFormula(text, ctx, { context: 'macro', what: 'LLM 控制項的 prompt' });
  identifierWarning(r.functions, r.findings, 'LLM 控制項');
  promptDesignWarnings(text, r, r.findings, 'LLM 控制項');
  hisInputWarning(r.refs, ctx, r.findings, 'LLM 控制項');
  r.findings.push(defaultModelWarn('LLM 控制項'));
  return { findings: r.findings, refs: r.refs, ai: [{ step: 1, kind: 'LLM 控制項', model: `（預設 ${LLM_DEFAULT_MODEL}，不可指定）`, inputs: [...new Set(r.refs)], sources: promptSources(r.functions) }] };
}

// prompt 中一次取出大量表單或病歷資料的函數（AI 資料流要明列，不能只列 A<n>）
const BULK_SOURCES = {
  ATTACHTEXT: 'ATTACHTEXT()：附件容器內 PDF、試算表、文字與音檔逐字稿的內容',
  GETTEXT: 'GETTEXT()：所有「回傳文字」區塊的報告全文（TempHtml.js GetTextblock）',
  GETVALUE: 'GETVALUE()：表單所有欄位的值',
  G_USERNM: 'G_USERNM()：使用者姓名', G_CHTNO: 'G_CHTNO()：病歷號', GETCHTNO: 'GETCHTNO()：病歷號',
  G_OPDNO: 'G_OPDNO()：就醫號', GETOPDNO: 'GETOPDNO()：就醫號', GETPACSNO: 'GETPACSNO()：PACS 號'
};
function promptSources(functions = []) {
  return [...new Set(functions.filter(f => BULK_SOURCES[f]).map(f => BULK_SOURCES[f]))];
}
const IDENTIFIERS = ['G_USERNM', 'G_CHTNO', 'GETCHTNO', 'G_OPDNO', 'GETOPDNO', 'GETPACSNO'];
function identifierWarning(functions = [], out, where) {
  const hit = [...new Set(functions.filter(f => IDENTIFIERS.includes(f)))];
  if (hit.length) out.push(warn('W_AI_IDENTIFIER', `${where} 的 prompt 帶入識別資料（${hit.map(f => f + '()').join('、')}），會送到 LLM；除非必要請移除`));
}

// prompt 帶入的 HIS 參照欄位（label format=hisquery）是整段資料（GetAllString／GetAllJson）時，估計資料量：
// 3 個以上、單一來源超過 180 天、或合計超過 360 天 → W_PROMPT_INPUT_LARGE（不擋；提醒縮短天數、改 GetLatestString 或分步驟）
const HIS_LARGE = { sources: 3, days: 180, total: 360 };
function hisInputWarning(refs = [], ctx, out, where) {
  if (!ctx || !ctx.controls) return;
  const bulk = [...new Set(refs.map(String))].map(id => ctx.controls.get(id)).filter(n => n && n.datatype === 'label' && n.format === 'hisquery' && /GetAll(String|Json)/i.test(String(n.hisquery || '')));
  if (!bulk.length) return;
  const days = n => { const m = /InDays\(\s*(\d+)\s*\)/i.exec(String(n.hisquery)); return m ? Number(m[1]) : null; };
  const total = bulk.reduce((s, n) => s + (days(n) || 0), 0);
  const long = bulk.filter(n => (days(n) || 0) > HIS_LARGE.days);
  if (bulk.length < HIS_LARGE.sources && !long.length && total <= HIS_LARGE.total) return;
  const list = bulk.map(n => `#${n.itemid} ${String(n.hisquery).split('.')[0]}${days(n) ? ` ${days(n)} 天` : ''}`).join('、');
  out.push(warn('W_PROMPT_INPUT_LARGE', `${where} 的 prompt 帶入 ${bulk.length} 個 HIS 參照的整段資料（${list}），可能超過模型上下文或讓回覆變慢、漏看：請縮短天數、只需最新一筆的改 GetLatestString，或拆成數步（PromptPatterns.md §2）`));
}

// ── prompt 設計檢查（references/PromptPatterns.md §1、§5；GitBook「Prompt 文字指令」）──────────
// 只看「有帶入資料」的 prompt：引用 A<n>，或用 GETTEXT()／GETVALUE() 一次送出整份內容。純問答不檢查。
// 兩條都是 warn：由 reviewer 列出、使用者決定，不阻擋建置。
const BULK_INPUTS = ['GETTEXT', 'GETVALUE'];
const SCOPE_HINTS = /只根據|只依|僅根據|僅依|僅就|依據下列|根據下列|根據以下|依下列|only (?:based|according)|based only|based solely|solely on|not available|無相關資料|無資料|沒有資料|no data|只提供答案|只給答案|only the answer|answer only|do not respond|do not response|不要開場白|不要前言/i;
function promptDesignWarnings(exprSrc, pr, out, where) {
  const src = String(exprSrc || '');
  const hasData = (pr.refs && pr.refs.length > 0) || (pr.functions || []).some(f => BULK_INPUTS.includes(f));
  if (!hasData) return;
  if (!(/\bIF\s*\(/i.test(src) && /\bLEN\s*\(/i.test(src))) {
    out.push(warn('W_PROMPT_NO_GUARD', `${where} 的 prompt 帶入欄位資料，但沒有 IF(LEN(A<n>) < 10, "not available", …) 防呆：資料不足時模型會自行編造（PromptPatterns.md P1）`));
  }
  const literals = pr.info && Array.isArray(pr.info.strings) ? pr.info.strings.map(s => s.text).join('\n') : src;
  if (!SCOPE_HINTS.test(literals)) {
    out.push(warn('W_PROMPT_NO_SCOPE', `${where} 的 prompt 沒有「只根據下列紀錄」「無資料時回答 not available」「只提供答案」任一句，模型可能混入紀錄以外的內容或加開場白（PromptPatterns.md P2～P4）`));
  }
}
