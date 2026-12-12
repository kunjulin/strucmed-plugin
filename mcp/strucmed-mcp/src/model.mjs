// Builds GetData()-compatible objects in the editor's *post-load* shape, so that
// importing the file and saving it changes nothing but environment fields
// (F = G1; field sets taken from the
// v0 harness G1 output of the real editor).
import { E, fail } from './errors.mjs';
import { scriptBlock, COLOR_RE, COLOR_HELP } from './script-snippets.mjs';

export const RUNTIME_ROLE = 'doctor'; // 「所有人」 (平台 web/js/scripts.js:26; TempHtml.js:2223)
export const EDITORVER = '1.6';

// v0.1 scope : basic input controls + display label.
export const DATATYPES_V01 = ['textbox', 'numberbox', 'textarea', 'calendar', 'selection', 'combobox',
  'radiobutton', 'checkbox', 'submenu', 'label'];
// v0.2：label 的計算式與 HIS 參照、巨集按鈕 action、LLM 按鈕 action2
export const DATATYPES_V02 = [...DATATYPES_V01, 'action', 'action2'];
// 附件容器（flag attachBox；平台 web/js/attachbox.js）：使用者貼上、拖放或選檔放入影像、PDF、Excel／CSV、文字、音檔，供巨集 LLMATTACH 送給 LLM。
// 內容只留在當次畫面：不存檔、不進 HIS 文字、不綁字典、不參與計算
export const DATATYPES_ALL = [...DATATYPES_V02, 'attachbox'];
export const ATTACH_KINDS = ['image', 'pdf', 'sheet', 'text', 'audio'];
export const ATTACH_DEFAULTS = { attachkinds: ATTACH_KINDS.join(','), attachmax: 8, attachpages: 20 };
// attach_kinds（陣列或逗號分隔字串）→ 'image,pdf,…'（依 ATTACH_KINDS 的順序）；attach_max 1–30；attach_pages 1–100
export function attachFields(c, now = {}) {
  const out = {};
  if (c.attach_kinds !== undefined && c.attach_kinds !== null) {
    const list = (Array.isArray(c.attach_kinds) ? c.attach_kinds : String(c.attach_kinds).split(/[\s,]+/)).map(k => String(k).trim()).filter(Boolean);
    const bad = list.filter(k => !ATTACH_KINDS.includes(k));
    if (bad.length || !list.length) fail(E.INVALID_INPUT, `attach_kinds 必須是 ${ATTACH_KINDS.join(' / ')} 的組合（至少一種）${bad.length ? `；不認得：${bad.join('、')}` : ''}`);
    out.attachkinds = ATTACH_KINDS.filter(k => list.includes(k)).join(',');
  }
  const int = (v, lo, hi, name) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) fail(E.INVALID_INPUT, `${name} 必須是 ${lo}–${hi} 的整數`); return n; };
  if (c.attach_max !== undefined && c.attach_max !== null) out.attachmax = int(c.attach_max, 1, 30, 'attach_max');
  if (c.attach_pages !== undefined && c.attach_pages !== null) out.attachpages = int(c.attach_pages, 1, 100, 'attach_pages');
  return { ...now, ...out };
}
const LATER = { imgbox: '（不支援新增）', form: '（不支援新增）', subgroup: '（不支援新增）' };
export const LABEL_FORMATS = ['defaultValue', 'Reference', 'formula', 'hisquery'];
const CHOICE = new Set(['selection', 'combobox', 'radiobutton', 'checkbox']);
const DICROLES = new Set(['nohis', 'tohis', 'fromhis', 'puthis']);

function base(itemid, datatype) {
  return {
    itemid, datatype, datavalue: '', dictionary: '', dicid: '', dicrole: 'nohis', tag: '', formula: '',
    tocalc: true, toSAS: false, fromdict: false, efontcolor: '', efontsize: 14, ebackcolor: '', required: false,
    // editor-added metadata (Quill createControlElement, 平台 web/js/scripts.js:2975-3002)
    panelId: 'quill-form-editor', type: datatype, id: 'ctrl_' + itemid, format: '', hisquery: '', hisQueryTitle: '',
    textareaHeight: '', furActionID: '', multiple: false, datagroup: '', option: [], text: '選項控制項'
  };
}

