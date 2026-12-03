#!/usr/bin/env node
// B2 表單 APP 產生器：從 templates/form-app/ 產生一個可建置的 app 目錄。
//   node scripts/scaffold-form-app.mjs --config <config.json> --out <dir> [--update] [--force]
// config.json：
//   { "appName": "跌倒評估 APP", "shortName": "跌倒評估", "version": "1.0.0", "slug": "fall-app",
//     "hosting": "H0" | "H2", "siteUrl": "https://<站台>"（H0 必填，nginx 代理目標；https）, "port": 8080（H0）,
//     "bind": "127.0.0.1"（H0，預設只綁本機；要給區網用才設 "0.0.0.0"）,
//     "siteBase": "/strucmed", "templates": [{ "id": "<templateID>", "name": "跌倒評估" }], "allowUserList": true,
//     "errorlog": { "enabled": true, "base": "/FM" }, "idleTimeoutMs": 1800000,
//     "llmGateway": { "clientId": "<LlmGateway 我的 APP 的 App ID>" }（H0 選填；填了 APP 才走 PKCE 取得使用者本人的 token）,
//     "panels": { "<templateID>": { "fields": { "note": 7 }, "options": {} } }（選填；src/panels/ 的面板用的欄位 itemid）,
//     "proxies": [{ "prefix": "/ext", "target": "https://<主機>/<路徑>", "allow": ["api/v1/search", "api/v1/doc/"] }]（H0 選填；額外的同源反向代理） }
// 已有 app 目錄時：
//   --update  只更新沒被手動改過的範本檔（依 .scaffold.json 的雜湊判斷），手動改過的保留並列在 kept_modified；
//             src/panels/ 內已有的檔案一律保留；app.config.json 依 config.json 重新產生。
//   --force   範本檔全部覆寫（src/panels/ 內已有的檔案仍保留）。
// 只輸出 JSON；不寫任何 token、密碼；不執行 npm。exit 0＝ok，1＝設定錯誤，2＝用法錯誤。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.resolve(HERE, '..', 'templates', 'form-app');
const MANIFEST = '.scaffold.json';
const PANELS_DIR = 'src/panels/';
const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const out = (o, code = 0) => { console.log(JSON.stringify(o, null, 2)); process.exit(code); };
const configPath = opt('--config'), outDir = opt('--out');
if (!configPath || !outDir) out({ ok: false, message: '用法：scaffold-form-app.mjs --config <config.json> --out <dir> [--update] [--force]' }, 2);

let cfg;
try { cfg = JSON.parse(fs.readFileSync(path.resolve(configPath), 'utf8')); } catch (e) { out({ ok: false, message: `config 無法讀取：${e.message}` }, 1); }
const errors = [], warnings = [];
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, name, re, max = 100) => { if (typeof v !== 'string' || !v.trim()) errors.push(`${name} 必填`); else if (v.length > max) errors.push(`${name} 超過 ${max} 字`); else if (re && !re.test(v)) errors.push(`${name} 格式不正確`); };
str(cfg.appName, 'appName', null, 60);
const slug = String(cfg.slug || '').trim() || String(cfg.appName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'form-app';
if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug)) errors.push('slug 只能是小寫英數與 -（最多 40 字）');
const version = String(cfg.version || '1.0.0');
if (!/^\d+\.\d+\.\d+([-.][A-Za-z0-9]+)*$/.test(version)) errors.push('version 需是 x.y.z');
const hosting = cfg.hosting === 'H2' ? 'H2' : 'H0';
let upstream = '';
if (hosting === 'H0') {
  try {
    const u = new URL(String(cfg.siteUrl || ''));
    if (u.protocol !== 'https:') errors.push('siteUrl 必須是 https');
    if (u.username || u.password || u.search || u.hash) errors.push('siteUrl 不可含帳密、查詢字串或 #');
    if (u.pathname !== '/' && u.pathname !== '') errors.push('siteUrl 只放根網址（不含 /strucmed 等路徑）');
    upstream = u.origin;
  } catch { errors.push('H0 需要 siteUrl（院內站台 https 根網址）'); }
}
const port = Number(cfg.port || 8080);
if (!Number.isInteger(port) || port < 1024 || port > 65535) errors.push('port 需在 1024–65535');
const bind = cfg.bind === undefined ? '127.0.0.1' : String(cfg.bind);
if (!['127.0.0.1', '0.0.0.0'].includes(bind)) errors.push('bind 只能是 127.0.0.1（預設，只給本機）或 0.0.0.0（區網內其他裝置也能連）');
else if (bind === '0.0.0.0' && hosting === 'H0') warnings.push('bind 是 0.0.0.0：區網內其他電腦可以經這個 APP 的反向代理連到院內站台，確定需要再用');
const TEMPLATE_ID = /^[A-Za-z0-9-]{1,64}$/;
const templates = Array.isArray(cfg.templates) ? cfg.templates : [];
templates.forEach((t, i) => { if (!t || !TEMPLATE_ID.test(String(t.id || ''))) errors.push(`templates[${i}].id 格式不正確`); if (!t || typeof t.name !== 'string' || !t.name.trim()) errors.push(`templates[${i}].name 必填`); });

