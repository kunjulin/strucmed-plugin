// 巨集寫入目標（LLMQUERY／LLMvision／VOICETOTEXT／MACRO／SETVALUEBYID 的第一個參數）：runtime 會先以 Calx 求值，
// 寫成 A10 得到的是欄位 #10 的內容、不是 itemid，回覆寫不到。form_build 的 {C3} 在目標位置自動換成數字，lint 對 A<n> 回 E_MACRO_TARGET_REF。
// 同一檔另測 2026-12 急診檢傷表單回顧的幾項：警告合併、W_PROMPT_INPUT_LARGE、W_MACRO_DUPLICATE_STEPS、form_export 輸出到工作目錄外。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let ws, other, t, lintMacro;

before(async () => {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'strucmed-target-'));
  other = fs.mkdtempSync(path.join(os.tmpdir(), 'strucmed-target-out-'));
  process.env.STRUCMED_WORKSPACE = ws;
  process.env.STRUCMED_RUNTIME_WEB_CACHE = 'none';
  t = Object.fromEntries((await import('../src/tools.mjs')).TOOLS.map(x => [x.name, x.handler]));
  ({ lintMacro } = await import('../src/scriptlint.mjs'));
});
after(() => { fs.rmSync(ws, { recursive: true, force: true }); fs.rmSync(other, { recursive: true, force: true }); });

const codes = list => list.map(f => f.code);

test('lint：目標寫成 A<n> 回 E_MACRO_TARGET_REF（LLMQUERY、LLMvision、VOICETOTEXT、MACRO、SETVALUEBYID），寫數字沒有', () => {
  for (const s of ['LLMQUERY(A3, "只根據下列內容摘要，只提供答案：", "nemotron35")', 'LLMvision(A3, "只描述影像", "gemma3_12b")',
    "VOICETOTEXT(A3, 'ASUS')", 'MACRO(A3, 1 + 1)', 'SETVALUEBYID(A3, "已判讀")']) {
    const r = lintMacro(s);
    assert.ok(codes(r.findings).includes('E_MACRO_TARGET_REF'), `${s} → ${JSON.stringify(r.findings)}`);
    assert.ok(!codes(r.findings).includes('W_MACRO_TARGET_DYNAMIC'), s);
  }
  for (const s of ['LLMQUERY(3, "只根據下列內容摘要，只提供答案：", "nemotron35")', "VOICETOTEXT(3, 'ASUS')", 'MACRO(3, 1 + 1)', 'SETVALUEBYID(3, "已判讀")']) {
    assert.ok(!codes(lintMacro(s).findings).includes('E_MACRO_TARGET_REF'), s);
  }
  // 運算式（不是單一欄位）維持原本的 W_MACRO_TARGET_DYNAMIC
  assert.ok(codes(lintMacro('LLMQUERY(IF(1 > 0, 3, 4), "x", "nemotron35")').findings).includes('W_MACRO_TARGET_DYNAMIC'));
});

test('lint：LLMQUERY 第 4 個參數 temp（0～1，平台 20261209）', () => {
  const P = '"只根據下列內容摘要，只提供答案："';
  const of = s => codes(lintMacro(s).findings);
  // 沒寫：沒有任何 temp 的提醒
  for (const c of of(`LLMQUERY(3, ${P}, "nemotron35")`)) assert.ok(!/^W_LLM_TEMP/.test(c), c);
  // 有寫：提醒平台版本；範圍內的數字、欄位參照不另外提醒
  for (const v of ['0.1', '0', '1', '"0.2"', 'A5']) {
    const c = of(`LLMQUERY(3, ${P}, "tnemotron35", ${v})`);
    assert.ok(c.includes('W_LLM_TEMP_PLATFORM'), v);
    assert.ok(!c.includes('W_LLM_TEMP_RANGE'), v);
    assert.ok(!c.includes('E_MACRO_SYNTAX'), v);
  }
  // 超出範圍、不是數字、空字串
  for (const v of ['1.5', '-0.1', '"low"', '""']) assert.ok(of(`LLMQUERY(3, ${P}, "tnemotron35", ${v})`).includes('W_LLM_TEMP_RANGE'), v);
  // 模型照樣檢查（第 3 個參數不因為多了 temp 而跳過）
  assert.ok(of(`LLMQUERY(3, ${P}, "nosuchmodel", 0.1)`).includes('E_LLM_MODEL_UNKNOWN'));
  // 超過 4 個參數
  assert.ok(of(`LLMQUERY(3, ${P}, "nemotron35", 0.1, 5)`).includes('E_MACRO_SYNTAX'));
});

