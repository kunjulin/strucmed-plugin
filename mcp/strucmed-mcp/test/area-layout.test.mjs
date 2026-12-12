// 區塊排版屬性 mount、layout、頁籤頁 pageid 與巨集 TEXTPREVIEW（平台 TempHtml.js／scripts.js 20261212；
// 平台 docs/gitbook/api-v2/templates/areas.md「排版屬性 mount、layout」）。
// 驗收：以 form_build 建出與平台 tests/web-js/fixtures/pac-rehab-form.mjs 等價的表單（復健科 PAC 治療師評估）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

let ws, t, store, model, lint, validate;

before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'strucmed-layout-'));
  process.env.STRUCMED_WORKSPACE = ws;
  process.env.STRUCMED_RUNTIME_WEB_CACHE = 'none';
  t = Object.fromEntries((await import('../src/tools.mjs')).TOOLS.map(x => [x.name, x.handler]));
  store = await import('../src/store.mjs');
  model = await import('../src/model.mjs');
  lint = await import('../src/scriptlint.mjs');
  validate = await import('../src/validate.mjs');
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const out = id => model.toFormJson(store.loadDraft(id), 'test');
const newDraft = name => t.form_create({ name, dept_no: 'TEST0' }).draft_id;
const codes = list => list.map(x => x.code);
const num = (draft_id, area_itemid, extra = {}) => t.form_add_control({ draft_id, area_itemid, label_text: '值：', control: { datatype: 'numberbox' }, ...extra }).itemid;

// ── pageid ───────────────────────────────────────────────────────────────
test('pageid：頁籤頁自動編 p1、p2…，page_ids 可自訂；改名、調換、增減頁籤時既有 pageid 不變', () => {
  const d = newDraft('pageid');
  const a = t.form_add_area({ draft_id: d, type: 'tab2', titles: ['甲', '乙'] });
  assert.deepEqual(a.pages, [{ index: 0, pageid: 'p1', title: '甲' }, { index: 1, pageid: 'p2', title: '乙' }]);
  const b = t.form_add_area({ draft_id: d, type: 'tab1', titles: ['物理', '職能'], page_ids: ['pt', 'ot'] });
  assert.deepEqual(b.pages.map(p => p.pageid), ['pt', 'ot']);
  // 改名＋調換順序＋新增：沿用的頁保留代號，新頁補沒用過的
  let r = t.form_update_area({ draft_id: d, itemid: a.area_itemid, titles: ['乙', '甲二', '丙'] });
  assert.deepEqual(r.mapping.map(m => [m.title, m.pageid]), [['乙', 'p2'], ['甲二', 'p1'], ['丙', 'p3']]);
  // 刪掉 p1 之後再新增：補回沒用到的 p1（沒有區塊掛在已刪的頁上，重複使用不會錯掛）
  r = t.form_update_area({ draft_id: d, itemid: a.area_itemid, titles: ['乙', '丙'] });
  assert.deepEqual(r.mapping.map(m => m.pageid), ['p2', 'p3']);
  const f = out(d);
  assert.deepEqual(Object.keys(f[0].item[0]), ['itemtype', 'datatitle', 'pageid', 'item']);
  assert.deepEqual(f[1].item.map(p => p.pageid), ['pt', 'ot']);
  // 參數檢查
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'tab1', titles: ['a', 'b'], page_ids: ['x'] }), /個數/);
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'tab1', titles: ['a', 'b'], page_ids: ['x', 'x'] }), /重複/);
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'tab1', titles: ['a'], page_ids: ['有空 白'] }), /英數/);
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'table1', titles: ['a'], page_ids: ['x'] }), /只適用頁籤/);
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'form', page_ids: ['x'] }), /只適用頁籤/);
});

// ── mount ────────────────────────────────────────────────────────────────
test('mount：文字區塊、固定表格放進頁籤頁；page 可寫 pageid 或頁籤名稱，省略＝第一頁；輸出格式同編輯器', () => {
  const d = newDraft('mount');
  const tab = t.form_add_area({ draft_id: d, type: 'tab2', titles: ['物理', '職能'], page_ids: ['pt', 'ot'] }).area_itemid;
  const a = t.form_add_area({ draft_id: d, type: 'formtable', rows: ['3,3'], mount: { tab, page: 'pt' } });
  assert.deepEqual(a.mount, { tab: String(tab), page: 'pt', title: '物理' });
  assert.match(a.layout_note, /20261212/);
  const b = t.form_add_area({ draft_id: d, type: 'form', mount: { tab: `A${tab}`, page: '職能' } });     // 頁籤名稱 → pageid
  assert.deepEqual(b.mount, { tab: String(tab), page: 'ot', title: '職能' });
  const c = t.form_add_area({ draft_id: d, mount: { tab } });                                           // 省略＝第一頁
  assert.equal(c.mount.page, 'pt');
  const f = out(d);
  // 固定表格：mount 接在區塊物件的最後（編輯器 GetData 也是最後才加）
  assert.deepEqual(Object.keys(f[1]), ['itemtype', 'itemid', 'authread', 'authwrite', 'gettext', 'item', 'mount']);
  assert.deepEqual(f[1].mount, { tab: String(tab), page: 'pt' });
  assert.deepEqual(Object.keys(f[2]), ['itemtype', 'authread', 'authwrite', 'gettext', 'item', 'itemid', 'mount']);
  assert.deepEqual(f[2].mount, { tab: String(tab), page: 'ot' });
});