// LlmGateway PKCE（H0）：clientId 是公開識別碼。H2 與站台同源，表單頁自己取得 token，不需要
const llmGateway = { clientId: '', authorizeUrl: '', base: '/llmgw' };
if (cfg.llmGateway !== undefined) {
  if (!isObj(cfg.llmGateway)) errors.push('llmGateway 需是物件');
  else if (hosting !== 'H0') { if (cfg.llmGateway.clientId) warnings.push('H2 與站台同源，不需要 llmGateway，已忽略'); }
  else if (cfg.llmGateway.clientId) {
    const id = String(cfg.llmGateway.clientId).trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) errors.push('llmGateway.clientId 格式不正確（LlmGateway「我的 APP」的 App ID）');
    let authorize = `${upstream}/llmgw/oauth/authorize`;
    if (cfg.llmGateway.authorizeUrl !== undefined) {
      try {
        const u = new URL(String(cfg.llmGateway.authorizeUrl));
        if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) errors.push('llmGateway.authorizeUrl 必須是 https，且不含帳密、查詢字串或 #');
        authorize = u.origin + u.pathname;
      } catch { errors.push('llmGateway.authorizeUrl 不是網址'); }
    }
    llmGateway.clientId = id;
    llmGateway.authorizeUrl = authorize;
  }
}

// 擴充面板的欄位對應：範本 ID → { fields: 名稱 → itemid, options }
const panels = {};
if (cfg.panels !== undefined) {
  if (!isObj(cfg.panels)) errors.push('panels 需是物件（範本 ID → 設定）');
  else for (const [id, p] of Object.entries(cfg.panels)) {
    if (!TEMPLATE_ID.test(id)) { errors.push(`panels 的鍵 ${id} 不是範本 ID`); continue; }
    if (!isObj(p)) { errors.push(`panels.${id} 需是物件`); continue; }
    const fields = {};
    if (p.fields !== undefined && !isObj(p.fields)) errors.push(`panels.${id}.fields 需是物件（名稱 → itemid）`);
    else for (const [name, n] of Object.entries(p.fields || {})) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name)) errors.push(`panels.${id}.fields 的名稱 ${name} 只能是英數與 _`);
      else if (!Number.isInteger(n) || n < 1) errors.push(`panels.${id}.fields.${name} 需是 itemid（正整數）`);
      else fields[name] = n;
    }
    if (p.options !== undefined && !isObj(p.options)) errors.push(`panels.${id}.options 需是物件`);
    if (!templates.some(t => t && String(t.id) === id)) warnings.push(`panels.${id} 不在 templates 內：使用者要從自訂清單開這張表單才看得到面板`);
    panels[id] = { fields, options: isObj(p.options) ? p.options : {} };
  }
}