// 逐字稿 → 擷取 → 檢傷；兩顆按鈕共用 3 個步驟
const PROMPT = id => `IF(LEN({${id}}) < 5, "not available", CONCATENATE("只根據下列逐字稿擷取，只提供答案：", {${id}}))`;
const SPEC = name => ({
  create: { name, dept_no: 'TEST0' },
  areas: [{ id: 'A1', title: '檢傷', controls: [
    { id: 'H1', label_text: '門診', control: { datatype: 'label', format: 'hisquery', hisquery: 'OPDDATA.InDays(90).GetAllString()' } },
    { id: 'H2', label_text: '急診', control: { datatype: 'label', format: 'hisquery', hisquery: 'ERDDATA.InDays(90).GetAllString()' } },
    { id: 'H3', label_text: '檢驗', control: { datatype: 'label', format: 'hisquery', hisquery: 'LABDATA.InDays(90).GetAllString()' } },
    { id: 'V0', label_text: '逐字稿', control: { datatype: 'textarea' } },
    { id: 'V1', label_text: 'SBP', control: { datatype: 'textbox' } },
    { id: 'V2', label_text: 'HR', control: { datatype: 'textbox' } },
    { id: 'V3', label_text: '主訴', control: { datatype: 'textarea' } },
    { id: 'P1', label_text: '病史', control: { datatype: 'textarea' } },
    { id: 'S1', label_text: '狀態', control: { datatype: 'textbox' } },
    { id: 'B1', control: { datatype: 'action', action_name: '口述', action_id: 0, action_script:
      `VOICETOTEXT({V0}, 'ASUS'), LLMQUERY({V1}, ${PROMPT('V0')}, "nemotron35"), LLMQUERY({V2}, ${PROMPT('V0')}, "nemotron35"), LLMQUERY({V3}, ${PROMPT('V0')}, "nemotron35"), SETVALUEBYID({S1}, "已擷取")` } },
    { id: 'B2', control: { datatype: 'action', action_name: '重新擷取', action_id: 0, action_script:
      `LLMQUERY({V1}, ${PROMPT('V0')}, "nemotron35"), LLMQUERY({V2}, ${PROMPT('V0')}, "nemotron35"), LLMQUERY({V3}, ${PROMPT('V0')}, "nemotron35"), MACRO({S1}, "重新擷取")` } },
    { id: 'B3', control: { datatype: 'action', action_name: '整理病史', action_id: 0, action_script:
      'LLMQUERY({P1}, IF(LEN(CONCATENATE({H1}, {H2}, {H3})) < 10, "not available", CONCATENATE("只根據下列紀錄整理病史，只提供答案：", {H1}, {H2}, {H3})), "nemotron35")' } }
  ] }]
});

test('form_build：目標位置的 {X} 換成數字、prompt 裡的 {X} 換成 A<n>；驗證沒有目標相關的警告與錯誤', async () => {
  const r = t.form_build(SPEC('目標換數字'));
  const m = r.mapping;
  const v = r.validate;
  assert.equal(v.valid, true, JSON.stringify(v.errors));
  const all = [...v.errors, ...v.warnings].map(f => f.code);
  assert.ok(!all.includes('W_MACRO_TARGET_DYNAMIC') && !all.includes('E_MACRO_TARGET_REF'), JSON.stringify(v.warnings));
  const b1 = v.ai.filter(x => x.itemid === m.B1);
  assert.deepEqual(b1.map(x => String(x.target)), [m.V0, m.V1, m.V2, m.V3].map(String));
  assert.deepEqual(b1[1].inputs, [String(m.V0)], 'prompt 內仍是 A<n> 參照');
  const saved = JSON.stringify((await import('../src/store.mjs')).loadDraft(r.draft_id));
  assert.ok(saved.includes(`VOICETOTEXT(${m.V0}, 'ASUS')`) && saved.includes(`SETVALUEBYID(${m.S1}, `) && saved.includes(`MACRO(${m.S1}, `), '目標是數字');
  assert.ok(saved.includes(`LEN(A${m.V0})`), 'prompt 內是 A<n>');
});

