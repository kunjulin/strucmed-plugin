#!/usr/bin/env node
// strucmed-mcp — offline MCP server (zero dependencies).
// Transport: stdio by default (JSON-RPC 2.0, one message per line on stdin/stdout); with STRUCMED_HTTP_PORT set,
// Streamable HTTP instead (http.mjs: POST <path> → JSON response) for server-side agent platforms.
// Security posture :
//   - offline by default: no network access, no credentials. Online tools (online-tools.mjs) exist only when a
//     strucmed site is available (site.mjs: 院內／院外自動判斷, or STRUCMED_ONLINE_BASE_URL); login goes through the
//     system browser (the HIS password never reaches this process), never through tool args
//   - writes only under <workspace>/.strucmed and <workspace>/output
//   - stdout carries protocol messages only; diagnostics go to stderr
//   - HTTP mode runs offline unless STRUCMED_SITE says otherwise: the browser login and the write-confirmation page
//     call back to 127.0.0.1 of the machine running this process, which a remote user's browser cannot reach
import readline from 'node:readline';
import { httpConfig, startHttp } from './http.mjs';
import { CARD_TOOLS, cardsEnabled, uiMeta, listResources, readResource } from './cards.mjs';
import * as files from './files.mjs';
import { TOOLS } from './tools.mjs';
import { RUNTIME_TOOLS } from './runtime-tools.mjs';
import { ONLINE_TOOLS as ONLINE_READ_TOOLS } from './online-tools.mjs';
import { ONLINE_WRITE_TOOLS } from './online-write-tools.mjs';
import { LLMGW_TOOLS } from './llmgw-tools.mjs';
import * as llmgw from './llmgw.mjs';
import { FMAPI_TOOLS } from './fmapi-tools.mjs';
import * as fmapi from './fmapi.mjs';
const ONLINE_TOOLS = [...ONLINE_READ_TOOLS, ...ONLINE_WRITE_TOOLS];
import * as online from './online.mjs';
import * as site from './site.mjs';
import { ToolError, E } from './errors.mjs';
import { loadFlags, enabled } from './flags.mjs';
import { VERSION } from './export.mjs';
import { workspace, workspaceRoot } from './store.mjs';
import { ensurePreviewServer, stopPreviewServers } from './preview-server.mjs';

const SERVER_INFO = { name: 'strucmed-mcp', version: VERSION };
const INSTRUCTIONS =
  '產生長庚結構化病歷 2.0（StrucMed）可匯入的表單定義檔。預設離線：不連線、不處理帳密、不寫入編輯器或倉儲。' +
  '流程：dictionary_load（選用）→ form_build（批次：一次建完區塊、控制項、計算式與巨集，參照用穩定 ID {C3}，內部就是依序呼叫 form_create／form_add_area／form_add_control 再第二輪回填，' +
  '行為與警告和逐筆呼叫相同）→ form_preview → form_export（兩段式確認，plan 必須先給使用者看）。要逐筆建或建完後修補時才用 form_create／form_add_area／form_add_control／form_update_control，一輪一個呼叫。' +
  '產出的 .htm 由使用者本人在編輯器匯入並保存。' +
  '改版面不必重建：form_move_control（搬欄位，itemid 不變）、form_update_area（區塊標題；titles 改頁籤名稱＝HIS 文字鍵、增減頁籤）、form_remove_area（空區塊）、form_add_area(after_itemid)；要重建時 form_create 帶 from_draft_id，字典補述會帶過去。' +
  '未知參數一律回錯誤：說明文字用頂層 label_text、單位用 changes.unit。有預覽頁時所有審閱都在預覽頁；form_preview(html) 會自動由 MCP 啟動本機預覽伺服器並直接回傳 url 與 link（僅在 url 為 null 時才執行 open 欄位的指令）。';