// S0 控制項樣式欄位（docs/13 §4.0）：平台控制項 JSON 既有的 efontcolor／efontsize（px）／ebackcolor，
// 編輯器屬性面板有色票（平台 web/js/scripts.js:2794-2800），runtime 以 inline style 渲染（web/js/TempHtml.js:4562、4707）。
// 空字串或 0 清回預設（''／14／''）。只影響畫面，不影響 HIS 文字輸出與倉儲。
export const STYLE_DEFAULTS = { efontcolor: '', efontsize: 14, ebackcolor: '' };
export const STYLE_KEYS = { font_color: 'efontcolor', font_size: 'efontsize', back_color: 'ebackcolor' };
export function applyStyle(o, c) {
  const changed = [];
  for (const [k, field] of Object.entries(STYLE_KEYS)) {
    if (c[k] === undefined) continue;
    let v = c[k];
    if (v === '' || v === null || v === 0 || v === '0') { if (o[field] !== STYLE_DEFAULTS[field]) changed.push(k); o[field] = STYLE_DEFAULTS[field]; continue; }
    if (k === 'font_size') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 10 || n > 24) fail(E.INVALID_INPUT, 'font_size 必須是 10–24 的整數（px）；"" 或 0 清回預設 14');
      v = n;
    } else {
      v = String(v).trim();
      if (!COLOR_RE.test(v)) fail(E.INVALID_INPUT, `${k} 的值「${v.slice(0, 30)}」不在白名單：${COLOR_HELP}`);
    }
    if (o[field] !== v) changed.push(k);
    o[field] = v;
  }
  return changed;
}
// 非預設的樣式（form_fields、form_preview 顯示用）
export function styleOf(n) {
  const out = {};
  if (n.efontcolor) out.font_color = n.efontcolor;
  if (n.efontsize !== undefined && n.efontsize !== '' && Number(n.efontsize) !== STYLE_DEFAULTS.efontsize) out.font_size = Number(n.efontsize);
  if (n.ebackcolor) out.back_color = n.ebackcolor;
  return Object.keys(out).length ? out : null;
}

// 子表單綁定（段落輸入框「指定子表單」；平台 web/js/scripts.js:3359-3370、TempHtml.js:4201-4222、LoadReadonlyChildTemplate）：
// fromTemplate＝雙擊開子表單（段落唯讀、文字由子表單帶回），fromTemplateID＝子表單的範本 ID（sheetID），空白＝雙擊時從清單選。
// 子表單紀錄以母表單段落的字典 ID（dicid）當 recType 對回母表單，所以一定要綁字典（編輯器存檔也擋）；這個檢查在 tool 與 form_validate 做。
export const TEMPLATE_ID_RE = /^[A-Za-z0-9-]{1,64}$/;   // 與伺服器 TemplatePackage.IsValidId 相同
// from_template（bool）／from_template_id（字串）→ { fromTemplate, fromTemplateID }；只給其中一個時另一個沿用 now
export function subformFields(c, now = {}) {
  const out = { fromTemplate: !!now.fromTemplate, fromTemplateID: String(now.fromTemplateID || '') };
  if (c.from_template_id !== undefined && c.from_template_id !== null) {
    const id = String(c.from_template_id).trim();
    if (id && !TEMPLATE_ID_RE.test(id)) fail(E.INVALID_INPUT, `from_template_id「${id.slice(0, 70)}」格式不正確：範本 ID 只有英數與 -，最多 64 字（線上範本 ID，可用 online_folder_list 或 online_template_get 確認）`);
    out.fromTemplateID = id;
    if (id) out.fromTemplate = true;
  }
  if (c.from_template !== undefined && c.from_template !== null) {
    out.fromTemplate = !!c.from_template;
    if (!out.fromTemplate) {
      if (c.from_template_id) fail(E.INVALID_INPUT, 'from_template:false 會解除子表單綁定，不能同時給 from_template_id');
      out.fromTemplateID = '';
    }
  }
  return out;
}

const furtherStr = f => (Array.isArray(f) && f.length ? f.map(n => String(parseInt(n, 10))).join(',') : '');