// 額外的同源反向代理（H0）：只開放列出的路徑，其餘 404
const RESERVED = new Set(['/strucmed', '/llmgw', '/fm', '/assets', '/index.html', '/sw.js']);
const proxies = [];
if (cfg.proxies !== undefined) {
  if (!Array.isArray(cfg.proxies)) errors.push('proxies 需是陣列');
  else if (hosting !== 'H0') { if (cfg.proxies.length) errors.push('proxies 只有 H0（本機 Docker）能用：H2 沒有自己的反向代理，請改由站台提供 API'); }
  else cfg.proxies.forEach((p, i) => {
    const at = `proxies[${i}]`;
    if (!isObj(p)) { errors.push(`${at} 需是物件`); return; }
    const prefix = String(p.prefix || '');
    if (!/^\/[a-z0-9][a-z0-9-]{0,30}$/.test(prefix)) errors.push(`${at}.prefix 需是 /小寫英數與 -（單層，例如 /ext）`);
    else if (RESERVED.has(prefix.toLowerCase())) errors.push(`${at}.prefix 不可用保留的 ${prefix}`);
    else if (proxies.some(x => x.prefix === prefix)) errors.push(`${at}.prefix ${prefix} 重複`);
    let target = '', scheme = '', localHost = false;
    try {
      const u = new URL(String(p.target || ''));
      scheme = u.protocol;
      localHost = u.hostname === 'host.docker.internal';
      if (!['https:', 'http:'].includes(scheme)) errors.push(`${at}.target 需是 http 或 https`);
      else if (scheme === 'http:' && !localHost) errors.push(`${at}.target 用 http 時只能是 host.docker.internal（使用者電腦上的本機服務）：帳密與 token 會以明文傳輸，其他主機請用 https`);
      if (u.username || u.password || u.search || u.hash) errors.push(`${at}.target 不可含帳密、查詢字串或 #`);
      if (!/^[A-Za-z0-9._~\/-]*$/.test(u.pathname) || u.pathname.split('/').includes('..')) errors.push(`${at}.target 的路徑含不允許的字元`);
      target = u.origin + u.pathname.replace(/\/+$/, '');
    } catch { errors.push(`${at}.target 不是網址`); }
    const allow = Array.isArray(p.allow) ? p.allow.map(String) : [];
    if (!allow.length) errors.push(`${at}.allow 必填：列出要開放的路徑（結尾 / 表示該路徑以下全部，否則只開放那一個路徑）`);
    allow.forEach(a => { if (!/^[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*\/?$/.test(a) || a.split('/').includes('..')) errors.push(`${at}.allow 的 ${a} 格式不正確（相對路徑，不以 / 開頭）`); });
    let hostHeader = '';
    if (p.hostHeader !== undefined) { hostHeader = String(p.hostHeader); if (!/^[A-Za-z0-9.-]{1,100}(:\d{1,5})?$/.test(hostHeader)) errors.push(`${at}.hostHeader 格式不正確（主機名稱或 主機:埠）`); }
    const readTimeoutSec = p.readTimeoutSec === undefined ? 60 : Number(p.readTimeoutSec);
    if (!Number.isInteger(readTimeoutSec) || readTimeoutSec < 1 || readTimeoutSec > 600) errors.push(`${at}.readTimeoutSec 需在 1–600`);
    proxies.push({ prefix, target, allow, hostHeader, readTimeoutSec, https: scheme === 'https:', localHost });
  });
}

const SECRET = /(cgllm_[A-Za-z0-9]+|Bearer\s+\S+|password\s*[:=]|client_?secret|[A-Z][12]\d{8})/i;
if (SECRET.test(JSON.stringify(cfg))) errors.push('config 內疑似含金鑰、密碼或身分證字號，拒絕產生');
if (errors.length) out({ ok: false, errors }, 1);

const dest = path.resolve(outDir);
const force = args.includes('--force'), update = args.includes('--update');
const existing = fs.existsSync(dest) && fs.readdirSync(dest).length > 0;
if (existing && !force && !update) out({ ok: false, message: `輸出目錄已存在且不是空的：${dest}（加 --update 只更新沒被手動改過的範本檔；加 --force 覆寫範本檔。兩者都保留 src/panels/ 內已有的檔案）` }, 1);
if (!fs.existsSync(TEMPLATE)) out({ ok: false, message: `找不到範本 ${TEMPLATE}` }, 1);

const appConfig = {
  appName: cfg.appName, shortName: String(cfg.shortName || cfg.appName).slice(0, 12), version, hosting,
  siteBase: hosting === 'H0' ? String(cfg.siteBase || '/strucmed') : '',
  templates: templates.map(t => ({ id: String(t.id), name: String(t.name) })),
  allowUserList: cfg.allowUserList !== false,
  errorlog: { enabled: !(cfg.errorlog && cfg.errorlog.enabled === false), base: String((cfg.errorlog && cfg.errorlog.base) || '/FM') },
  idleTimeoutMs: Number.isFinite(cfg.idleTimeoutMs) ? cfg.idleTimeoutMs : 1_800_000,
  llmGateway,
  panels
};
const appConfigText = JSON.stringify(appConfig, null, 2) + '\n';

// 既有 app.config.json 有 config.json 產生不出來的鍵（手動加的設定）時先停下來，避免默默丟掉
if (existing && !force) {
  try {
    const old = JSON.parse(fs.readFileSync(path.join(dest, 'app.config.json'), 'utf8'));
    const dropped = Object.keys(old).filter(k => !(k in appConfig));
    if (dropped.length) out({ ok: false, message: `既有的 app.config.json 有手動加的鍵：${dropped.join('、')}。重新產生會丟掉它們；請把這些設定移到 config.json 的 panels.<範本 ID>.options（面板從 props.options 讀），確認不需要後再加 --force`, dropped_keys: dropped }, 1);
  } catch { /* 沒有或讀不懂：照常產生 */ }
}

const extraProxies = proxies.map(p => {
  const head = `proxy_http_version 1.1; proxy_set_header Host ${p.hostHeader || '$proxy_host'}; proxy_set_header X-Real-IP $remote_addr; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; ${p.https ? 'proxy_ssl_server_name on; ' : ''}proxy_read_timeout ${p.readTimeoutSec}s;`;
  const lines = [`    # 額外代理 ${p.prefix}/ → ${p.target}/（由 config.json 的 proxies 產生；只開放列出的路徑，其餘 404）`];
  for (const a of p.allow) lines.push(`    location ${a.endsWith('/') ? '' : '= '}${p.prefix}/${a} { ${head} proxy_pass ${p.target}/${a}; }`);
  lines.push(`    location ${p.prefix}/ { return 404; }`);
  return lines.join('\n');
}).join('\n');
const extraHosts = proxies.some(p => p.localHost) ? '    # Linux 的 Docker 沒有內建 host.docker.internal，需要這一行；Docker Desktop 有沒有都可以\n    extra_hosts:\n      - "host.docker.internal:host-gateway"' : '';

const subst = { '__APP_NAME__': appConfig.appName, '__APP_SHORT__': appConfig.shortName, '__APP_VERSION__': version, '__APP_SLUG__': slug, '__UPSTREAM__': upstream, '__PORT__': String(port), '__BIND__': bind };
const LINE_SUBST = { '__EXTRA_PROXIES__': extraProxies, '__EXTRA_HOSTS__': extraHosts };
const PLACEHOLDER = /__APP_|__UPSTREAM__|__PORT__|__BIND__|__EXTRA_PROXIES__|__EXTRA_HOSTS__/;
const TEXT = /\.(ts|tsx|css|json|html|md|js|yaml|yml|conf|inc)$|^(Dockerfile|\.gitignore|\.dockerignore)$/;
const DOCKER_ONLY = new Set(['Dockerfile', 'nginx.conf', 'proxy-common.inc', 'compose.yaml', '.dockerignore']);
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
const render = (name, buf) => {
  if (!TEXT.test(name)) return buf;
  let t = buf.toString('utf8');
  // 整行的佔位符：有內容就換成內容，沒有就整行拿掉
  for (const [k, v] of Object.entries(LINE_SUBST)) t = t.replace(new RegExp(`^[ \\t]*${k}[ \\t]*\\r?\\n`, 'm'), () => (v ? v + '\n' : ''));
  for (const [k, v] of Object.entries(subst)) t = t.split(k).join(v);
  return Buffer.from(t, 'utf8');
};

let oldManifest = null;
try { oldManifest = JSON.parse(fs.readFileSync(path.join(dest, MANIFEST), 'utf8')); } catch { /* 第一次產生，或舊版產生的目錄 */ }
const oldHashes = (oldManifest && isObj(oldManifest.files)) ? oldManifest.files : {};
const written = [], unchanged = [], keptModified = [], preserved = [], unresolved = [];
const hashes = {};
function emit(rel, content) {
  const d = path.join(dest, rel);
  const has = fs.existsSync(d);
  if (has && rel.startsWith(PANELS_DIR)) { preserved.push(rel); return; }
  const next = sha(content);
  if (has) {
    const cur = sha(fs.readFileSync(d));
    if (cur === next) { unchanged.push(rel); hashes[rel] = next; return; }
    // 手動改過＝目前內容與上次產生時記下的雜湊不同（沒有紀錄時視為改過）。app.config.json 一律依 config.json 重新產生
    const modified = rel !== 'app.config.json' && oldHashes[rel] !== cur;
    if (modified && !force) { keptModified.push(rel); if (oldHashes[rel]) hashes[rel] = oldHashes[rel]; return; }
  }
  if (TEXT.test(path.basename(rel)) && PLACEHOLDER.test(content.toString('utf8'))) unresolved.push(rel);
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.writeFileSync(d, content);
  written.push(rel);
  hashes[rel] = next;
}
function walk(src, relDir) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'dev-dist' || e.name === MANIFEST) continue;
    const s = path.join(src, e.name), rel = relDir ? `${relDir}/${e.name}` : e.name;
    if (e.isDirectory()) { walk(s, rel); continue; }
    if (hosting !== 'H0' && !relDir && DOCKER_ONLY.has(e.name)) continue;
    emit(rel, rel === 'app.config.json' ? Buffer.from(appConfigText, 'utf8') : render(e.name, fs.readFileSync(s)));
  }
}
fs.mkdirSync(dest, { recursive: true });
walk(TEMPLATE, '');
let pluginVersion = null;
try { pluginVersion = JSON.parse(fs.readFileSync(path.resolve(HERE, '..', '.claude-plugin', 'plugin.json'), 'utf8')).version || null; } catch { /* 發佈樹以外的位置 */ }
fs.writeFileSync(path.join(dest, MANIFEST), JSON.stringify({ generator: 'scaffold-form-app', pluginVersion, note: '範本檔上次產生時的雜湊，--update 用它判斷哪些檔案被手動改過。不要手動編輯。', files: hashes }, null, 2) + '\n');
if (keptModified.length) warnings.push(`有 ${keptModified.length} 個範本檔被手動改過，這次沒有更新（見 kept_modified）。客製程式請搬到 src/panels/，額外代理改用 config.json 的 proxies，之後才能跟著範本更新`);
if (existing && !oldManifest && !force) warnings.push('這個目錄是舊版產生器產生的（沒有 .scaffold.json）：無法分辨哪些檔案被改過，內容與新範本不同的檔案都先保留');