const ONLINE_INSTRUCTIONS =
  ' 線上模式可用（站台自動判斷院內／院外，online_login 回應的 site 標明）：online_login（開啟瀏覽器登入頁，使用者在頁面輸入 HIS 帳密，絕不在對話中索取密碼；' +
  '回 pending 時請使用者在瀏覽器完成登入後再呼叫一次）→ online_me／online_features／online_dictionary_search／online_folder_list／online_template_get（唯讀）、' +
  'online_template_create／online_template_update（上架，兩段式，plan 是閘門 G2 定稿，核准前不得呼叫第二次）、online_dictionary_create／batch（建立時 dicComment 以字典 JSON 寫好 desc＋memo）、online_dictionary_memo_set（補述與 FHIR 對應，If-Match；體系升級沒有 tool，列入計畫的「體系升級建議」交給體系字典管理者在字典頁操作）、online_template_versions、online_me_notes_get／set（struNote 清單，set 兩段式）、online_case_workspaces／online_case_workspace_create／online_case_workspace_update（struNote 個案管理的個管計畫設定，create／update 兩段式，update 限主持人；個案清單、總覽、成員名單與病人紀錄沒有 tool，請使用者在 struNote 操作）。所有寫入的第二次呼叫都會在瀏覽器開啟寫入確認頁，使用者按「確認寫入」才寫入；回 pending 時請使用者到確認頁操作，再帶同一個 confirm_token 呼叫一次，不要替使用者確認。沒有查詢或存檔病人紀錄的 tool（平台對 strucmed-mcp 的 token 一律回 403），請使用者在編輯器或 HIS 操作。';
const LLMGW_INSTRUCTIONS =
  ' LlmGateway 已設定（LLMGW_BASE_URL／LLMGW_API_KEY）：llmgateway_models 取得模型白名單快取（之後 form_validate／formula_check 以此檢查巨集模型）；llmgateway_chat_test（flag llmChatTest）只用白名單模型試跑去識別化的 prompt。';
const onlineNames = new Set(ONLINE_TOOLS.map(t => t.name));
const llmgwNames = new Set(LLMGW_TOOLS.map(t => t.name));
const fmapiNames = new Set(FMAPI_TOOLS.map(t => t.name));
// runtime_fetch／runtime_status 會連站台（只 GET 靜態檔，不帶憑證），所以呼叫前也要先等站台偵測
const runtimeNames = new Set(RUNTIME_TOOLS.map(t => t.name));
const byName = new Map([...TOOLS, ...RUNTIME_TOOLS, ...ONLINE_TOOLS, ...LLMGW_TOOLS, ...FMAPI_TOOLS].map(t => [t.name, t]));
for (const t of byName.values()) t.inputSchema.additionalProperties = false;
// schema 外的頂層鍵回錯誤，不靜默忽略（F-39、F-02）：模型以為參數生效，工具卻什麼都沒做
function checkArgs(tool, args) {
  const allowed = Object.keys(tool.inputSchema.properties || {});
  const bad = Object.keys(args || {}).filter(k => !allowed.includes(k));
  if (!bad.length) return;
  const hints = bad.map(k => (tool.arg_hints || {})[k]).filter(Boolean);
  throw new ToolError(E.INVALID_INPUT, `${tool.name} 不接受參數 ${bad.join('、')}，這次什麼都沒有做${hints.length ? `：${hints.join('；')}` : ''}。可用的參數：${allowed.join('、') || '（無）'}`, { unknown: bad, allowed });
}
// 線上 tool 只在有可用站台（site.mjs）且 feature flag online 開啟時列出；未設定時呼叫一律 E_ONLINE_DISABLED，
// flag 關閉（feature-flags.json）時回 E_FEATURE_DISABLED。個別 tool 可再帶 flag（例如 templateUpdate）。
function listed() {
  const f = loadFlags();
  const out = [...TOOLS, ...RUNTIME_TOOLS].filter(t => !t.flag || enabled(t.flag, f));
  if (online.configured() && enabled('online', f)) out.push(...ONLINE_TOOLS.filter(t => !t.flag || enabled(t.flag, f)));
  if (llmgw.configured() && enabled('llmgateway', f)) out.push(...LLMGW_TOOLS.filter(t => !t.flag || enabled(t.flag, f)));
  if (fmapi.configured() && enabled('fmapi', f)) out.push(...FMAPI_TOOLS.filter(t => !t.flag || enabled(t.flag, f)));
  return out;
}