export function buildControl(itemid, c) {
  const dt = c && c.datatype;
  if (!DATATYPES_ALL.includes(dt)) {
    fail(E.UNSUPPORTED, LATER[dt] ? `datatype「${dt}」${LATER[dt]}` : `未知的 datatype「${dt}」`,
      { supported: DATATYPES_V02 });
  }
  if (dt !== 'attachbox' && ['attach_kinds', 'attach_max', 'attach_pages'].some(k => c[k] !== undefined)) fail(E.INVALID_INPUT, 'attach_kinds／attach_max／attach_pages 只適用附件容器（attachbox）');
  const o = base(itemid, dt);
  if (c.datavalue !== undefined) o.datavalue = String(c.datavalue);
  if (c.required !== undefined) o.required = !!c.required;
  if (c.tocalc !== undefined) o.tocalc = !!c.tocalc;
  if (c.toSAS !== undefined) o.toSAS = !!c.toSAS;
  if (c.dicrole !== undefined && !DICROLES.has(c.dicrole)) fail(E.INVALID_INPUT, `dicrole 必須是 ${[...DICROLES].join('/')}`);
  applyStyle(o, c);

  if (['textbox', 'numberbox', 'textarea', 'label'].includes(dt)) o.reference = c.reference ? String(c.reference) : '';
  if (dt === 'numberbox') {
    o.minval = c.minval !== undefined ? String(c.minval) : '';
    o.maxval = c.maxval !== undefined ? String(c.maxval) : '';
    o.numpad = !!c.numpad;
    if (o.minval !== '' && o.maxval !== '' && Number(o.minval) > Number(o.maxval)) fail(E.INVALID_INPUT, 'minval 大於 maxval');
  }
  if (dt !== 'textarea' && (c.from_template !== undefined || c.from_template_id !== undefined)) fail(E.INVALID_INPUT, 'from_template／from_template_id（子表單綁定）只適用段落輸入框（textarea）');
  if (dt === 'textarea') Object.assign(o, subformFields(c, { fromTemplate: false, fromTemplateID: '' }));
  if (dt === 'calendar') {
    o.format = c.format || 'date';
    if (!['date', 'time', 'datetime'].includes(o.format)) fail(E.INVALID_INPUT, 'calendar.format 必須是 date/time/datetime');
  }
  if (CHOICE.has(dt)) {
    const opts = c.options || [];
    if (!Array.isArray(opts) || opts.length === 0) fail(E.INVALID_INPUT, `${dt} 至少需要一個選項`);
    o.option = opts.map(x => (typeof x === 'string' ? { value: x, further: '' } : { value: String(x.value), further: furtherStr(x.further) }));
    const vals = o.option.map(x => x.value);
    if (new Set(vals).size !== vals.length) fail(E.INVALID_INPUT, `${dt} 選項值重複`);
    o.datagroup = c.datagroup ? String(c.datagroup) : '';
    if (dt === 'selection' || dt === 'combobox') o.multiple = !!c.multiple;
    if (dt === 'combobox') o.filter = c.filter !== undefined ? !!c.filter : true;
    if (dt === 'radiobutton' || dt === 'checkbox') o.row = c.row !== undefined ? parseInt(c.row, 10) : (dt === 'radiobutton' ? 2 : 4);
  }
  if (dt === 'submenu') {
    const lines = c.options || [];
    if (!Array.isArray(lines) || !lines.length) fail(E.INVALID_INPUT, 'submenu 需要 options（字串陣列）');
    for (const l of lines) if (!/^-{1,3}[^-]/.test(String(l))) fail(E.INVALID_INPUT, `submenu 選項須以 - / -- / --- 開頭：${l}`);
    o.option = lines.map(String);
  }
  if (dt === 'label') {
    const f = c.format || (c.formula ? 'formula' : c.hisquery ? 'hisquery' : c.reference ? 'Reference' : 'defaultValue');
    if (!LABEL_FORMATS.includes(f)) fail(E.INVALID_INPUT, `label.format 必須是 ${LABEL_FORMATS.join(' / ')}`);
    o.format = f;
    // runtime 只要 formula 非空就會計算，不看 format（平台 web/js/TempHtml.js:4368）→ 其他 format 一律清空
    // formula 可以先留空：計算式常要引用之後才建的欄位，建好後再 form_update_control 補上；仍是空的由 form_validate 報 E_FORMULA_EMPTY
    if (f === 'formula') {
      o.formula = c.formula ? String(c.formula) : '';
    } else if (c.formula) fail(E.INVALID_INPUT, `format=${f} 不能帶 formula（runtime 仍會計算它）`);
    if (f === 'hisquery') {
      if (!c.hisquery || !String(c.hisquery).trim()) fail(E.INVALID_INPUT, 'format=hisquery 需要 hisquery（HIS 參照）');
      o.hisquery = String(c.hisquery).trim();
      o.hisQueryTitle = c.his_query_title !== undefined ? String(c.his_query_title) : '';
    } else if (c.hisquery) fail(E.INVALID_INPUT, `format=${f} 不能帶 hisquery`);
    if (f === 'Reference' && !c.reference) fail(E.INVALID_INPUT, 'format=Reference 需要 reference（資料引用來源 itemid）');
  }
  if (dt === 'attachbox') {
    // 編輯器新增時的預設（平台 web/js/modules/quill-form-handler.js case 'attachbox'）：tocalc false、五種類型都收、8 項、PDF 頁面影像 20 頁。datavalue 是容器上的提示文字
    if (c.tocalc === true) fail(E.INVALID_INPUT, '附件容器不參與計算（tocalc 必須 false）');
    if (c.required) fail(E.INVALID_INPUT, '附件容器不能設必填（內容不存檔，必填檢查看不到它）');
    if (c.toSAS) fail(E.INVALID_INPUT, '附件容器的內容不存檔，不能 To SAS');
    o.tocalc = false;
    Object.assign(o, attachFields(c, ATTACH_DEFAULTS));
  }
  if (dt === 'action' || dt === 'action2') {
    // 編輯器巨集面板的三個欄位（平台 web/js/scripts.js:2849-2854）；actionID 存成字串
    // action_script 可以先留空：腳本常要引用之後才建的欄位，建好後再 form_update_control 補上；仍是空的由 form_validate 報 E_ACTION_EMPTY
    o.actionName = c.action_name !== undefined ? String(c.action_name) : '';
    o.actionID = c.action_id === undefined || c.action_id === null || c.action_id === '' ? '' : String(parseInt(c.action_id, 10));
    if (o.actionID === 'NaN') fail(E.INVALID_INPUT, 'action_id 必須是 itemid（數字）');
    o.actionScript = c.action_script === undefined || c.action_script === null ? '' : String(c.action_script);
    if (dt === 'action2' && !o.actionID) fail(E.INVALID_INPUT, 'LLM 按鈕（action2）需要 action_id：回覆要寫入哪個控制項');
  }
  if (c.fur_action_id !== undefined && c.fur_action_id !== '' && c.fur_action_id !== null) {
    if (dt !== 'textbox') fail(E.INVALID_INPUT, 'fur_action_id（輸入後觸發巨集）只適用 textbox（平台 web/js/scripts.js:2414）');
    o.furActionID = String(parseInt(c.fur_action_id, 10));
  }
  return o;
}