test('form_validate：相同警告合併成一則（列出所有按鈕）；W_PROMPT_INPUT_LARGE；W_MACRO_DUPLICATE_STEPS', () => {
  const r = t.form_build(SPEC('合併與新提醒'));
  const m = r.mapping;
  const w = r.validate.warnings;
  const gw = w.filter(x => x.code === 'W_LLM_MODEL_GATEWAY_ONLY');
  assert.equal(gw.length, 1, JSON.stringify(gw));
  assert.deepEqual(gw[0].itemids, [m.B1, m.B2, m.B3]);
  assert.match(gw[0].message, /共 3 處/);
  const large = w.filter(x => x.code === 'W_PROMPT_INPUT_LARGE');
  assert.equal(large.length, 1, JSON.stringify(large));
  assert.equal(large[0].itemid, m.B3);
  assert.match(large[0].message, /3 個 HIS 參照/);
  const dup = w.filter(x => x.code === 'W_MACRO_DUPLICATE_STEPS');
  assert.equal(dup.length, 1, JSON.stringify(dup));
  assert.equal(dup[0].itemid, m.B2);
  assert.match(dup[0].message, new RegExp(`與 #${m.B1} 有 3 個相同`));
});

test('W_PROMPT_INPUT_LARGE：2 個來源、合計 180 天以內不提醒；單一來源超過 180 天提醒', () => {
  const ctl = (id, q) => [String(id), { itemid: id, datatype: 'label', format: 'hisquery', hisquery: q }];
  const controls = new Map([ctl(2, 'OPDDATA.InDays(90).GetAllString()'), ctl(3, 'LABDATA.InDays(90).GetAllString()'), ctl(4, 'EXAMDATA.InDays(365).GetAllString()'),
    ctl(5, 'LABDATA.InDays(365).GetLatestString()'), ['9', { itemid: 9, datatype: 'textarea' }]]);
  const run = refs => codes(lintMacro(`LLMQUERY(9, IF(LEN(${refs[0]}) < 10, "not available", CONCATENATE("只根據下列紀錄，只提供答案：", ${refs.join(', ')})), "nemotron35")`, { controls }).findings);
  assert.ok(!run(['A2', 'A3']).includes('W_PROMPT_INPUT_LARGE'));
  assert.ok(run(['A4']).includes('W_PROMPT_INPUT_LARGE'));
  assert.ok(!run(['A5']).includes('W_PROMPT_INPUT_LARGE'), 'GetLatestString 不算整段資料');
});

test('form_export：本機模式可輸出到工作目錄外已存在的資料夾（plan 列完整路徑）；相對路徑或不存在的資料夾拒絕', () => {
  const r = t.form_build(SPEC('外部輸出'));
  const p = t.form_export({ draft_id: r.draft_id, out_dir: other });
  assert.equal(p.plan.outside_workspace, true);
  assert.equal(p.plan.out_dir, other);
  assert.ok(p.plan.files.every(f => path.isAbsolute(f) && f.startsWith(other)), JSON.stringify(p.plan.files));
  const out = t.form_export({ draft_id: r.draft_id, out_dir: other, confirm_token: p.confirm_token });
  assert.ok(fs.existsSync(out.files.htm), out.files.htm);
  assert.ok(path.isAbsolute(out.files.htm));
  assert.throws(() => t.form_export({ draft_id: r.draft_id, out_dir: path.relative(ws, other) }), /絕對路徑/);
  assert.throws(() => t.form_export({ draft_id: r.draft_id, out_dir: path.join(other, 'nope') }), /已存在的資料夾/);
  // 工作目錄內照舊是相對路徑
  const p2 = t.form_export({ draft_id: r.draft_id });
  assert.ok(!p2.plan.outside_workspace && p2.plan.files.every(f => !path.isAbsolute(f)));
});