const log = (...a) => process.stderr.write('[strucmed-mcp] ' + a.join(' ') + '\n');

async function callTool(name, args) {
  const tool = byName.get(name);
  if (!tool) return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: { code: 'E_NOT_FOUND', message: `未知的 tool：${name}` } }) }], isError: true };
  try {
    if (onlineNames.has(name) || llmgwNames.has(name) || fmapiNames.has(name) || runtimeNames.has(name)) await site.ready();
    if (onlineNames.has(name)) {
      online.baseUrl();
      const f = loadFlags();
      if (!enabled('online', f)) throw new ToolError(E.FEATURE_DISABLED, 'feature flag online 已關閉（feature-flags.json）');
      if (tool.flag && !enabled(tool.flag, f)) throw new ToolError(E.FEATURE_DISABLED, `feature flag ${tool.flag} 未開啟（feature-flags.json）`);
    }
    if (fmapiNames.has(name)) {
      fmapi.baseUrl();
      if (!enabled('fmapi', loadFlags())) throw new ToolError(E.FEATURE_DISABLED, 'feature flag fmapi 已關閉（feature-flags.json）');
    }
    if (llmgwNames.has(name)) {
      llmgw.baseUrl();
      const f = loadFlags();
      if (!enabled('llmgateway', f)) throw new ToolError(E.FEATURE_DISABLED, 'feature flag llmgateway 已關閉（feature-flags.json）');
      if (tool.flag && !enabled(tool.flag, f)) throw new ToolError(E.FEATURE_DISABLED, `feature flag ${tool.flag} 未開啟（feature-flags.json）`);
    }
    if (tool.flag && !onlineNames.has(name) && !llmgwNames.has(name) && !enabled(tool.flag, loadFlags())) throw new ToolError(E.FEATURE_DISABLED, `feature flag ${tool.flag} 未開啟（feature-flags.json）`);
    checkArgs(tool, args);
    const data = await tool.handler(args || {});
    if (name === 'form_preview' && args && args.format === 'html' && data && data.runtime_available && process.env.STRUCMED_NO_PREVIEW_SERVER !== '1') {
      try {
        const srv = await ensurePreviewServer({ workspace: workspace().root, web: data.runtime_web, log });
        const url = `http://127.0.0.1:${srv.port}/__preview/${args.draft_id}?n=${encodeURIComponent(srv.nonce)}`;
        data.url = url;
        data.link = `[開啟表單預覽](${url})`;
        data.port = srv.port;
        data.server = srv.reused ? '沿用已在執行的伺服器' : `MCP 內建預覽伺服器（埠 ${srv.port}）`;
        if (Array.isArray(data.warnings)) {
          data.warnings = data.warnings.filter(w => !String(w).startsWith('W_PREVIEW_OTHER_HARNESS'));
        }
      } catch (e) {
        log('preview server start failed:', String(e && e.message || e));
      }
    }
    const warnings = Array.isArray(data && data.warnings) ? data.warnings : [];
    // __content：tool 要附在文字結果之後的其他 content 區塊（例如 form_export include_content 的內嵌資源），不進文字 JSON
    const extra = Array.isArray(data && data.__content) ? data.__content.filter(Boolean) : [];
    if (data && data.__content !== undefined) delete data.__content;
    const result = { content: [{ type: 'text', text: JSON.stringify({ ok: true, data, warnings }, null, 2) }, ...extra] };
    if (typeof tool.card === 'function') {
      // MCP Apps：卡片資料走 structuredContent，_meta.ui 指到卡片資源；文字結果維持不變
      const card = tool.card(data, args || {});
      if (card) { result.structuredContent = card; result._meta = uiMeta(); }
    }
    return result;
  } catch (e) {
    const error = e instanceof ToolError
      ? { code: e.code, message: e.message, details: e.details }
      : { code: 'E_INTERNAL', message: String(e && e.message || e) };
    if (!(e instanceof ToolError)) log('internal error in', name, e && e.stack);
    return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error }, null, 2) }], isError: true };
  }
}