// ── v1：表格與頁籤區塊────────────────────────────────────────────
// 結構與 key 順序依 GetData（平台 web/js/scripts.js:3683-3810），並以 v0 harness 實測 load→save 不變：
//   formtable：{itemtype,itemid,authread,authwrite,gettext,item:[{itemtype:'row',columns:'3,3',item:[{itemtype:'form',item:[串流]}…]}]}
//   tab1／tab2／table1／table2：{itemtype,authread,authwrite,gettext,item:[{itemtype:'td',datatitle,item:[串流]}…],itemid}
// 列、格、頁籤沒有 itemid（不占編號）。tab1＝垂直頁籤、tab2＝水平頁籤；table1＝欄向動態表格、table2＝列向動態表格。
// form2（雙欄）無法由編輯器 UI 建立、載入路徑不穩，不支援新增。
export const AREA_TYPES = ['form', 'formtable', 'tab1', 'tab2', 'table1', 'table2'];
export const STRUCTURED_TYPES = ['formtable', 'tab1', 'tab2', 'table1', 'table2'];
// 編輯器固定表格的欄寬選項（總和 6；scripts.js:873-881）
export const FORMTABLE_PATTERNS = ['1,1,1,1,1,1', '1,2,1,2', '2,1,1,1,1', '2,2,2', '2,4', '3,3', '4,2', '6'];
// 格子類型：formtable 格子與一般區塊相同（Quill 串流、字典可上傳）；
// tab 格子走舊版載入（SetData2）：dicrole 保留、依角色上傳（平台 20261101 起）；
// table 格子也走 SetData2：dicrole 一律變 nohis、執行時不上傳 HIS；
// table 另外每新增一列就複製一份同 itemid 的欄位 → tocalc 必須 false、不能放計算式與巨集
export function cellKind(areaType) {
  if (areaType === 'table1' || areaType === 'table2') return 'table';
  if (areaType === 'tab1' || areaType === 'tab2') return 'tab';
  if (areaType === 'formtable') return 'formtable';
  return 'form';
}

export const checkTitle = t => {
  const s = String(t === undefined || t === null ? '' : t);
  if (/[\r\n]/.test(s)) fail(E.INVALID_INPUT, `標題不可包含換行：${s}`);
  if (s.includes("'")) fail(E.INVALID_INPUT, `標題不可包含半形單引號（runtime 直接插入 HTML 屬性，會破壞版面）：${s}`);
  if (s.length > 50) fail(E.INVALID_INPUT, `標題超過 50 字：${s}`);
  return s;
};

