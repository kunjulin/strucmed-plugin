// 子表單綁定（段落輸入框「指定子表單」：fromTemplate／fromTemplateID）：node --test test/subform.test.mjs
// 對照平台 web/js/scripts.js:3359-3370（綁子表單必須設字典）、TempHtml.js:4201-4222（雙擊開子表單、子表單內不能再開）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let ws, t, TOOL_DEFS, store, model, exp;
const errOf = fn => { try { fn(); } catch (e) { return e; } assert.fail('應該拋錯'); };
const DICT = { name: '子表單-跌倒評估', comment: '母表單段落：雙擊開跌倒評估子表單' };

before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'strucmed-subform-'));
  process.env.STRUCMED_WORKSPACE = ws;
  const flagsFile = path.join(ws, 'flags.json');
  fs.writeFileSync(flagsFile, JSON.stringify({}));
  process.env.STRUCMED_FLAGS = flagsFile;
  TOOL_DEFS = (await import('../src/tools.mjs')).TOOLS;
  t = Object.fromEntries(TOOL_DEFS.map(x => [x.name, x.handler]));
  store = await import('../src/store.mjs');
  model = await import('../src/model.mjs');
  exp = await import('../src/export.mjs');
});
after(() => { delete process.env.STRUCMED_FLAGS; fs.rmSync(ws, { recursive: true, force: true }); });

function parent() {
  const { draft_id } = t.form_create({ name: '入院評估（母表單）', dept_no: 'TEST0' });
  const a1 = t.form_add_area({ draft_id, title: '評估' }).area_itemid;
  return { draft_id, a1 };
}
const nodeOf = (draft_id, itemid) => {
  let hit = null;
  for (const a of model.toFormJson(store.loadDraft(draft_id), 'test')) {
    const visit = n => { if (!n || typeof n !== 'object') return; if (String(n.itemid) === String(itemid) && n.datatype) hit = n; (n.item || []).forEach(visit); };
    visit(a);
  }
  return hit;
};
const codes = r => [...r.errors, ...r.warnings].map(f => f.code);

test('form_add_control：from_template_id＋字典 → fromTemplate true、fromTemplateID；一般段落維持 false／空白', () => {
  const { draft_id, a1 } = parent();
  const r = t.form_add_control({ draft_id, area_itemid: a1, label_text: '跌倒評估：', control: { datatype: 'textarea', from_template_id: 'T-123', dictionary: DICT } });
  assert.deepEqual(r.subform, { template_id: 'T-123' });
  const n = nodeOf(draft_id, r.itemid);
  assert.equal(n.fromTemplate, true);
  assert.equal(n.fromTemplateID, 'T-123');
  const plain = t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea' } });
  assert.equal(plain.subform, undefined);
  const p = nodeOf(draft_id, plain.itemid);
  assert.equal(p.fromTemplate, false);
  assert.equal(p.fromTemplateID, '');
});

test('from_template:true 不給 ID ＝ 雙擊時從清單選', () => {
  const { draft_id, a1 } = parent();
  const r = t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea', from_template: true, dictionary: DICT } });
  assert.deepEqual(r.subform, { template_id: null });
  const n = nodeOf(draft_id, r.itemid);
  assert.equal(n.fromTemplate, true);
  assert.equal(n.fromTemplateID, '');
});