const inflight = new Set();   // 線上 tool 與站台偵測是非同步的：結束時等它們回完再退出
const track = job => { inflight.add(job); job.finally(() => inflight.delete(job)); return job; };

// 一則 JSON-RPC 訊息 → 一則回應（通知沒有回應，回 undefined）。兩種傳輸共用。
async function respond(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;
  switch (method) {
    case 'initialize':
      // 先等站台偵測（最多約 3 秒），instructions 與 tools/list 才反映院內／院外
      if (!isRequest) return undefined;
      await site.ready();
      return { jsonrpc: '2.0', id, result: {
        protocolVersion: (params && params.protocolVersion) || '2025-06-18',
        capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false } },
        serverInfo: SERVER_INFO, instructions: INSTRUCTIONS + (online.configured() ? ONLINE_INSTRUCTIONS : '') + (llmgw.configured() ? LLMGW_INSTRUCTIONS : '') } };
    case 'ping':
      return isRequest ? { jsonrpc: '2.0', id, result: {} } : undefined;
    case 'tools/list':
      if (!isRequest) return undefined;
      await site.ready();
      return { jsonrpc: '2.0', id, result: {
        tools: listed().map(({ name, description, inputSchema }) => (CARD_TOOLS.has(name) && cardsEnabled() ? { name, description, inputSchema, _meta: uiMeta() } : { name, description, inputSchema })) } };
    case 'tools/call':
      if (!isRequest) return undefined;
      return { jsonrpc: '2.0', id, result: await callTool(params && params.name, params && params.arguments) };
    case 'resources/list':
      return isRequest ? { jsonrpc: '2.0', id, result: { resources: listResources() } } : undefined;
    case 'resources/templates/list':
      return isRequest ? { jsonrpc: '2.0', id, result: { resourceTemplates: [files.RESOURCE_TEMPLATE] } } : undefined;
    case 'resources/read': {
      if (!isRequest) return undefined;
      const found = readResource(params && params.uri) || files.readResource(params && params.uri);
      return found ? { jsonrpc: '2.0', id, result: found } : { jsonrpc: '2.0', id, error: { code: -32002, message: `Resource not found: ${params && params.uri}` } };
    }
    default:
      if (method && method.startsWith('notifications/')) return undefined;   // no response to notifications
      return isRequest ? { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } } : undefined;
  }
}

const banner = () => `v${VERSION} ready (workspace: ${workspaceRoot()}; site: ${site.describe().label}; online: ${online.configured() ? 'on' : 'off'}; llmgateway: ${llmgw.configured() ? 'on' : 'off'}; fmapi: ${fmapi.configured() ? 'on' : 'off'})`;

function startStdio() {
  const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch {
      return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    (Array.isArray(msg) ? msg : [msg]).forEach(m => track(respond(m).then(r => { if (r !== undefined) send(r); })));
  });
  const stop = () => Promise.allSettled([...inflight]).then(() => { stopPreviewServers(); return online.shutdown(); }).then(() => process.exit(0));
  rl.on('close', stop);   // 結束前關閉內建預覽伺服器並作廢 refresh token
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  site.ready().then(() => log(banner()));
}

async function startHttpMode(config) {
  if (!process.env.STRUCMED_SITE || !String(process.env.STRUCMED_SITE).trim()) process.env.STRUCMED_SITE = 'offline';
  const { server, url } = await startHttp(config, respond, { log, onRequest: track });
  const stop = () => {
    server.close();
    stopPreviewServers();
    Promise.allSettled([...inflight]).then(() => online.shutdown()).then(() => process.exit(0));
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await site.ready();
  log(`${banner()}; http: ${url}${config.token ? ' (bearer)' : ''}`);
}

let config;
try { config = httpConfig(); } catch (e) { log(String(e.message || e)); process.exit(2); }
if (config) startHttpMode(config).catch(e => { log('http listen failed:', String(e.message || e)); process.exit(2); });
else startStdio();