// ── 區塊排版屬性 mount、layout 與頁籤頁代號 pageid（平台 TempHtml.js／scripts.js 20261212，docs/gitbook/api-v2/templates/areas.md）──
// 區塊陣列維持扁平，位置由區塊上的兩個選用屬性決定（編輯器 GetData 寫在區塊物件的最後）：
//   mount:  { tab: '<頁籤區塊 itemid>', page: '<頁籤頁 pageid>' }   文字區塊、固定表格掛進 tab1／tab2 的某一頁
//   layout: { row: '<列代號>', span: 1–12[, sticky: true] }          相鄰且 row 相同的區塊同列並排（一列最多 3 個、span 合計 12）
// 頁籤頁（td）的 pageid 是穩定代號：改頁籤名稱、調換順序、增減頁籤都不變（編輯器保存時自動補 p1、p2…）。
// 不認得的 runtime（IE11 temp.html、未同步的舊站 /go/）照範本順序往下排，欄位值、報告文字與存檔不受影響。
export const LAYOUT_RUNTIME_VER = '20261212';
export const MOUNT_TYPES = ['form', 'formtable'];
export const TAB_TYPES = ['tab1', 'tab2'];
export const LAYOUT_ROW_MAX = 3;
export const PAGEID_RE = /^[0-9A-Za-z_-]{1,20}$/;
// 補上缺的 pageid（p1、p2…，同一頁籤區塊內不重複）；已有的原樣保留。回傳有沒有補。key 順序同編輯器：itemtype、datatitle、pageid、item
export function ensurePageIds(cells) {
  const used = new Set(cells.map(c => c.pageid).filter(id => id !== undefined && id !== null && PAGEID_RE.test(String(id))).map(String));
  let n = 1, changed = false;
  cells.forEach((c, i) => {
    if (c.pageid !== undefined && c.pageid !== null && PAGEID_RE.test(String(c.pageid))) return;
    while (used.has('p' + n)) n++;
    const { itemtype, datatitle, pageid, ...rest } = c;
    cells[i] = { itemtype, datatitle, pageid: 'p' + n, ...rest };
    used.add('p' + n);
    changed = true;
  });
  return changed;
}
function checkPageIds(ids, count) {
  if (!Array.isArray(ids) || ids.length !== count) fail(E.INVALID_INPUT, `page_ids 的個數必須與 titles 相同（${count} 個）`);
  const out = ids.map(String);
  const bad = out.filter(id => !PAGEID_RE.test(id));
  if (bad.length) fail(E.INVALID_INPUT, `page_ids 只能用英數、_、-（1–20 字）：${bad.join('、')}`);
  if (new Set(out).size !== out.length) fail(E.INVALID_INPUT, 'page_ids 不可重複');
  return out;
}
// layout 參數 → 存檔格式 { row, span[, sticky:true] }（同編輯器 AreaLayoutPanelSave）
export function layoutValue(l) {
  if (!l || typeof l !== 'object' || Array.isArray(l)) fail(E.INVALID_INPUT, 'layout 必須是物件 { row, span, sticky? }');
  const extra = Object.keys(l).filter(k => !['row', 'span', 'sticky'].includes(k));
  if (extra.length) fail(E.UNKNOWN_KEY, `layout 不認識 ${extra.join('、')}；可用的鍵：row、span、sticky`);
  const row = String(l.row === undefined || l.row === null ? '' : l.row).trim();
  if (!PAGEID_RE.test(row)) fail(E.INVALID_INPUT, 'layout.row 是列代號（例 "r1"；英數、_、-，1–20 字）：相鄰且 row 相同的區塊排在同一列');
  const span = Number(l.span);
  if (!Number.isInteger(span) || span < 1 || span > 12) fail(E.INVALID_INPUT, 'layout.span 必須是 1–12 的整數（12 等分中的寬度；同一列合計 12）');
  if (l.sticky !== undefined && l.sticky !== null && typeof l.sticky !== 'boolean') fail(E.INVALID_INPUT, 'layout.sticky 必須是 true／false');
  return { row, span, ...(l.sticky === true && { sticky: true }) };
}
// draft 區塊項目上的排版屬性：本工具產生的文字區塊存在項目本身，表格／頁籤／原表單的區塊存在 area 節點
const layoutHost = a => (a.imported || a.structured ? a.area : a);
export const areaMount = a => layoutHost(a).mount;
export const areaLayout = a => layoutHost(a).layout;
export function setAreaProp(a, key, value) {
  const h = layoutHost(a);
  if (value === undefined || value === null || value === false) delete h[key];
  else { delete h[key]; h[key] = value; }      // 重新加在最後：key 順序同編輯器（mount、layout 接在區塊物件的最後）
}

export function buildStructuredArea(itemid, type, spec, auth) {
  const { authread, authwrite, gettext } = auth;
  if (type === 'formtable') {
    const rows = spec.rows && spec.rows.length ? spec.rows : ['3,3'];
    const item = rows.map(r => {
      const columns = String(r).replace(/\s+/g, '');
      if (!FORMTABLE_PATTERNS.includes(columns)) fail(E.INVALID_INPUT, `固定表格的欄寬「${r}」不在編輯器選項內：${FORMTABLE_PATTERNS.join(' / ')}`);
      return { itemtype: 'row', columns, item: columns.split(',').map(() => ({ itemtype: 'form', item: [] })) };
    });
    return { itemtype: 'formtable', itemid: String(itemid), authread, authwrite, gettext, item };
  }
  if (!STRUCTURED_TYPES.includes(type)) fail(E.UNSUPPORTED, `區塊類型 ${type} 不支援（可用：${AREA_TYPES.join(' / ')}）`);
  const titles = spec.titles || [];
  if (!titles.length) fail(E.INVALID_INPUT, `${type} 需要 titles（${cellKind(type) === 'tab' ? '頁籤名稱' : type === 'table1' ? '欄標題' : '列標題'}，至少一個）`);
  if (titles.length > 20) fail(E.INVALID_INPUT, `${type} 最多 20 個標題`);
  if (spec.page_ids !== undefined && spec.page_ids !== null && !TAB_TYPES.includes(type)) fail(E.UNSUPPORTED, 'page_ids 只適用頁籤（tab1／tab2）');
  // 頁籤頁一律帶 pageid（編輯器 20261212 起保存時也會補）：之後改名、增減頁籤都不變，mount.page 指的就是它
  const pageIds = TAB_TYPES.includes(type) ? (spec.page_ids !== undefined && spec.page_ids !== null ? checkPageIds(spec.page_ids, titles.length) : titles.map((t, i) => 'p' + (i + 1))) : null;
  return { itemtype: type, authread, authwrite, gettext, item: titles.map((t, i) => ({ itemtype: 'td', datatitle: checkTitle(t), ...(pageIds && { pageid: pageIds[i] }), item: [] })), itemid: String(itemid) };
}