test('mount：建立當下就擋的錯誤（對象不存在、不是頁籤、沒有這一頁、類型不對、排在頁籤之前、與 layout 併用）', () => {
  const d = newDraft('mount 錯誤');
  const first = t.form_add_area({ draft_id: d }).area_itemid;
  const tab = t.form_add_area({ draft_id: d, type: 'tab1', titles: ['一', '二'] }).area_itemid;
  const before = store.loadDraft(d).areas.length;
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab: 99 } }), e => e.code === 'E_NOT_FOUND' && /不存在/.test(e.message));
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab: first } }), e => e.code === 'E_NOT_FOUND' && /不是頁籤/.test(e.message));
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab, page: '三' } }), e => e.code === 'E_NOT_FOUND' && /p1（一）、p2（二）/.test(e.message));
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'tab2', titles: ['x'], mount: { tab } }), e => e.code === 'E_UNSUPPORTED_DATATYPE' && /tab2/.test(e.message));
  assert.throws(() => t.form_add_area({ draft_id: d, type: 'table1', titles: ['x'], mount: { tab } }), e => e.code === 'E_UNSUPPORTED_DATATYPE');
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab }, after_itemid: 0 }), /之後/);
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab }, layout: { row: 'r1', span: 6 } }), /不能同時/);
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab, pages: 'p1' } }), e => e.code === 'E_UNKNOWN_KEY');
  assert.throws(() => t.form_add_area({ draft_id: d, mount: { tab: '{T1}' } }), /itemid/);
  assert.equal(store.loadDraft(d).areas.length, before, '失敗的呼叫不留下區塊');
  assert.equal(store.loadDraft(d).nextItemId, tab + 1, '失敗的呼叫不占用 itemid');
});

test('form_update_area：mount／layout 可加上、改掛、取消；頁籤頁還掛著區塊時不能刪頁、不能刪頁籤', () => {
  const d = newDraft('update');
  const tab = t.form_add_area({ draft_id: d, type: 'tab2', titles: ['一', '二'] }).area_itemid;
  const blk = t.form_add_area({ draft_id: d }).area_itemid;
  num(d, tab, { cell: { index: 0 } });
  num(d, blk);
  let r = t.form_update_area({ draft_id: d, itemid: blk, mount: { tab, page: '二' } });
  assert.deepEqual(r.mount, { tab: String(tab), page: 'p2', title: '二' });
  // 改頁籤名稱：pageid 不變，掛載不受影響
  t.form_update_area({ draft_id: d, itemid: tab, titles: ['一', '貳'] });
  assert.deepEqual(out(d)[1].mount, { tab: String(tab), page: 'p2' });
  assert.equal(t.form_validate({ draft_id: d }).valid, true);
  // 頁還掛著區塊：不能刪這一頁、不能刪頁籤
  assert.throws(() => t.form_update_area({ draft_id: d, itemid: tab, titles: ['一'] }), e => e.code === 'E_REF_BROKEN' && e.details.mounted[0].areas.includes(blk));
  assert.throws(() => t.form_remove_area({ draft_id: d, itemid: tab }), e => e.code === 'E_REF_BROKEN' && e.details.mounted.includes(blk));
  // 已掛載的區塊要並排：必須一併取消掛載
  assert.throws(() => t.form_update_area({ draft_id: d, itemid: blk, layout: { row: 'r1', span: 6 } }), /mount:false/);
  r = t.form_update_area({ draft_id: d, itemid: blk, mount: false, layout: { row: 'r1', span: 4, sticky: true } });
  assert.equal(r.mount, null);
  assert.deepEqual(r.layout, { row: 'r1', span: 4, sticky: true });
  t.form_update_area({ draft_id: d, itemid: tab, layout: { row: 'r1', span: 8 } });
  const f = out(d);
  assert.equal(f[1].mount, undefined);
  assert.deepEqual(f[0].layout, { row: 'r1', span: 8 });
  assert.deepEqual(f[1].layout, { row: 'r1', span: 4, sticky: true });
  assert.deepEqual(Object.keys(f[0]), ['itemtype', 'authread', 'authwrite', 'gettext', 'item', 'itemid', 'layout']);
  assert.equal(t.form_validate({ draft_id: d }).valid, true);
  // 取消並排
  r = t.form_update_area({ draft_id: d, itemid: blk, layout: null });
  assert.equal(r.layout, null);
  assert.equal(out(d)[1].layout, undefined);
  // 參數檢查
  assert.throws(() => t.form_update_area({ draft_id: d, itemid: blk, layout: { row: 'r1', span: 13 } }), /1–12/);
  assert.throws(() => t.form_update_area({ draft_id: d, itemid: blk, layout: { row: '', span: 6 } }), /列代號/);
  assert.throws(() => t.form_update_area({ draft_id: d, itemid: blk, layout: { row: 'r1', span: 6, width: 3 } }), e => e.code === 'E_UNKNOWN_KEY');
});