const check = `node "${path.join(HERE, 'check-app-dist.mjs')}" dist`;
const ok = unresolved.length === 0;
out({ ok, out: dest, mode: existing ? (force ? 'force' : 'update') : 'create', slug, hosting, upstream: upstream || null, port: hosting === 'H0' ? port : null, bind: hosting === 'H0' ? bind : null,
  files: written.length + unchanged.length + keptModified.length + preserved.length, written: existing ? written : written.length, unchanged: unchanged.length,
  kept_modified: keptModified, preserved, app_config: appConfig,
  llm_gateway_callback: llmGateway.clientId ? `http://localhost:${port}/` : null,
  extra_proxies: proxies.map(p => ({ prefix: p.prefix, target: p.target, allow: p.allow })),
  unresolved_placeholders: unresolved, warnings,
  next: hosting === 'H0'
    ? [`cd "${dest}"`, 'npm ci', 'npm run build', check, 'docker compose build && docker compose up -d', `開啟 http://localhost:${port}/（有設 llmGateway 時一定要用 localhost，不要用 127.0.0.1）`]
    : [`cd "${dest}"`, 'npm ci', 'npm run build', check, `把 dist/ 複製到站台 web/apps/${slug}/（需平台管理者設定靜態路由）`] }, ok ? 0 : 1);