// ── 嵌入頁面（embed）區塊（flag embedArea）──────────────────────────────
// 與 form、table1 平行的區塊；平台 PLAN-STRUCFORM-1.10.9 §1.1、契約 docs/EMBED-APP-GUIDE.md §4。
// key 順序依編輯器 EmbedGetAreaData（平台 web/js/scripts.js）：itemtype、itemid、設定欄位、authread、authwrite、gettext。
// 區塊沒有子項（item），不占格子；GetText 對 embed 回空字串（gettext 只是與其他區塊一致）。
// inputs／outputs 存成 { key: itemid(數字) }：編輯器「重新編號」與附加表單時會跟著調整（EmbedRemapMap／EmbedShiftMap）。
export const EMBED_FIELDS = ['title', 'url', 'params', 'height', 'inputs', 'outputs'];
// 呼叫端可寫 12、"12" 或 "A12"，一律存成數字；其他值原樣留給檢查（E_EMBED_MAP）
const idMap = m => Object.fromEntries(Object.entries(m).map(([k, v]) => { const x = /^\s*[Aa]?(\d+)\s*$/.exec(String(v)); return [k, x ? parseInt(x[1], 10) : v]; }));
export function embedConfig(spec) {
  const s = spec || {};
  return {
    title: s.title === undefined || s.title === null ? '' : String(s.title),
    url: String(s.url === undefined || s.url === null ? '' : s.url).trim(),
    params: s.params === undefined || s.params === null ? {} : (typeof s.params === 'object' && !Array.isArray(s.params) ? Object.fromEntries(Object.entries(s.params).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)])) : s.params),
    height: s.height === undefined || s.height === null || s.height === '' ? 600 : (/^\s*\d+\s*(px)?\s*$/i.test(String(s.height)) ? parseInt(s.height, 10) : s.height),
    inputs: s.inputs && typeof s.inputs === 'object' && !Array.isArray(s.inputs) ? idMap(s.inputs) : (s.inputs === undefined || s.inputs === null ? {} : s.inputs),
    outputs: s.outputs && typeof s.outputs === 'object' && !Array.isArray(s.outputs) ? idMap(s.outputs) : (s.outputs === undefined || s.outputs === null ? {} : s.outputs)
  };
}
export function buildEmbedArea(itemid, spec, auth) {
  const { authread, authwrite, gettext } = auth;
  return { itemtype: 'embed', itemid: String(itemid), ...embedConfig(spec), authread, authwrite, gettext };
}

export function areaObject(a) {
  return {
    itemtype: 'form',
    authread: a.authread, authwrite: a.authwrite, gettext: a.gettext,
    item: stripTrailingNewline(a.items),
    itemid: String(a.itemid),
    ...(a.mount && { mount: a.mount }), ...(a.layout && { layout: a.layout })
  };
}

// GetQuillFormData drops the final newline of an area (平台 web/js/scripts.js:3385-3388)
function stripTrailingNewline(items) {
  const out = items.slice();
  while (out.length && out[out.length - 1].datatype === 'newline') out.pop();
  return out;
}