// ── form_validate：比照平台編輯器 AreaLayoutErrors ───────────────────────
test('form_validate：同列最多 3 個、span 合計 12、同列相鄰、只有一個區塊的列；用到排版屬性時列 W_LAYOUT_RUNTIME', () => {
  const mk = spans => {
    const d = newDraft('layout ' + spans.join('-'));
    for (const s of spans) num(d, t.form_add_area({ draft_id: d, ...(s && { layout: { row: s[0], span: s[1] } }) }).area_itemid);
    return t.form_validate({ draft_id: d });
  };
  let v = mk([['r1', 8], ['r1', 4]]);
  assert.equal(v.valid, true);
  const w = v.warnings.find(x => x.code === 'W_LAYOUT_RUNTIME');
  assert.match(w.message, /20261212/);
  assert.match(w.message, /IE11/);
  assert.match(w.message, /\/go\//);
  assert.match(w.message, /依範本順序/);
  assert.deepEqual(codes(mk([['r1', 8], ['r1', 3]]).errors), ['E_LAYOUT_ROW_SUM']);
  assert.deepEqual(codes(mk([['r1', 3], ['r1', 3], ['r1', 3], ['r1', 3]]).errors), ['E_LAYOUT_ROW_MAX']);
  assert.deepEqual(codes(mk([['r1', 12]]).errors), ['E_LAYOUT_ROW_SINGLE']);
  assert.deepEqual(codes(mk([['r1', 6], null, ['r1', 6]]).errors), ['E_LAYOUT_ADJACENT']);
  assert.equal(mk([['r1', 4], ['r1', 4], ['r1', 4], ['r2', 6], ['r2', 6]]).valid, true);
  assert.equal(mk([null, null]).warnings.some(x => x.code === 'W_LAYOUT_RUNTIME'), false, '沒用到排版屬性時不提醒');
});

test('form_validate：放入頁籤的區塊不算在相鄰關係裡；只放掛載區塊的頁籤頁不報空白格子', () => {
  const d = newDraft('相鄰');
  const tab = t.form_add_area({ draft_id: d, type: 'tab2', titles: ['一'], layout: { row: 'r1', span: 8 } }).area_itemid;
  num(d, t.form_add_area({ draft_id: d, mount: { tab } }).area_itemid);
  num(d, t.form_add_area({ draft_id: d, layout: { row: 'r1', span: 4 } }).area_itemid);
  const v = t.form_validate({ draft_id: d });
  assert.equal(v.valid, true, JSON.stringify(v.errors));
  assert.equal(v.warnings.some(x => x.code === 'W_EMPTY_AREA'), false);
  assert.match(v.warnings.find(x => x.code === 'W_LAYOUT_RUNTIME').message, /放入頁籤 mount：區塊 #2.*左右並排 layout：列 r1/);
});

test('form_validate：改版（form_import）的掛載錯誤原封保留並列 warning；本工具改過排版的才是 error', () => {
  const src = [
    { itemtype: 'form', authread: ['doctor'], authwrite: ['doctor'], gettext: true, item: [], itemid: '1', mount: { tab: '2', page: 'p1' } },       // 排在頁籤之前
    { itemtype: 'tab2', authread: ['doctor'], authwrite: ['doctor'], gettext: true, item: [{ itemtype: 'td', datatitle: '一', pageid: 'p1', item: [] }], itemid: '2', layout: { row: 'r1', span: 8 } },
    { itemtype: 'formtable', itemid: '3', authread: ['doctor'], authwrite: ['doctor'], gettext: true, item: [], mount: { tab: '2', page: 'gone' } },  // 沒有這一頁
    { itemtype: 'table1', authread: ['doctor'], authwrite: ['doctor'], gettext: true, item: [], itemid: '4', mount: { tab: '9', page: 'p1' }, layout: { row: 'r1', span: 4 } },
    { itemtype: 'javascript', content: '' },
    { itemtype: 'iot', editorver: '1.6', sheetid: '', f_opdno: false, f_chtno: true, templateID: '', f_histext: 'histextbyblock', f_hideprevicon: false, f_hideAssist: false, f_hidePreset: false, f_day: '30', d_url: '' }
  ];
  fs.writeFileSync(path.join(ws, 'layout-src.json'), JSON.stringify(src));
  const d = t.form_import({ source_path: 'layout-src.json', name: '改版排版', dept_no: 'TEST0' }).draft_id;
  // 原樣輸出
  const f = out(d);
  assert.deepEqual(f.slice(0, 4).map(a => [a.mount, a.layout]), src.slice(0, 4).map(a => [a.mount, a.layout]));
  assert.equal(f[1].item[0].pageid, 'p1');
  let v = t.form_validate({ draft_id: d });
  assert.equal(v.errors.filter(e => /^E_(MOUNT|LAYOUT)/.test(e.code)).length, 0);
  const got = codes(v.warnings).filter(c => /^E_(MOUNT|LAYOUT)/.test(c)).sort();
  assert.deepEqual(got, ['E_LAYOUT_ROW_SINGLE', 'E_MOUNT_LAYOUT', 'E_MOUNT_ORDER', 'E_MOUNT_PAGE', 'E_MOUNT_TARGET', 'E_MOUNT_TYPE']);
  assert.ok(v.warnings.filter(x => /^E_MOUNT/.test(x.code)).every(x => /原表單既有/.test(x.message)));
  // 這次改到的區塊 → error
  t.form_update_area({ draft_id: d, itemid: 3, title: '表' });
  assert.equal(t.form_validate({ draft_id: d }).errors.some(e => e.code === 'E_MOUNT_PAGE'), false, '只改標題不算改排版');
  t.form_update_area({ draft_id: d, itemid: 4, layout: false });
  v = t.form_validate({ draft_id: d });
  assert.deepEqual(codes(v.errors).filter(c => /^E_(MOUNT|LAYOUT)/.test(c)).sort(), ['E_MOUNT_TARGET', 'E_MOUNT_TYPE']);
  // 修好：改掛到存在的頁
  const r = t.form_update_area({ draft_id: d, itemid: 3, mount: { tab: 2, page: '一' } });
  assert.equal(r.mount.page, 'p1');
  assert.equal(t.form_validate({ draft_id: d }).warnings.some(x => x.code === 'E_MOUNT_PAGE'), false);
});

test('改版：原表單的頁籤沒有 pageid 時原樣保留；有區塊要掛進去才補 p1、p2…', () => {
  const src = [
    { itemtype: 'tab1', authread: ['doctor'], authwrite: ['doctor'], gettext: true, item: [{ itemtype: 'td', datatitle: '甲', item: [] }, { itemtype: 'td', datatitle: '乙', item: [] }], itemid: '1' },
    { itemtype: 'javascript', content: '' },
    { itemtype: 'iot', editorver: '1.6', sheetid: '', f_opdno: false, f_chtno: true, templateID: '', f_histext: 'histextbyblock', f_hideprevicon: false, f_hideAssist: false, f_hidePreset: false, f_day: '30', d_url: '' }
  ];
  fs.writeFileSync(path.join(ws, 'nopageid.json'), JSON.stringify(src));
  const d = t.form_import({ source_path: 'nopageid.json', name: '舊頁籤', dept_no: 'TEST0' }).draft_id;
  t.form_update_area({ draft_id: d, itemid: 1, titles: ['甲', '乙二'] });
  assert.deepEqual(out(d)[0].item.map(p => Object.keys(p)), [['itemtype', 'datatitle', 'item'], ['itemtype', 'datatitle', 'item']]);
  const a = t.form_add_area({ draft_id: d, mount: { tab: 1, page: '乙二' } });
  assert.equal(a.mount.page, 'p2');
  assert.deepEqual(out(d)[0].item.map(p => [p.datatitle, p.pageid]), [['甲', 'p1'], ['乙二', 'p2']]);
  assert.deepEqual(Object.keys(out(d)[0].item[0]), ['itemtype', 'datatitle', 'pageid', 'item']);
});

// ── TEXTPREVIEW ──────────────────────────────────────────────────────────
test('formula_check：TEXTPREVIEW(id[, "auto"]) 只能是巨集步驟，目標必須是直接寫數字的 textarea', () => {
  const d = newDraft('TEXTPREVIEW');
  const area = t.form_add_area({ draft_id: d }).area_itemid;
  const ta = t.form_add_control({ draft_id: d, area_itemid: area, label_text: '預覽：', control: { datatype: 'textarea' } }).itemid;
  const tb = t.form_add_control({ draft_id: d, area_itemid: area, label_text: '文字：', control: { datatype: 'textbox' } }).itemid;
  const chk = (text, kind = 'macro') => t.formula_check({ kind, text, draft_id: d });
  const errs = r => codes(r.errors);
  const warns = r => codes(r.warnings);
  for (const ok of [`TEXTPREVIEW(${ta})`, `TEXTPREVIEW(${ta}, "auto")`, `TEXTPREVIEW(${ta},'AUTO')`, `TEXTPREVIEW("${ta}", "auto")`]) {
    const r = chk(ok);
    assert.deepEqual(errs(r), [], ok + JSON.stringify(r.errors));
    assert.ok(warns(r).includes('W_TEXTPREVIEW_NEEDS_DEPLOY'), ok);
  }
  assert.deepEqual(errs(chk(`TEXTPREVIEW(${tb})`)), ['E_MACRO_TARGET_TYPE']);
  assert.deepEqual(errs(chk('TEXTPREVIEW(99)')), ['E_REF_BROKEN']);
  assert.deepEqual(errs(chk(`TEXTPREVIEW(A${ta})`)), ['E_MACRO_TARGET_REF']);
  assert.deepEqual(errs(chk(`TEXTPREVIEW(${ta} + 0)`)), ['E_TEXTPREVIEW_TARGET']);
  assert.deepEqual(errs(chk('TEXTPREVIEW(0)')), ['E_TEXTPREVIEW_TARGET']);
  assert.deepEqual(errs(chk(`TEXTPREVIEW(${ta}, "manual")`)), ['E_TEXTPREVIEW_MODE']);
  assert.deepEqual(errs(chk('TEXTPREVIEW()')), ['E_MACRO_SYNTAX']);
  assert.deepEqual(errs(chk(`TEXTPREVIEW(${ta}, "auto", 1)`)), ['E_MACRO_SYNTAX']);
  assert.ok(warns(chk(`TEXTPREVIEW(${ta}, A${tb})`)).includes('W_TEXTPREVIEW_MODE'));
  // 計算式不能用；大小寫不對不是這個指令
  assert.deepEqual(errs(chk(`TEXTPREVIEW(${ta})`, 'formula')), ['E_MACRO_STEP_POSITION']);
  assert.deepEqual(errs(chk(`textpreview(${ta})`)), ['E_MACRO_STEP_CASE']);
  // 與其他步驟併用；目標算進參照（刪掉預覽欄位會被擋）
  const r = lint.lintMacro(`MACRO(${tb}, "x"), TEXTPREVIEW(${ta}, "auto")`, { policy: { runtime_area_layout: true } });
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.targets, [String(tb), String(ta)]);
  assert.deepEqual(r.steps.map(s => s.kind), ['MACRO', 'TEXTPREVIEW']);
});

test('TEXTPREVIEW：form_build 的 {C3} 在目標位置換成數字；目標被參照、列入重新編號警告；綁字典或區塊回傳文字時提醒', () => {
  const r = t.form_build({ create: { name: '預覽參照', dept_no: 'TEST0' }, areas: [
    { id: 'A1', controls: [{ id: 'C1', label_text: '主訴：', control: { datatype: 'textbox' } }] },
    { id: 'A2', return_text: false, controls: [
      { id: 'PV', label_text: '預覽', control: { datatype: 'textarea' } },
      { id: 'BT', control: { datatype: 'action', action_name: '更新預覽', action_script: 'TEXTPREVIEW({PV}, "auto")' } }] }] });
  const pv = r.mapping.PV;
  const btn = out(r.draft_id)[1].item.find(n => n.datatype === 'action');
  assert.equal(btn.actionScript, `TEXTPREVIEW(${pv}, "auto")`);
  assert.equal(r.validate.valid, true, JSON.stringify(r.validate.errors));
  const w = codes(r.validate.warnings);
  assert.ok(w.includes('W_RENUMBER_MACRO'));
  assert.ok(w.includes('W_TEXTPREVIEW_NEEDS_DEPLOY'));
  assert.equal(w.includes('W_TEXTPREVIEW_AREA'), false);
  assert.equal(w.includes('W_AI_DATAFLOW'), false, '文字預覽不送任何資料給 AI');
  assert.throws(() => t.form_remove_control({ draft_id: r.draft_id, itemid: pv }), e => e.code === 'E_REF_BROKEN');
  // 預覽欄位放在會回傳文字的區塊 → 提醒
  const r2 = t.form_build({ create: { name: '預覽同區塊', dept_no: 'TEST0' }, areas: [{ controls: [
    { id: 'PV', label_text: '預覽', control: { datatype: 'textarea' } },
    { control: { datatype: 'action', action_name: '更新', action_script: 'TEXTPREVIEW({PV})' } }] }] });
  assert.ok(codes(r2.validate.warnings).includes('W_TEXTPREVIEW_AREA'));
});

// ── form_preview(tree) ───────────────────────────────────────────────────
test('form_preview(tree)：頁籤頁列出 pageid 與掛進來的區塊，並排的區塊標出同列與寬度', () => {
  const d = newDraft('tree');
  const tab = t.form_add_area({ draft_id: d, type: 'tab2', title: '量表', titles: ['物理', '職能'], page_ids: ['pt', 'ot'], layout: { row: 'r1', span: 8 } }).area_itemid;
  const tb = t.form_add_area({ draft_id: d, type: 'formtable', title: 'BBS', rows: ['6'], mount: { tab, page: 'pt' } }).area_itemid;
  const pv = t.form_add_area({ draft_id: d, title: '預覽', return_text: false, layout: { row: 'r1', span: 4, sticky: true } }).area_itemid;
  const tree = t.form_preview({ draft_id: d }).content;
  assert.match(tree, new RegExp(`區塊 #${tab} 頁籤\\(水平\\)：量表（新增、並排 列 r1：寬 8/12（同列 #${tab}=8 \\| #${pv}=4））`));
  assert.match(tree, /\[index 0\] 頁籤「物理」\(pageid pt\)：（空白）/);
  assert.match(tree, new RegExp(`↳ 這一頁另放入：區塊 #${tb} 固定表格「BBS」`));
  assert.match(tree, new RegExp(`區塊 #${tb} 固定表格：BBS（新增、放入頁籤 #${tab} 「物理」頁）`));
  assert.match(tree, new RegExp(`區塊 #${pv} 文字：預覽（新增、不回傳 HIS、並排 列 r1：寬 4/12、捲動時固定`));
  assert.match(t.form_preview({ draft_id: d, format: 'markdown' }).content, /放入頁籤/);
});

// ── 驗收：復健科 PAC 治療師評估（平台 tests/web-js/fixtures/pac-rehab-form.mjs）────────────
// 版面：上方基本資料；左欄水平頁籤（物理／職能／語言吞嚥），量表都是掛在頁籤頁裡的固定表格；右欄 HIS 文字預覽（8:4、右欄固定）。
// 與平台樣本的差別只在寫法：固定表格格子裡「只有文字」的標題在這裡是純文字型 label（form_add_control 一定帶一個控制項），
// 區塊 itemid 先於它的欄位分配（平台樣本是欄位先）。區塊骨架、掛載、並排、pageid、計算式與 TEXTPREVIEW 相同。
const BBS = ['坐到站', '維持站姿', '坐著不扶', '站到坐', '轉位', '閉眼站立', '雙腳併攏站立', '站姿手前伸', '撿起地上的東西', '轉頭向後看', '轉圈 360 度', '兩腳交替踩階', '兩腳前後站', '單腳站'];
const FMA_UE = [['A. 反射', 'A', 2], ['A. 屈肌協同', 'A', 6], ['A. 伸肌協同', 'A', 3], ['A. 混合協同', 'A', 3], ['A. 脫離協同', 'A', 3], ['A. 正常反射', 'A', 1], ['B. 腕', 'B', 5], ['Hand 1', 'H', 2], ['Hand 2', 'H', 5], ['C. 協調', 'C', 3]];
const FMA_SEN = [['輕觸覺', 5], ['溫度覺', 5], ['觸覺定位', 5], ['位置覺', 7]];
const CCAT = ['簡單應答', '口語敘述', '圖物配對', '聽覺理解', '語詞表達', '閱讀理解', '複誦句子', '圖字仿寫', '自發書寫'];
const NA = '無法施測';

function pacSpec() {
  let seq = 0;
  const nid = p => `${p}${++seq}`;
  const head = (text, cell) => ({ cell, control: { datatype: 'label', datavalue: text, tocalc: false } });
  const sum = (ids, expr = id => `{${id}} * 1`) => ids.map(expr).join(' + ');
  const table = (id, title, page, rows, controls) => ({ id, type: 'formtable', title, rows, mount: { tab: '{TAB}', page }, controls });
  const naPair = (cell) => {
    const reason = nid('R');
    return [
      { cell, label_text: '　', control: { datatype: 'checkbox', row: 1, options: [{ value: NA, further: [`{${reason}}`] }] } },
      { id: reason, cell, label_text: '原因：', control: { datatype: 'textbox' } }];
  };
  const areas = [];

  // 上方：基本資料
  areas.push({ id: 'BASIC', title: '基本資料', controls: [
    { id: 'ADMIT', label_text: '入院日：', newline_after: false, control: { datatype: 'calendar', format: 'date' } },
    { id: 'STAGE', label_text: '　評估時程：', newline_after: false, control: { datatype: 'selection', options: ['初評', '第3週', '第6週', '第9週', '第12週', '結案'] } },
    { id: 'EVAL', label_text: '　評估日期：', control: { datatype: 'calendar', format: 'date' } },
    { id: 'SIDE', label_text: '患側：', newline_after: false, control: { datatype: 'radiobutton', row: 3, options: ['左側', '右側', '雙側'] } },
    { label_text: '　語言：', newline_after: false, control: { datatype: 'selection', options: ['國語', '閩南語', '客家語', '其他'] } },
    { label_text: '　照顧者：', control: { datatype: 'radiobutton', row: 2, options: ['有', '無'] } }] });

  // 左欄：水平頁籤（8/12），量表掛在各頁
  areas.push({ id: 'TAB', type: 'tab2', title: '評估量表', titles: ['物理／平衡與心肺', '職能／感覺動作', '語言／吞嚥'], page_ids: ['pt', 'ot', 'st'], layout: { row: 'r1', span: 8 } });

  // 物理 1：Berg Balance Scale（14 題各 0–4 分，滿分 56）
  {
    const ids = BBS.map((x, i) => `BBS${i + 1}`);
    areas.push(table('T_BBS', 'Berg Balance Scale', 'pt', ['6', ...BBS.map(() => '2,4'), '3,3'], [
      head('Berg Balance Scale (BBS)', { row: 0, col: 0 }), ...naPair({ row: 0, col: 0 }),
      ...BBS.flatMap((name, i) => [
        head(`${i + 1}. ${name}　`, { row: i + 1, col: 0 }),
        { id: ids[i], cell: { row: i + 1, col: 1 }, control: { datatype: 'radiobutton', row: 1, options: [4, 3, 2, 1, 0].map(n => `${n}分：等級 ${n}`) } }]),
      { id: 'BBS_TOTAL', cell: { row: BBS.length + 1, col: 0 }, label_text: 'BBS 總分（滿分 56）：', control: { datatype: 'label', format: 'formula', formula: sum(ids, id => `IF({${id}} = "", 0, LEFT({${id}}, 1) * 1)`) } },
      { id: 'BBS_RISK', cell: { row: BBS.length + 1, col: 1 }, label_text: '　跌倒風險：', control: { datatype: 'label', format: 'formula', formula: 'IF({BBS_TOTAL} <= 20, "高跌倒風險", IF({BBS_TOTAL} <= 40, "中度跌倒風險", "低跌倒風險"))' } }]));
  }
  // 物理 2：5 公尺行走測試
  areas.push(table('T_5M', '5 公尺行走測試', 'pt', ['6', '3,3', '3,3', '6'], [
    head('5 公尺行走測試 (5MWT)', { row: 0, col: 0 }),
    { id: 'W5U', cell: { row: 1, col: 0 }, label_text: '平常速度（秒）：', control: { datatype: 'numberbox', minval: 0, maxval: 600 } },
    { id: 'W5F', cell: { row: 1, col: 1 }, label_text: '　最快速度（秒）：', control: { datatype: 'numberbox', minval: 0, maxval: 600 } },
    { id: 'W5US', cell: { row: 2, col: 0 }, label_text: '平常速度（m/s）：', control: { datatype: 'label', format: 'formula', formula: 'IF({W5U} > 0, ROUND(5 / {W5U}, 2), "")' } },
    { id: 'W5FS', cell: { row: 2, col: 1 }, label_text: '　最快速度（m/s）：', control: { datatype: 'label', format: 'formula', formula: 'IF({W5F} > 0, ROUND(5 / {W5F}, 2), "")' } },
    { cell: { row: 3, col: 0 }, label_text: '備註：', control: { datatype: 'textbox' } }]));
  // 物理 3：6 分鐘行走測試
  areas.push(table('T_6M', '6 分鐘行走測試', 'pt', ['6', '3,3', '2,2,2', '2,2,2', '2,2,2', '6'], [
    head('6 分鐘行走測試 (6MWT)', { row: 0, col: 0 }),
    { id: 'W6D', cell: { row: 1, col: 0 }, label_text: '行走距離（公尺）：', control: { datatype: 'numberbox', minval: 0, maxval: 540 } },
    { id: 'W6M', cell: { row: 1, col: 1 }, label_text: '　行走時間（分鐘）：', control: { datatype: 'numberbox', minval: 0, maxval: 6, datavalue: '6' } },
    ...[['心跳 (次/分)：', 300], ['呼吸困難 (Borg)：', 10], ['疲勞 (Borg)：', 10]].flatMap(([name, max], i) => [
      head(name, { row: i + 2, col: 0 }),
      { cell: { row: i + 2, col: 1 }, label_text: '　測試前 ', control: { datatype: 'numberbox', minval: 0, maxval: max } },
      { cell: { row: i + 2, col: 2 }, label_text: '　測試後 ', control: { datatype: 'numberbox', minval: 0, maxval: max } }]),
    { cell: { row: 5, col: 0 }, label_text: '備註：', control: { datatype: 'textbox' } }]));
  // 職能：Fugl-Meyer 上肢動作（每題 0／1／2；A 36、B 10、Hand 14、C 6，共 66）
  {
    const rows = ['6'], controls = [head('Fugl-Meyer Assessment 上肢動作 (FMA-UE)', { row: 0, col: 0 })], parts = { A: [], B: [], H: [], C: [] };
    for (const [group, part, count] of FMA_UE) {
      rows.push('6');
      controls.push(head(group, { row: rows.length - 1, col: 0 }));
      for (let k = 1; k <= count; k++) {
        rows.push('4,2');
        const id = nid('UE');
        parts[part].push(id);
        controls.push(head(`${group} 第 ${k} 題：`, { row: rows.length - 1, col: 0 }), { id, cell: { row: rows.length - 1, col: 1 }, control: { datatype: 'radiobutton', row: 3, options: ['0', '1', '2'] } });
      }
    }
    rows.push('3,3', '3,3', '6');
    const r = rows.length - 3;
    controls.push(
      { id: 'UE_A', cell: { row: r, col: 0 }, label_text: 'A. 肩/肘/前臂（滿分 36）：', control: { datatype: 'label', format: 'formula', formula: sum(parts.A) } },
      { id: 'UE_B', cell: { row: r, col: 1 }, label_text: '　B. 腕（滿分 10）：', control: { datatype: 'label', format: 'formula', formula: sum(parts.B) } },
      { id: 'UE_H', cell: { row: r + 1, col: 0 }, label_text: 'Hand（滿分 14）：', control: { datatype: 'label', format: 'formula', formula: sum(parts.H) } },
      { id: 'UE_C', cell: { row: r + 1, col: 1 }, label_text: '　C. 協調/速度（滿分 6）：', control: { datatype: 'label', format: 'formula', formula: sum(parts.C) } },
      { id: 'UE_TOTAL', cell: { row: r + 2, col: 0 }, label_text: 'FMA-UE 總分（滿分 66）：', control: { datatype: 'label', format: 'formula', formula: '{UE_A} + {UE_B} + {UE_H} + {UE_C}' } });
    areas.push(table('T_UE', 'FMA 上肢動作', 'ot', rows, controls));
  }
  // 職能：Fugl-Meyer 感覺（滿分 44）
  {
    const rows = ['6'], controls = [head('Fugl-Meyer Assessment 感覺 (FMA Sensation)', { row: 0, col: 0 })], all = [];
    for (const [group, count] of FMA_SEN) {
      rows.push('6');
      controls.push(head(group, { row: rows.length - 1, col: 0 }));
      for (let k = 1; k <= count; k++) {
        rows.push('4,2');
        const id = nid('SEN');
        all.push(id);
        controls.push(head(`${group} 部位 ${k}：`, { row: rows.length - 1, col: 0 }), { id, cell: { row: rows.length - 1, col: 1 }, control: { datatype: 'radiobutton', row: 3, options: ['0', '1', '2'] } });
      }
    }
    rows.push('6');
    controls.push({ id: 'SEN_TOTAL', cell: { row: rows.length - 1, col: 0 }, label_text: 'FMA 感覺總分（滿分 44）：', control: { datatype: 'label', format: 'formula', formula: sum(all) } });
    areas.push(table('T_SEN', 'FMA 感覺', 'ot', rows, controls));
  }
  // 語言：CCAT（九項各 1–12 分；第十項整體障礙程度）
  {
    const ids = CCAT.map((x, i) => `CC${i + 1}`);
    const tested = sum(ids, id => `IF({${id}} > 0, 1, 0)`);
    areas.push(table('T_CCAT', '簡明失語症測驗', 'st', ['6', ...CCAT.map(() => '2,2,2'), '2,2,2', '3,3'], [
      { cell: { row: 0, col: 0 }, label_text: '簡明失語症測驗 (CCAT)　施測語言：', control: { datatype: 'checkbox', row: 4, options: ['國語', '閩南語', '客家語', '其他'] } },
      ...CCAT.flatMap((name, i) => [
        head(`${name}：`, { row: i + 1, col: 0 }),
        { id: ids[i], cell: { row: i + 1, col: 1 }, label_text: '　分數 (1–12)：', control: { datatype: 'numberbox', minval: 1, maxval: 12 } },
        ...naPair({ row: i + 1, col: 2 })]),
      head('十、整體障礙程度：', { row: CCAT.length + 1, col: 0 }),
      { cell: { row: CCAT.length + 1, col: 1 }, label_text: '　', control: { datatype: 'selection', options: ['正常範圍', '輕度障礙', '中度障礙', '中重度障礙', '重度障礙', '極重度障礙'] } },
      ...naPair({ row: CCAT.length + 1, col: 2 }),
      { id: 'CC_TOTAL', cell: { row: CCAT.length + 2, col: 0 }, label_text: 'CCAT 總分：', control: { datatype: 'label', format: 'formula', formula: sum(ids) } },
      { id: 'CC_MEAN', cell: { row: CCAT.length + 2, col: 1 }, label_text: '　平均：', control: { datatype: 'label', format: 'formula', formula: `IF(${tested} > 0, ROUND({CC_TOTAL} / (${tested}), 2), "")` } }]));
  }
  // 吞嚥：FOIS（文字區塊掛進頁籤頁）
  areas.push({ id: 'FOIS', title: '由口進食功能量表 (FOIS)', visible_title: true, mount: { tab: '{TAB}', page: '語言／吞嚥' }, controls: [
    { id: 'FOIS_LV', control: { datatype: 'radiobutton', row: 1, options: [...[1, 2, 3, 4, 5, 6, 7].map(n => `LEVEL ${n}`), { value: `${NA} (X)`, further: ['{FOIS_R}'] }] } },
    { id: 'FOIS_R', label_text: '原因：', control: { datatype: 'textbox' } }] });

  // 右欄：HIS 文字預覽（4/12、捲動時固定；不回傳文字、不綁字典）
  areas.push({ id: 'PREVIEW', title: 'HIS 文字預覽（即時）', visible_title: true, return_text: false, layout: { row: 'r1', span: 4, sticky: true }, controls: [
    { id: 'PV', control: { datatype: 'textarea' } },
    { id: 'PV_BTN', control: { datatype: 'action', action_name: '更新預覽', action_script: 'TEXTPREVIEW({PV}, "auto")' } }] });

  return { create: { name: '復健科 PAC 治療師評估（每三週時程版）', dept_no: 'TEST0' }, areas };
}

// 區塊骨架：類型、回傳文字、掛載到哪一頁、並排設定、頁籤頁代號（itemid 換成區塊在表單中的順序）
function skeleton(form) {
  const areas = form.filter(a => a.itemtype !== 'javascript' && a.itemtype !== 'iot');
  const order = new Map(areas.map((a, i) => [String(a.itemid), i]));
  return areas.map(a => ({
    itemtype: a.itemtype, gettext: a.gettext,
    ...(a.mount && { mount: { tab: order.get(String(a.mount.tab)), page: a.mount.page } }),
    ...(a.layout && { layout: a.layout }),
    ...(/^tab[12]$/.test(a.itemtype) && { pages: a.item.map(p => [p.pageid, p.datatitle]) })
  }));
}
const controlsOf = form => { const all = []; const walk = n => { if (!n || typeof n !== 'object') return; if (n.datatype && n.itemid !== undefined) all.push(n); (n.item || []).forEach(walk); }; form.forEach(walk); return all; };

test('驗收：form_build 建出復健科 PAC 表單（mount、layout、pageid、TEXTPREVIEW），form_validate 沒有錯誤', async () => {
  const spec = pacSpec();
  const r = t.form_build(spec);
  assert.equal(r.validate.valid, true, JSON.stringify(r.validate.errors, null, 1));
  assert.deepEqual(r.validate.errors, []);
  const form = out(r.draft_id);
  const tab = String(r.mapping.TAB);

  // 區塊骨架與平台格式
  const sk = skeleton(form);
  assert.deepEqual(sk, [
    { itemtype: 'form', gettext: true },
    { itemtype: 'tab2', gettext: true, layout: { row: 'r1', span: 8 }, pages: [['pt', '物理／平衡與心肺'], ['ot', '職能／感覺動作'], ['st', '語言／吞嚥']] },
    { itemtype: 'formtable', gettext: true, mount: { tab: 1, page: 'pt' } },
    { itemtype: 'formtable', gettext: true, mount: { tab: 1, page: 'pt' } },
    { itemtype: 'formtable', gettext: true, mount: { tab: 1, page: 'pt' } },
    { itemtype: 'formtable', gettext: true, mount: { tab: 1, page: 'ot' } },
    { itemtype: 'formtable', gettext: true, mount: { tab: 1, page: 'ot' } },
    { itemtype: 'formtable', gettext: true, mount: { tab: 1, page: 'st' } },
    { itemtype: 'form', gettext: true, mount: { tab: 1, page: 'st' } },
    { itemtype: 'form', gettext: false, layout: { row: 'r1', span: 4, sticky: true } }
  ]);
  assert.deepEqual(form[2].mount, { tab, page: 'pt' }, 'mount.tab 是字串 itemid（同編輯器）');
  assert.ok(form[1].item.every(p => p.item.length === 0), '頁籤頁本身是空的，量表都是掛進來的區塊');

  // TEXTPREVIEW：目標是純數字的 itemid，段落輸入框不綁字典
  const all = controlsOf(form);
  const btn = all.find(c => c.datatype === 'action');
  assert.equal(btn.actionScript, `TEXTPREVIEW(${r.mapping.PV}, "auto")`);
  const pv = all.find(c => Number(c.itemid) === r.mapping.PV);
  assert.equal(pv.datatype, 'textarea');
  assert.equal(pv.dicrole, 'nohis');

  // 計算式：穩定 ID 換成 A<itemid>
  const total = all.find(c => Number(c.itemid) === r.mapping.BBS_TOTAL);
  assert.equal(total.formula.split(' + ').length, 14);
  assert.ok(total.formula.startsWith(`IF(A${r.mapping.BBS1} = "", 0, LEFT(A${r.mapping.BBS1}, 1) * 1)`));
  const risk = all.find(c => Number(c.itemid) === r.mapping.BBS_RISK);
  assert.equal(risk.formula, `IF(A${r.mapping.BBS_TOTAL} <= 20, "高跌倒風險", IF(A${r.mapping.BBS_TOTAL} <= 40, "中度跌倒風險", "低跌倒風險"))`);
  assert.deepEqual(t.formula_check({ kind: 'formula', text: total.formula, draft_id: r.draft_id }).errors, []);
  // 試算：5 公尺走 10 秒 → 0.5 m/s（BBS 的 LEFT() 不支援離線試算，交給 runtime 預覽）
  const speed = all.find(c => Number(c.itemid) === r.mapping.W5US);
  const calc = t.formula_check({ kind: 'formula', text: speed.formula, draft_id: r.draft_id, samples: [{ values: { [`A${r.mapping.W5U}`]: 10 }, expect: 0.5 }] });
  assert.deepEqual(calc.errors, []);
  assert.equal(calc.samples[0].value, 0.5);
  // 「無法施測」勾選後才出現原因欄（further 指到原因欄）
  const fois = all.find(c => Number(c.itemid) === r.mapping.FOIS_LV);
  assert.equal(fois.option[fois.option.length - 1].further, String(r.mapping.FOIS_R));

  // 警告：平台版本、重新編號、TEXTPREVIEW 部署；沒有空白格子、沒有 AI 資料流
  const w = codes(r.validate.warnings);
  for (const c of ['W_LAYOUT_RUNTIME', 'W_RENUMBER_MACRO', 'W_TEXTPREVIEW_NEEDS_DEPLOY']) assert.ok(w.includes(c), c);
  for (const c of ['W_EMPTY_AREA', 'W_AI_DATAFLOW', 'W_TEXTPREVIEW_AREA', 'W_TEXTPREVIEW_DICT']) assert.equal(w.includes(c), false, c);
  assert.equal(validate.layoutFindings(store.loadDraft(r.draft_id)).findings.length, 0);

  // tree：三頁各自列出掛進來的量表
  const tree = t.form_preview({ draft_id: r.draft_id }).content;
  assert.match(tree, /頁籤「物理／平衡與心肺」\(pageid pt\)：（空白）\n.*↳ 這一頁另放入：區塊 #\d+ 固定表格「Berg Balance Scale」、區塊 #\d+ 固定表格「5 公尺行走測試」、區塊 #\d+ 固定表格「6 分鐘行走測試」/);
  assert.match(tree, /頁籤「語言／吞嚥」\(pageid st\)：（空白）\n.*固定表格「簡明失語症測驗」、區塊 #\d+ 文字「由口進食功能量表 \(FOIS\)」/);

  // 改版：把輸出當成原表單載入，排版屬性與 pageid 原樣保留
  fs.writeFileSync(path.join(ws, 'pac.json'), JSON.stringify(form));
  const re = t.form_import({ source_path: 'pac.json', name: '復健科 PAC 改版', dept_no: 'TEST0' }).draft_id;
  assert.deepEqual(skeleton(out(re)), sk);
  assert.equal(t.form_validate({ draft_id: re }).valid, true);

  // 平台的驗收樣本在旁邊時（開發機的 sibling checkout）比對區塊骨架；沒有就略過
  const fixture = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../strucmed/tests/web-js/fixtures/pac-rehab-form.mjs');
  if (fs.existsSync(fixture) && fs.readFileSync(fixture, 'utf8').includes('mount')) {
    const { buildPacRehabForm } = await import(pathToFileURL(fixture).href);
    const platform = buildPacRehabForm();
    assert.deepEqual(sk, skeleton(platform.form), '區塊骨架與平台 pac-rehab-form.mjs 相同');
    // 平台樣本本身也要通過本工具的排版檢查（同一組規則）
    fs.writeFileSync(path.join(ws, 'platform-pac.json'), JSON.stringify(platform.form));
    const pd = t.form_import({ source_path: 'platform-pac.json', name: '平台 PAC 樣本', dept_no: 'TEST0' }).draft_id;
    const pv2 = t.form_validate({ draft_id: pd });
    assert.equal([...pv2.errors, ...pv2.warnings].some(x => /^E_(MOUNT|LAYOUT|TEXTPREVIEW)/.test(x.code)), false, JSON.stringify(pv2.warnings.filter(x => /^E_/.test(x.code))));
  }
});