test('拒絕：沒有字典、非 textarea、ID 格式錯、動態表格；拒絕時 draft 不變', () => {
  const { draft_id, a1 } = parent();
  const before = store.loadDraft(draft_id).nextItemId;
  assert.match(errOf(() => t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea', from_template_id: 'T-1' } })).message, /必須綁字典/);
  assert.equal(errOf(() => t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textbox', from_template_id: 'T-1', dictionary: DICT } })).code, 'E_INVALID_INPUT');
  assert.match(errOf(() => t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea', from_template_id: '../etc', dictionary: DICT } })).message, /格式不正確/);
  assert.match(errOf(() => t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea', from_template: false, from_template_id: 'T-1', dictionary: DICT } })).message, /解除子表單綁定/);
  const tb = t.form_add_area({ draft_id, type: 'table1', titles: ['項目'] }).area_itemid;
  const e = errOf(() => t.form_add_control({ draft_id, area_itemid: tb, cell: { index: 0 }, control: { datatype: 'textarea', from_template_id: 'T-1', dictionary: DICT } }));
  assert.equal(e.code, 'E_UNSUPPORTED_DATATYPE');
  assert.match(e.message, /動態表格/);
  assert.equal(store.loadDraft(draft_id).nextItemId, before + 1, '只有表格區塊占用 itemid');
});

test('form_update_control：綁定、改 ID、解除；沒字典時不能綁；解除字典時擋', () => {
  const { draft_id, a1 } = parent();
  const id = t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea' } }).itemid;
  assert.match(errOf(() => t.form_update_control({ draft_id, itemid: id, changes: { from_template_id: 'T-9' } })).message, /必須綁字典/);
  assert.equal(nodeOf(draft_id, id).fromTemplate, false, '拒絕時不寫入');
  const r = t.form_update_control({ draft_id, itemid: id, changes: { from_template_id: 'T-9', dictionary: DICT } });
  assert.deepEqual(r.subform, { template_id: 'T-9' });
  assert.ok(store.loadDraft(draft_id).touchedFields[id].includes('subform'));
  t.form_update_control({ draft_id, itemid: id, changes: { from_template_id: 'T-10' } });
  assert.equal(nodeOf(draft_id, id).fromTemplateID, 'T-10');
  assert.match(errOf(() => t.form_update_control({ draft_id, itemid: id, changes: { dictionary: {} } })).message, /必須綁字典/);
  t.form_update_control({ draft_id, itemid: id, changes: { from_template: false } });
  const n = nodeOf(draft_id, id);
  assert.equal(n.fromTemplate, false);
  assert.equal(n.fromTemplateID, '');
  const lab = t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'label' } }).itemid;
  assert.match(errOf(() => t.form_update_control({ draft_id, itemid: lab, changes: { from_template: true } })).message, /只適用段落輸入框/);
});

test('form_validate：W_SUBFORM_BINDING 列出綁定；字典被拿掉 → E_SUBFORM_DICT；綁到自己 → E_SUBFORM_SELF', () => {
  const { draft_id, a1 } = parent();
  const id = t.form_add_control({ draft_id, area_itemid: a1, control: { datatype: 'textarea', from_template_id: 'T-5', dictionary: DICT } }).itemid;
  let v = t.form_validate({ draft_id });
  assert.ok(codes(v).includes('W_SUBFORM_BINDING'));
  assert.match(v.warnings.find(w => w.code === 'W_SUBFORM_BINDING').message, new RegExp(`#${id}→T-5`));
  assert.ok(!codes(v).some(c => c.startsWith('E_SUBFORM')));
  // 直接改 draft 模擬：字典被清掉、綁到自己
  const d = store.loadDraft(draft_id);
  const walkNodes = (arr, f) => arr.forEach(n => { if (n && typeof n === 'object') { f(n); for (const k of ['item', 'items']) if (Array.isArray(n[k])) walkNodes(n[k], f); } });
  walkNodes(d.areas.flatMap(a => [a, ...(a.items || [])]), n => { if (String(n.itemid) === String(id)) { n.dictionary = ''; n.dicid = ''; } });
  d.published = { templateID: 'T-5' };
  store.saveDraft(d);
  v = t.form_validate({ draft_id });
  assert.ok(v.errors.some(e => e.code === 'E_SUBFORM_DICT'));
  assert.ok(v.errors.some(e => e.code === 'E_SUBFORM_SELF'));
});

test('form_fields 與 manifest 列出子表單綁定', () => {
  const { draft_id, a1 } = parent();
  const id = t.form_add_control({ draft_id, area_itemid: a1, label_text: '跌倒評估：', control: { datatype: 'textarea', from_template_id: 'T-77', dictionary: DICT } }).itemid;
  const f = t.form_fields({ draft_id }).fields.find(x => x.itemid === id);
  assert.deepEqual(f.subform, { template_id: 'T-77' });
  assert.match(f.derived.func, /子表單段落/);
  const sec = exp.subformSection(store.loadDraft(draft_id));
  assert.match(sec, /## 子表單綁定（1 個段落）/);
  assert.match(sec, new RegExp(`\\| #${id} \\| T-77 \\| 子表單-跌倒評估`));
});

test('form_build：子表單段落沒字典時一個都不建（預檢）；有字典時正常建', () => {
  const e = errOf(() => t.form_build({ create: { name: 'x', dept_no: 'TEST0' }, areas: [{ title: 'a', controls: [{ control: { datatype: 'textarea', from_template_id: 'T-1' } }] }] }));
  assert.match(e.message, /必須綁字典/);
  const r = t.form_build({ create: { name: '母表單', dept_no: 'TEST0' }, areas: [{ id: 'A1', title: 'a', controls: [{ id: 'C1', label_text: '子表單：', control: { datatype: 'textarea', from_template_id: 'T-2', dictionary: DICT } }] }] });
  const itemid = r.mapping.C1;
  assert.equal(nodeOf(r.draft_id, itemid).fromTemplateID, 'T-2');
});

test('schema：form_add_control 與 form_update_control 列出 from_template／from_template_id', () => {
  const add = TOOL_DEFS.find(x => x.name === 'form_add_control');
  const upd = TOOL_DEFS.find(x => x.name === 'form_update_control');
  for (const k of ['from_template', 'from_template_id']) {
    assert.ok(add.inputSchema.properties.control.properties[k], `form_add_control.control.${k}`);
    assert.ok(upd.inputSchema.properties.changes.properties[k], `form_update_control.changes.${k}`);
  }
  assert.match(add.description, /from_template_id 綁定子表單/);
});