// 非病人表單（iot f_nopatient；平台 kunjulin/strucmed docs/API-V2.md「非病人表單」，院方 2026-11-22 核定表頭規格）：
// 平台以保留代碼開啟，struNote 不要求病歷號；紀錄表頭 chtno＝保留代碼、deptNo＝APP、opdno（紀錄主體）現行固定 APP、recNo＝紀錄鍵。
// 這些值只用在說明文字：實際值由平台設定決定（V2:Note:NoPatientChtno），範本與用戶端只送旗標、不自行填代碼
export const NOPATIENT_CODE = 'APP-NP';
export const NOPATIENT_SUBJECT = 'APP';
// 各 tool 回應與上架 plan 共用的一行說明
export const NOPATIENT_NOTE = `非病人表單（f_nopatient）：struNote 不需病歷號，平台以保留代碼（預設 ${NOPATIENT_CODE}）開啟；紀錄只有填寫者本人查得到、下載得到，查詢須帶 sheetid；目前只在 struNote／表單頁使用，HIS 內開啟時存檔會被平台拒絕；站台是否支援以 online_features 的 runtime.no_patient 為準（院內、院外站台 2026-11-22 起支援），且不要用倉儲以病歷號查詢這類紀錄`;
// 應用紀錄清單（平台 kunjulin/strucmed#290、#291，docs/PLAN-app-record-list.md；院內、院外站台已部署）：struNote 以 note/?app=<範本ID> 開啟時，
// 不顯示表單清單，改列出填寫者本人在這張非病人表單的多筆紀錄（一個紀錄鍵 recNo 一筆），可新增、點開修改、刪除。
// 設定存在 iot 的 f_applist*，只在 f_nopatient 為 true 時有效（一般表單帶了平台一律忽略，編輯器存成 f_applist:false）。
// 寫法與編輯器 scripts.js?v=20261123d 相同：勾選時六個鍵都寫出，沒勾＝沒有這些鍵
export const APPLIST_KEY_RULES = ['code', 'week', 'month', 'date', 'time'];
export const APPLIST_SORTS = ['recDate-desc', 'recDate-asc', 'recNo-desc', 'recNo-asc'];
export const APPLIST_IOT_KEYS = ['f_applist', 'f_applistTitle', 'f_applistKey', 'f_applistKeyLabel', 'f_applistFields', 'f_applistSort'];
export const appListIot = al => ({ f_applist: true, f_applistTitle: al.title || '', f_applistKey: al.key || 'code', f_applistKeyLabel: al.key_label || '',
  f_applistFields: (al.fields || []).join(','), f_applistSort: al.sort || 'recDate-desc' });
// draft 的清單設定：{ title, key, key_label, fields:[], sort }；沒開回 null。改版 draft 看來源 iot，新 draft 看 meta.options.app_list
export function appListOf(draft) {
  const iot = draft.source && draft.source.iot;
  if (iot) {
    if (iot.f_applist !== true && iot.f_applist !== 'true') return null;
    return { title: String(iot.f_applistTitle || ''), key: APPLIST_KEY_RULES.includes(iot.f_applistKey) ? iot.f_applistKey : 'code',
      key_label: String(iot.f_applistKeyLabel || ''), fields: String(iot.f_applistFields || '').split(',').map(x => x.trim()).filter(Boolean),
      sort: APPLIST_SORTS.includes(iot.f_applistSort) ? iot.f_applistSort : 'recDate-desc' };
  }
  const al = ((draft.meta || {}).options || {}).app_list;
  return al && typeof al === 'object' ? { title: '', key: 'code', key_label: '', fields: [], sort: 'recDate-desc', ...al } : null;
}
export const APPLIST_RULE_TEXT = { code: '使用者輸入代碼', week: '週次（例 2026-W47）', month: '年月（例 2026-11）', date: '日期（例 2026-11-22）', time: '時間（每次新增一筆，例 20261122-153045）' };

// no_patient:true 時的預設：不以病歷號／就醫號查近期紀錄、隱藏「上次紀錄」圖示、開啟時自動取出（struNote 不帶 recNo，
// 沒勾時開頁是空白，存檔會覆寫同一個紀錄鍵的上一筆）；使用者明確指定的值優先
export function iotOptionFields(o = {}) {
  const np = o.no_patient === true;
  return {
    f_opdno: !!o.f_opdno,
    f_chtno: typeof o.f_chtno === 'boolean' ? o.f_chtno : !np,
    f_hideprevicon: typeof o.hide_prev_icon === 'boolean' ? o.hide_prev_icon : np,
    // 只有 true 才寫出：一般表單的輸出與既有版本逐位元相同（平台預設 false）
    ...(np && { f_nopatient: true }),
    ...((typeof o.auto_load_on_open === 'boolean' ? o.auto_load_on_open : np) && { f_autoLoadOnOpen: true }),
    // 一般表單不寫（平台忽略）；form_validate 對這種情形回 E_APPLIST_NOT_NOPATIENT
    ...(np && o.app_list && typeof o.app_list === 'object' && appListIot(o.app_list))
  };
}
// draft 是否為非病人表單：改版 draft 以來源 iot 為準（form_update_meta 的 options 直接改它），新 draft 看 meta.options
export function isNoPatient(draft) {
  if (draft.source && draft.source.iot) return draft.source.iot.f_nopatient === true;
  return ((draft.meta || {}).options || {}).no_patient === true;
}
// form_update_meta(options) 套到改版 draft 的來源 iot；回傳實際改到的 iot 鍵
const OPTION_IOT = { f_chtno: ['f_chtno', Boolean], f_opdno: ['f_opdno', Boolean], hide_prev_icon: ['f_hideprevicon', Boolean],
  hide_assist: ['f_hideAssist', Boolean], hide_preset: ['f_hidePreset', Boolean], auto_load_on_open: ['f_autoLoadOnOpen', Boolean],
  f_day: ['f_day', v => String(v)], histext: ['f_histext', v => (v === 'dict' ? 'histextbydict' : 'histextbyblock')] };
