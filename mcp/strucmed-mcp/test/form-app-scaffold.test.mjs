// scaffold-form-app.mjs：擴充設定（bind、llmGateway、panels、proxies）與既有目錄的更新模式（--update）。
// 這裡只跑產生器、檢查產生的檔案；範本沒有 npm 相依可以在這裡建置。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPT = path.join(ROOT, 'scripts/scaffold-form-app.mjs');
const TEMPLATE_ID = 'aaaa-1111';
const BASE = { appName: '測試 APP', slug: 'test-app', hosting: 'H0', siteUrl: 'https://site.example', port: 8090, templates: [{ id: TEMPLATE_ID, name: '測試單' }] };

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'form-app-scaffold-'));
function scaffold(cfg, dir, ...flags) {
  const cfgPath = path.join(dir, 'config.json');
  fs.writeFileSync(cfgPath, JSON.stringify(cfg));
  const r = spawnSync(process.execPath, [SCRIPT, '--config', cfgPath, '--out', path.join(dir, 'app'), ...flags], { encoding: 'utf8' });
  return { code: r.status, json: JSON.parse(r.stdout), app: path.join(dir, 'app') };
}
const read = (app, f) => fs.readFileSync(path.join(app, f), 'utf8');

test('scaffold：預設只綁本機，沒有額外代理時不留佔位符；範本含表單橋接、PKCE 與面板登記處', () => {
  const dir = tmp();
  try {
    const r = scaffold(BASE, dir);
    assert.equal(r.code, 0, JSON.stringify(r.json));
    assert.equal(r.json.bind, '127.0.0.1');
    assert.deepEqual(r.json.unresolved_placeholders, []);
    assert.match(read(r.app, 'compose.yaml'), /- "127\.0\.0\.1:8090:80"/);
    assert.doesNotMatch(read(r.app, 'compose.yaml'), /extra_hosts|__EXTRA_HOSTS__/);
    assert.doesNotMatch(read(r.app, 'nginx.conf'), /__EXTRA_PROXIES__/);
    const cfg = JSON.parse(read(r.app, 'app.config.json'));
    assert.deepEqual(cfg.llmGateway, { clientId: '', authorizeUrl: '', base: '/llmgw' });
    assert.deepEqual(cfg.panels, {});
    for (const f of ['src/services/formBridge.ts', 'src/services/llmgw.ts', 'src/panels/index.ts', '.scaffold.json']) assert.ok(fs.existsSync(path.join(r.app, f)), f);
    assert.equal(r.json.llm_gateway_callback, null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scaffold：llmGateway、panels、proxies 寫進設定與 nginx；額外代理只開放列出的路徑', () => {
  const dir = tmp();
  try {
    const r = scaffold({ ...BASE, bind: '0.0.0.0',
      llmGateway: { clientId: 'app_test123' },
      panels: { [TEMPLATE_ID]: { fields: { raw: 7, src: 9 }, options: { base: '/ext' } } },
      proxies: [{ prefix: '/ext', target: 'http://host.docker.internal:5178/strucmed/', allow: ['api/v2/auth/token', 'api/v3/mdx/'], hostHeader: 'localhost:5178', readTimeoutSec: 120 }] }, dir);
    assert.equal(r.code, 0, JSON.stringify(r.json));
    const cfg = JSON.parse(read(r.app, 'app.config.json'));
    assert.deepEqual(cfg.llmGateway, { clientId: 'app_test123', authorizeUrl: 'https://site.example/llmgw/oauth/authorize', base: '/llmgw' });
    assert.deepEqual(cfg.panels[TEMPLATE_ID], { fields: { raw: 7, src: 9 }, options: { base: '/ext' } });
    assert.equal(r.json.llm_gateway_callback, 'http://localhost:8090/');
    const nginx = read(r.app, 'nginx.conf');
    assert.match(nginx, /location = \/ext\/api\/v2\/auth\/token \{[^}]*proxy_set_header Host localhost:5178;[^}]*proxy_pass http:\/\/host\.docker\.internal:5178\/strucmed\/api\/v2\/auth\/token; \}/);
    assert.match(nginx, /location \/ext\/api\/v3\/mdx\/ \{[^}]*proxy_read_timeout 120s;[^}]*proxy_pass http:\/\/host\.docker\.internal:5178\/strucmed\/api\/v3\/mdx\/; \}/);
    assert.match(nginx, /location \/ext\/ \{ return 404; \}/);
    const compose = read(r.app, 'compose.yaml');
    assert.match(compose, /- "0\.0\.0\.0:8090:80"/);
    assert.match(compose, /extra_hosts:\s+- "host\.docker\.internal:host-gateway"/);
    assert.ok(r.json.warnings.some(w => w.includes('0.0.0.0')), JSON.stringify(r.json.warnings));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scaffold：拒絕不安全或格式不對的擴充設定', () => {
  const bad = [
    [{ bind: '10.0.0.5' }, 'bind'],
    [{ proxies: [{ prefix: '/strucmed', target: 'https://a.example', allow: ['x'] }] }, '保留'],
    [{ proxies: [{ prefix: '/ext', target: 'http://10.1.2.3:8080', allow: ['x'] }] }, 'host.docker.internal'],
    [{ proxies: [{ prefix: '/ext', target: 'https://a.example', allow: [] }] }, 'allow'],
    [{ proxies: [{ prefix: '/ext', target: 'https://a.example', allow: ['a; return 200'] }] }, 'allow'],
    [{ proxies: [{ prefix: '/ext', target: 'https://a.example', allow: ['../x'] }] }, 'allow'],
    [{ proxies: [{ prefix: '/ext', target: 'https://u:p@a.example', allow: ['x'] }] }, '帳密'],
    [{ proxies: [{ prefix: '/ext', target: 'https://a.example', allow: ['x'], hostHeader: 'a; b' }] }, 'hostHeader'],
    [{ llmGateway: { clientId: 'has space' } }, 'clientId'],
    [{ llmGateway: { clientId: 'app_x', authorizeUrl: 'http://a.example/authorize' } }, 'authorizeUrl'],
    [{ panels: { [TEMPLATE_ID]: { fields: { raw: 'seven' } } } }, 'itemid'],
    [{ panels: { [TEMPLATE_ID]: { options: { client_secret: 'x' } } } }, '金鑰'],
    [{ hosting: 'H2', proxies: [{ prefix: '/ext', target: 'https://a.example', allow: ['x'] }] }, 'H0']
  ];
  for (const [extra, expect] of bad) {
    const dir = tmp();
    try {
      const r = scaffold({ ...BASE, ...extra }, dir);
      assert.equal(r.code, 1, JSON.stringify(extra));
      assert.ok(r.json.errors.some(e => e.includes(expect)), `${JSON.stringify(extra)} → ${JSON.stringify(r.json.errors)}`);
      assert.ok(!fs.existsSync(r.app), '設定錯誤時不產生任何檔案');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test('scaffold --update：保留 src/panels 與手動改過的檔案，其餘照範本更新；沒帶旗標時不動既有目錄', () => {
  const dir = tmp();
  try {
    const first = scaffold(BASE, dir);
    assert.equal(first.code, 0);
    fs.writeFileSync(path.join(first.app, 'src/panels/index.ts'), '// 我的面板登記\n');
    fs.writeFileSync(path.join(first.app, 'src/panels/MyPanel.tsx'), '// 我的面板\n');
    fs.appendFileSync(path.join(first.app, 'nginx.conf'), '# 手動改過\n');
    // 模擬「範本在這之後更新了」：把一個沒被手動改過的檔案換成舊內容，並把紀錄的雜湊一起改成舊內容的
    const manifestPath = path.join(first.app, '.scaffold.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const stale = 'src/App.css';
    const current = fs.readFileSync(path.join(first.app, stale));
    fs.writeFileSync(path.join(first.app, stale), '/* 舊範本 */\n');
    manifest.files[stale] = spawnSync(process.execPath, ['-e', "process.stdout.write(require('crypto').createHash('sha256').update(require('fs').readFileSync(process.argv[1])).digest('hex'))", path.join(first.app, stale)], { encoding: 'utf8' }).stdout;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));

    const refused = scaffold(BASE, dir);
    assert.equal(refused.code, 1);
    assert.match(refused.json.message, /--update/);
    assert.equal(read(first.app, stale), '/* 舊範本 */\n', '沒帶旗標時不動既有目錄');

    const r = scaffold({ ...BASE, version: '1.1.0', panels: { [TEMPLATE_ID]: { fields: { note: 3 } } } }, dir, '--update');
    assert.equal(r.code, 0, JSON.stringify(r.json));
    assert.equal(r.json.mode, 'update');
    assert.deepEqual(r.json.preserved, ['src/panels/index.ts']);
    assert.deepEqual(r.json.kept_modified, ['nginx.conf']);
    assert.ok(r.json.written.includes(stale) && r.json.written.includes('app.config.json'), JSON.stringify(r.json.written));
    assert.equal(read(r.app, 'src/panels/index.ts'), '// 我的面板登記\n');
    assert.equal(read(r.app, 'src/panels/MyPanel.tsx'), '// 我的面板\n');
    assert.match(read(r.app, 'nginx.conf'), /# 手動改過\n$/);
    assert.deepEqual(fs.readFileSync(path.join(r.app, stale)), current);
    const cfg = JSON.parse(read(r.app, 'app.config.json'));
    assert.equal(cfg.version, '1.1.0');
    assert.deepEqual(cfg.panels[TEMPLATE_ID].fields, { note: 3 });

    // 再跑一次：手動改過的檔案仍然被認得（雜湊紀錄沒有被這次的更新蓋掉）
    const again = scaffold({ ...BASE, version: '1.1.0', panels: { [TEMPLATE_ID]: { fields: { note: 3 } } } }, dir, '--update');
    assert.deepEqual(again.json.kept_modified, ['nginx.conf']);
    assert.deepEqual(again.json.written, []);

    // --force：範本檔覆寫，src/panels 仍保留
    const forced = scaffold(BASE, dir, '--force');
    assert.equal(forced.code, 0);
    assert.doesNotMatch(read(forced.app, 'nginx.conf'), /# 手動改過/);
    assert.equal(read(forced.app, 'src/panels/index.ts'), '// 我的面板登記\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scaffold --update：既有 app.config.json 有手動加的鍵時先停下來', () => {
  const dir = tmp();
  try {
    const first = scaffold(BASE, dir);
    const p = path.join(first.app, 'app.config.json');
    fs.writeFileSync(p, JSON.stringify({ ...JSON.parse(fs.readFileSync(p, 'utf8')), mdx: { enabled: true } }));
    const r = scaffold(BASE, dir, '--update');
    assert.equal(r.code, 1);
    assert.deepEqual(r.json.dropped_keys, ['mdx']);
    assert.ok(JSON.parse(fs.readFileSync(p, 'utf8')).mdx, '停下來時不改 app.config.json');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scaffold：H2 不產生 Docker 檔，也不寫 llmGateway', () => {
  const dir = tmp();
  try {
    const r = scaffold({ appName: '站台 APP', slug: 'site-app', hosting: 'H2', templates: [], llmGateway: { clientId: 'app_x' } }, dir);
    assert.equal(r.code, 0, JSON.stringify(r.json));
    for (const f of ['Dockerfile', 'nginx.conf', 'proxy-common.inc', 'compose.yaml', '.dockerignore']) assert.ok(!fs.existsSync(path.join(r.app, f)), f);
    assert.equal(JSON.parse(read(r.app, 'app.config.json')).llmGateway.clientId, '');
    assert.ok(r.json.warnings.some(w => w.includes('H2')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('範本：表單橋接對應 TempHtml 的完成訊息；FormView 把 Gateway token 交給表單頁兩次', () => {
  const tpl = f => fs.readFileSync(path.join(ROOT, 'templates/form-app', f), 'utf8');
  const bridge = tpl('src/services/formBridge.ts');
  assert.ok(bridge.includes("'Final result: '") && bridge.includes("'Error executing PIPLINE steps'"));
  assert.match(bridge, /calx\('refresh'\);\s*container\.calx\('calculate'\)/);
  const view = tpl('src/components/FormView.tsx');
  assert.match(view, /apply\(\);\s*if \(win\.llmGatewayReady\) void win\.llmGatewayReady\.then\(apply, apply\)/);
  assert.match(tpl('src/services/llmgw.ts'), /code_challenge_method: 'S256'/);
  // 登入、登出掛點：站台登入成功後才呼叫；index.ts 有 hooks 可填
  const api = tpl('src/services/api.ts');
  assert.match(api, /saveTokens\(result\);\s*\/\/[^\n]*\n\s*runHook\('onLogin', payload\);/);
  assert.match(api, /removeStorageItem\('refreshToken'\);\s*runHook\('onLogout'\);/);
  assert.match(tpl('src/panels/index.ts'), /export const hooks: AppHooks = \{/);
  assert.match(tpl('package.json'), /"build": "tsc -p tsconfig\.app\.json --noEmit && vite build"/);
});
