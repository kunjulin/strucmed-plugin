// 巨集步驟 AIRESULT(id)：病人最近一次 AI 推論結果（平台 TempHtml.js 20261216c，kunjulin/strucmed#344；
// 平台 docs/gitbook/api-v2/records/ai-result.md）。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let ws, t, store, model, lint;

before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'strucmed-airesult-'));
  process.env.STRUCMED_WORKSPACE = ws;
  process.env.STRUCMED_RUNTIME_WEB_CACHE = 'none';
  t = Object.fromEntries((await import('../src/tools.mjs')).TOOLS.map(x => [x.name, x.handler]));
  store = await import('../src/store.mjs');
  model = await import('../src/model.mjs');
  lint = await import('../src/scriptlint.mjs');
});
after(() => fs.rmSync(ws, { recursive: true, force: true }));

const out = id => model.toFormJson(store.loadDraft(id), 'test');
const codes = list => list.map(x => x.code);

function draft(name, options) {
  const r = t.form_create({ name, dept_no: 'TEST0', ...(options && { options }) });
  const a = t.form_add_area({ draft_id: r.draft_id }).area_itemid;
  const add = (label_text, control) => t.form_add_control({ draft_id: r.draft_id, area_itemid: a, label_text, control });
  const ta = add('AI 結果：', { datatype: 'textarea' }).itemid;
  const sum = add('摘要：', { datatype: 'textarea' }).itemid;
  const num = add('分數：', { datatype: 'numberbox' }).itemid;
  return { ...r, a, add, ta, sum, num };
}

test('formula_check：AIRESULT(id) 只能是巨集步驟，id 直接寫數字；AIRESULT("") 提醒讀不到結果', () => {
  const d = draft('AIRESULT 檢查');
  const chk = (text, kind = 'macro') => t.formula_check({ kind, text, draft_id: d.draft_id });
  const errs = r => codes(r.errors);
  const warns = r => codes(r.warnings);
  for (const ok of [`AIRESULT(${d.ta})`, 'AIRESULT("")', `AIRESULT('')`]) {
    const r = chk(ok);
    assert.deepEqual(errs(r), [], ok + JSON.stringify(r.errors));
    assert.ok(warns(r).includes('W_AIRESULT_NEEDS_DEPLOY'), ok);
    assert.equal(warns(r).includes('W_AIRESULT_NO_TARGET'), ok.includes("''") || ok.includes('""'), ok);
  }
  assert.deepEqual(errs(chk(`AIRESULT(A${d.ta})`)), ['E_MACRO_TARGET_REF']);
  assert.deepEqual(errs(chk('AIRESULT(99)')), ['E_REF_BROKEN']);
  assert.deepEqual(errs(chk(`AIRESULT(${d.num})`)), ['E_MACRO_TARGET_TYPE']);
  assert.deepEqual(errs(chk('AIRESULT()')), ['E_MACRO_SYNTAX']);
  assert.deepEqual(errs(chk(`AIRESULT(${d.ta}, "P1")`)), ['E_MACRO_SYNTAX'], '不能指定病歷號');
  assert.deepEqual(errs(chk('AIRESULT')), ['E_MACRO_SYNTAX']);
  // 計算式不能用；大小寫不對不是這個指令
  assert.deepEqual(errs(chk(`AIRESULT(${d.ta})`, 'formula')), ['E_MACRO_STEP_POSITION']);
  assert.deepEqual(errs(chk(`airesult(${d.ta})`)), ['E_MACRO_STEP_CASE']);
});

test('AIRESULT 接 LLMQUERY：目標算進參照、列入 AI 資料流；部署後以 policy 關閉警告', () => {
  const script = `AIRESULT(12), LLMQUERY(13, CONCATENATE("請摘要：", A12), "nemotron35")`;
  const ctx = { policy: { runtime_ai_result: true } };
  const r = lint.lintMacro(script, ctx);
  assert.deepEqual(codes(r.findings).filter(c => c.startsWith('E_')), []);
  assert.equal(codes(r.findings).includes('W_AIRESULT_NEEDS_DEPLOY'), false);
  assert.deepEqual(r.steps.map(s => s.kind), ['AIRESULT', 'LLMQUERY']);
  assert.deepEqual(r.targets, ['12', '13']);
  const ar = r.ai.find(x => x.kind === 'AIRESULT');
  assert.equal(ar.target, '12');
  assert.match(ar.provider, /LatestAIResult/);
});

test('form_build：{C3} 在 AIRESULT 目標換成數字；validate 回 W_AIRESULT_DATAFLOW，只有 AIRESULT 時不回 W_AI_DATAFLOW', () => {
  const r = t.form_build({ create: { name: 'AI 結果', dept_no: 'TEST0' }, areas: [{ controls: [
    { id: 'AR', label_text: 'AI 結果', control: { datatype: 'textarea' } },
    { id: 'BT', control: { datatype: 'action', action_name: '帶回 AI 結果', action_script: 'AIRESULT({AR})' } }] }] });
  const ar = r.mapping.AR;
  const btn = out(r.draft_id)[0].item.find(n => n.datatype === 'action');
  assert.equal(btn.actionScript, `AIRESULT(${ar})`);
  assert.equal(r.validate.valid, true, JSON.stringify(r.validate.errors));
  const w = codes(r.validate.warnings);
  assert.ok(w.includes('W_AIRESULT_DATAFLOW'));
  assert.ok(w.includes('W_AIRESULT_NEEDS_DEPLOY'));
  assert.equal(w.includes('W_AI_DATAFLOW'), false, 'AIRESULT 不送表單內容給 LLM');
  assert.throws(() => t.form_remove_control({ draft_id: r.draft_id, itemid: ar }), e => e.code === 'E_REF_BROKEN');
});

test('非病人表單：AIRESULT 回 E_NOPATIENT_AIRESULT；提示詞文字裡提到不算', () => {
  const d = draft('教案 AI', { no_patient: true });
  const btn = d.add('', { datatype: 'action', action_name: '帶回', action_script: `AIRESULT(${d.ta})` }).itemid;
  const v = t.form_validate({ draft_id: d.draft_id });
  assert.equal(v.valid, false);
  assert.deepEqual(v.errors.filter(e => e.code === 'E_NOPATIENT_AIRESULT').map(e => e.itemid), [btn]);
  const { confirm_token } = t.form_remove_control({ draft_id: d.draft_id, itemid: btn });
  t.form_remove_control({ draft_id: d.draft_id, itemid: btn, confirm_token });
  d.add('', { datatype: 'action', action_name: '說明', action_script: `MACRO(${d.sum}, "本表單不使用 AIRESULT(")` });
  const v2 = t.form_validate({ draft_id: d.draft_id });
  assert.equal(v2.errors.some(e => e.code === "E_NOPATIENT_AIRESULT"), false, JSON.stringify(v2.errors));
});