export function applyOptionsToIot(iot, o = {}) {
  const changed = [];
  const set = (k, v) => { if (iot[k] !== v) { iot[k] = v; changed.push(k); } };
  if (o.no_patient === true) {
    set('f_nopatient', true);
    if (typeof o.f_chtno !== 'boolean') set('f_chtno', false);
    if (typeof o.f_opdno !== 'boolean') set('f_opdno', false);
    if (typeof o.hide_prev_icon !== 'boolean') set('f_hideprevicon', true);
    if (typeof o.auto_load_on_open !== 'boolean') set('f_autoLoadOnOpen', true);
  } else if (o.no_patient === false && iot.f_nopatient !== undefined) {
    delete iot.f_nopatient; changed.push('f_nopatient');
    // 一般表單的清單設定無效：比照編輯器存成 f_applist:false（其餘鍵不寫）
    if (iot.f_applist === true || iot.f_applist === 'true') { iot.f_applist = false; changed.push('f_applist'); }
    for (const k of APPLIST_IOT_KEYS.slice(1)) if (iot[k] !== undefined) { delete iot[k]; changed.push(k); }
  }
  if (o.app_list === false) {
    if (iot.f_applist !== undefined && iot.f_applist !== false) { iot.f_applist = false; changed.push('f_applist'); }
    for (const k of APPLIST_IOT_KEYS.slice(1)) if (iot[k] !== undefined) { delete iot[k]; changed.push(k); }
  } else if (o.app_list && typeof o.app_list === 'object') {
    for (const [k, v] of Object.entries(appListIot(o.app_list))) set(k, v);
  }
  for (const [k, [key, conv]] of Object.entries(OPTION_IOT)) {
    if (o[k] === undefined || o[k] === null || o[k] === '') continue;
    set(key, conv(o[k]));
  }
  return changed;
}

export function iotObject(meta, generator) {
  const o = meta.options || {};
  const f = iotOptionFields(o);
  return {
    itemtype: 'iot', editorver: EDITORVER, sheetid: '',
    f_opdno: f.f_opdno, f_chtno: f.f_chtno,
    ...(f.f_nopatient && { f_nopatient: true }),
    ...(f.f_autoLoadOnOpen && { f_autoLoadOnOpen: true }),
    ...(f.f_applist && Object.fromEntries(APPLIST_IOT_KEYS.map(k => [k, f[k]]))),
    templateID: '',
    f_histext: o.histext === 'dict' ? 'histextbydict' : 'histextbyblock',
    f_hideprevicon: f.f_hideprevicon, f_hideAssist: !!o.hide_assist, f_hidePreset: !!o.hide_preset,
    f_day: String(o.f_day !== undefined ? o.f_day : 30),
    d_url: '',                           // filled by the editor with its warehouse URL
    modifiedUser: generator, modifiedDept: '', modifiedDate: 0
  };
}

export function toFormJson(draft, generatorTag) {
  // imported：原封輸出（深拷貝）；generated：依編輯器匯入後格式輸出
  const arr = draft.areas.map(a => (a.imported || a.structured ? structuredClone(a.area) : areaObject(a)));
  const marker = `// generated-by: ${generatorTag}`;
  // 白名單片段（docs/13）：有片段時接在標記行之後；改版且保留原 JS 時原 JS 在前、片段在後
  const snippets = scriptBlock(draft);
  if (draft.source) {
    // v1 改版：保留原表單的 JS（只在最前面加一行標記註解）與 iot 表單選項；
    // 新表單不得沿用原 ID → sheetid / templateID 清空，d_url 交給編輯器填入
    // 來源若本身是本工具的輸出，先移除舊標記，避免改版一次多一行
    const js = (draft.source.javascript || '').replace(/^(\/\/ generated-by: strucmed-skill [^\n]*\n?)+/, '');
    arr.push({ itemtype: 'javascript', content: [marker, js, snippets].filter(Boolean).join('\n') });
    arr.push({ ...structuredClone(draft.source.iot), sheetid: '', templateID: '', d_url: '', modifiedUser: 'strucmed-skill', modifiedDept: '', modifiedDate: 0 });
  } else {
    arr.push({ itemtype: 'javascript', content: [marker, snippets].filter(Boolean).join('\n') });   // 沒有片段時只有標記行 (02 §5.2)
    arr.push(iotObject(draft.meta, 'strucmed-skill'));
  }
  return arr;
}
