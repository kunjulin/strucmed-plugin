# __APP_NAME__（StrucMed 表單 APP）

由 strucmed-plugin 的 `scripts/scaffold-form-app.mjs` 自 `templates/form-app/` 產生。設計重點：

- token 只存 **sessionStorage**（關閉分頁即消失）。
- 「提交表單」直接呼叫同源 iframe 的 `SaveDoc()`。
- 固定範本清單來自 `app.config.json`（`templates`），使用者自訂清單（`me/notes`）由 `allowUserList` 控制。
- 錯誤回報到 FMapi（`errorlog`），只送錯誤訊息與 app／範本 ID，不送病歷號或表單內容。
- H0 本機 Docker：`nginx` 提供 app 並同源反向代理 `/strucmed`、`/llmgw`、`/FM`；埠預設只綁本機（`127.0.0.1`）。
- 表單旁的擴充面板放 `src/panels/`，經表單橋接（`src/services/formBridge.ts`）讀寫表單。
- H0 的表單 LLM／語音：APP 以 PKCE 向 LlmGateway 取得使用者本人的 token（`src/services/llmgw.ts`），只放 sessionStorage。

## 設定（`app.config.json`）

| 欄位 | 說明 |
|---|---|
| `appName`／`shortName`／`version` | 顯示名稱與版本（manifest、登入頁） |
| `hosting` | `H0`（本機 Docker，預設）或 `H2`（站台 `/strucmed/apps/<name>/`） |
| `siteBase` | strucmed 站台前綴（H0 為 `/strucmed`；H2 由網址推算） |
| `templates` | 固定範本 `[{ id, name }]`，永遠排在清單最前面 |
| `allowUserList` | 是否允許使用者自訂清單（`me/notes`） |
| `errorlog` | `{ enabled, base }`，FMapi 前綴（H0 為 `/FM`） |
| `idleTimeoutMs` | 閒置多久自動登出（預設 30 分鐘） |
| `llmGateway` | `{ clientId, authorizeUrl, base }`；`clientId` 是 LlmGateway「我的 APP」的 App ID（公開識別碼）。空白時不啟用 |
| `panels` | 範本 ID → `{ fields: 名稱 → itemid, options }`，給 `src/panels/` 的面板用 |

`app.config.json`、`nginx.conf`、`compose.yaml` 都由 plugin 的 `config.json` 產生：要改設定請改 `config.json` 後以 `scaffold-form-app.mjs --update` 重新產生，不要直接改這三個檔。

## 執行

```bash
npm ci
npm run build          # 輸出 dist/
```

H0：先在主機 `npm run build` 並通過 `check-app-dist.mjs dist`，再 `docker compose build && docker compose up -d` → `http://localhost:__PORT__/`（映像只裝入主機建好的 `dist/`，容器內不跑 npm）。`compose.yaml` 的 `UPSTREAM` 是院內站台 https 根網址。

H2：把 `dist/` 複製到站台 `web/apps/__APP_SLUG__/`（需平台提供 `/strucmed/apps/{name}/*` 靜態路由）。

`npm run build` 會先做完整的型別檢查再打包。

## 擴充面板

1. 在 `src/panels/` 寫元件（props 見 `src/panels/index.ts` 的 `PanelProps`），登記到 `panels`（範本 ID → 元件）。
2. 欄位的 itemid 寫在 `config.json` 的 `panels.<範本 ID>.fields`，面板從 `props.fields` 取；範本重新編號或改版後要重新核對。
3. 只透過 `props.bridge` 碰表單：`read`、`setValues`（寫完會重算）、`checkOption`、`runAction`（等巨集跑完）、`save`。
4. 另一個服務要跟著 APP 登入、登出時，填 `src/panels/index.ts` 的 `hooks`（`onLogin` 的 payload 含密碼，只能送到 `proxies` 列出的同源路徑，不可存、不可記錄）；不要改 `src/services/api.ts`。
5. 客製程式只放 `src/panels/`：`--update` 會保留這個資料夾已有的檔案；其他範本檔被手動改過時不會更新，會列在 `kept_modified`。

## LLM／語音（H0）

在 LlmGateway「我的 APP」登記回呼 `http://localhost:__PORT__/`，把 App ID 寫進 `config.json` 的 `llmGateway.clientId` 後重新產生。開 APP 一定用 `http://localhost:__PORT__/`（不要用 `127.0.0.1`，回呼網址要完全相同）。換版後看到舊畫面時關掉分頁重開。

## 不放進這個目錄的東西

帳號密碼、金鑰、client secret、LlmGateway token、病人資料。登入用院內 HIS 帳號；H0 的 LlmGateway token 是使用者本人授權後由瀏覽器取得，只存在該分頁的 sessionStorage，不寫進任何檔案。
