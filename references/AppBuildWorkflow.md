# 表單 APP 建構流程（B2）

> 由 `build-form-app` 載入。設計；範本 `templates/form-app/`；產生器 `scripts/scaffold-form-app.mjs`；靜態檢查 `scripts/check-app-dist.mjs`。

## 1. 主機位置（先問一次）

| 選項 | 做法 | LLM／語音 | 需平台配合 |
|---|---|---|---|
| **H0 本機 Docker**（預設） | scaffold 產生 app＋`Dockerfile`＋`nginx.conf`＋`compose.yaml`；nginx 提供 app 於 `/`，同源反向代理 `/strucmed`、`/llmgw`、`/FM` 到站台；埠預設只綁本機 | 表單頁向 `/llmgw` 呼叫，token 由 APP 以 PKCE 取得後交給表單頁（§4b）。沒設 `llmGateway` 時表單頁拿不到 token，只經 Gateway 的模型不能用 | 使用者在 LlmGateway「我的 APP」登記（回呼 `http://localhost:<port>/`），把 App ID 寫進 `config.json` 的 `llmGateway.clientId`。只登記不寫不會生效 |
| H1 既有 struNote | 不產生 app：`online_me_notes_set` 把範本加進登入者的 struNote 清單，在平板開 `/strucmed/note/` | 同源 | 無 |
| H2 站台 `/strucmed/apps/<name>/` | scaffold（`hosting: H2`，不含 Docker 檔）→ `dist/` 交平台放到 `web/apps/<name>/` | 同源 | P7 靜態路由 |
| H3 外部 Origin | 不提供 | — | — |

## 2. 前提

- 範本已上架：`online_template_get(template_id)` 成功（H1 另需登入者就是要用 app 的人）。
- `online_features`：`runtime.save` 與 `runtime.query` 代表 **登入者** 在 HIS 端存檔／查詢白名單；app 的表單頁存檔走 `records/save`；`save:false` 時一般表單存檔可能失敗，要告知使用者。院外站台不開這兩項（它們也管病人紀錄），非病人表單改看 `runtime.app_records`：true 時本人的非病人表單紀錄經登入後的 `records/*` 存取，`save:false` 不影響（平台 #294）。
- 非病人表單（`form_validate` 回 `no_patient: true`；`FormDesignRules.md`〈非病人表單〉）：見 §2b。計畫的「範本」列標「非病人表單」。
- `fmapi_status`（有 `FMAPI_BASE_URL` 時）：站台健康，錯誤回報是否可用。
- 沒有線上登入時只能產生 app（H0／H2）但不能驗證範本，交付時標示「未驗證範本 ID」。
- H0：`docker version` 可用，且計畫的埠未被佔用（`docker ps`／`netstat -ano | findstr :<埠>`）；被佔用就改埠，計畫升 Revision 重新核准。

## 2b. 非病人表單

平台現況（`kunjulin/strucmed` `docs/API-V2.md`「非病人表單」；院內與院外站台 2026-11-22 部署）：

- **站台是否支援**：`online_features` 的 `runtime.no_patient`。`supported: false`（站台尚未更新或停用）→ 不要把非病人表單加進清單或做成 APP；沒有登入時標「尚未確認」。
- **開啟**：表單頁 `GET api/v2/forms/{id}/page` 對非病人表單不需要 `chtno`，傳入的 `chtno`、`opdno`、`pacsno` 一律忽略，表頭 `Chtno`＝保留代碼（`APP-NP`）、`Deptno`＝`APP`、`Opdno`＝`APP`；回應標頭 `X-Strucmed-No-Patient: 1`。`GET me/notes` 每筆有 `noPatient`。
  - H1 struNote：依 `noPatient` 不要求病歷號，清單與表單上方標示「此表單與病人無關，不需病歷號」。
  - H0／H2 產生的 APP：`templates/form-app/` 的清單頁仍是同一個病歷號欄位，開表單前要填值（平台忽略）；**不要輸入真實病歷號**。非病人表單建議走 H1；這個限制寫進計畫與交付的待辦。
- **不能在 HIS 內存檔**：非病人表單只在 struNote／表單頁使用；B1 不適用。
- **紀錄主體與紀錄鍵**：`opdno`（紀錄主體）現行固定 `APP`；`recNo`（紀錄鍵）區分同一張表單的多筆紀錄，都是 APP 設定欄位，取值規則須先登錄，程式不得自行填入未登錄的值。一筆紀錄由 `user`＋`sheetid`＋`opdno`＋`recNo` 定位。
  - struNote 的表單清單、產生的 APP（`src/services/api.ts` 的 `fetchFormHtml`）都不帶 `recNo`：每人每張表單一筆（`recNo` 寫入 `none`）。表單要開「開啟時自動取出」（`f_autoLoadOnOpen`，非病人表單預設開）才會在開頁時載入這一筆；沒開時是空白表單，存檔會覆寫它。
  - **要多筆紀錄：用 struNote 的應用紀錄清單**（平台 #290、#291；`FormDesignRules.md`〈應用紀錄清單〉）。表單設 `options.app_list`（iot `f_applist*`）並上架後，給使用者 `<站台>/note/?app=<範本ID>`：struNote 列出本人在這張表單的紀錄，新增時依規則產生 `recNo`，可修改、刪除（硬刪除、無法復原）。不必做 APP，也不必放進 struNote 清單——這是 H1 的變形，計畫的主機位置寫「H1（應用紀錄清單）」。
  - 自製 APP 要多筆時：開表單頁加 `recNo=<鍵>`（英數字與 `_`、`.`、`-`，最多 64 字；帶 `recNo` 開啟一律載入既有紀錄，只認完全相同的 `recNo`，`none` 與帶鍵的紀錄互不覆寫；帶 `recNo` 時不帶入近期紀錄）。清單可用平台的 `POST api/v2/records/query/list`（`{ sheetid }`，範本要開 `f_applist`）、刪除用 `POST api/v2/records/delete`（`{ sheetid, recNo }`）。scaffold 不產生這段：列為待辦，由 APP 開發者自行加，不要自行編一個未登錄的取值規則。
- **查詢與下載**：產生的 APP 與 scaffold **沒有**查詢紀錄的程式（只開表單頁、讀寫 `me/notes`）。APP 開發者自行加查詢時：經 `api/v2/records/query/*` 查保留代碼必須帶 `sheetid`，否則 400（`status` 為 `DRAWimg`、`XMLtxt` 例外）；只回呼叫者自己建立的紀錄。資料下載對非病人表單只含下載者本人的紀錄，原作者與管理者也一樣——目前無法彙整他人的紀錄。
- **分析排除**：`chtno` 為 `Shortcut` 或以 `APP` 開頭的都不是病人紀錄；`500` 是測試用病歷號。不要用倉儲以病歷號查詢這類紀錄。

## 3. 應用程式計畫（G4）

1. 問：主機位置、app 名稱（≤60 字）、slug（小寫英數與 -）、要包含的範本（id＋顯示名）、是否允許使用者自訂清單、是否啟用錯誤回報、H0 的站台根網址（https）與埠。
   H0 另外一次問完（都有預設，沒有需求就不必展開）：表單有沒有 LLM／語音按鈕（有 → 需要 LlmGateway App ID，§4b）；表單旁要不要自己的面板（查外部資料、帶入欄位、一鍵執行巨集；§4b）；面板要不要連站台以外的服務（額外代理）；只給本機用還是區網內其他裝置也要連（預設只給本機）。
2. `Task(app-builder)` 不需要規劃者；由本 skill 直接寫 `<workspace>/.strucmed/plans/<slug>/app-plan.md`：

```markdown
# <app 名稱> 應用程式計畫

## 應用程式計畫
<!-- gate: build-form-app:plan | category=plan | cancel-leaves=nothing -->
Status: Ready
Revision: 1

| 項目 | 值 |
|---|---|
| 主機位置 | H0 本機 Docker（埠 8080）／H1 既有 struNote／H2 站台 /strucmed/apps/<slug>/ |
| app 名稱／slug／版本 | … |
| 範本 | <id> <名稱>（已上架 ✓／未驗證；非病人表單時加註「非病人表單：不需病歷號；紀錄只有本人查得到；每人一筆（不帶 recNo）」，開了應用紀錄清單時改成「多筆，以 note/?app=<範本ID> 開啟」） … |
| 使用者自訂清單 | 是／否 |
| 錯誤回報（FMapi） | 是／否 |
| 站台根網址（H0 代理目標） | https://<站台> |
| 連接埠綁定（H0） | 只綁本機 127.0.0.1（預設）／0.0.0.0（區網內其他裝置可連，寫明理由） |
| 輸出目錄 | <workspace>/output/apps/<slug>/ |
| 會產生的檔案 | package.json、src/…、Dockerfile、nginx.conf、compose.yaml、app.config.json、.scaffold.json |
| LLM／語音路徑 | H0：APP 以 PKCE 向 LlmGateway 取得使用者本人的 token，交給表單頁（App ID：<已登記的 ID／尚未登記：LLM 按鈕不能用>；回呼 http://localhost:<埠>/）。H2：與站台同源，表單頁自己取得 |
| 擴充面板 | 無／<範本 ID>：<面板做什麼>；欄位對應 <名稱>=<itemid> …（來源：`form_fields` 或 `online_template_get`，不憑記憶） |
| 額外代理（H0） | 無／<前綴> → <目標>，只開放 <路徑清單> |
| 存檔路徑 | 表單頁 → api/v2/records/save（登入者需在存檔白名單） |

## 核准
Status: Pending
Approved-Revision:
Approved-At:
Approved-By:
```

3. 對話中呈現同一份，`AskUserQuestion`：核准（建議）／要求修改／取消。核准後：
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/verify-plan.mjs" prepare <workspace>/.strucmed/plans/<slug>/app-plan.md --by <user_id 或 local>
   ```
   H1 不產生檔案：改走 `online_me_notes_set` 的兩段式 plan（它自己就是閘門），不需要 app-plan.md。

## 4. 建置（G4 之後）

1. 把計畫寫成 `config.json`（`scripts/scaffold-form-app.mjs` 檔頭格式）到計畫目錄。`config.json` 是 `app.config.json`、`nginx.conf`、`compose.yaml` 的唯一來源：之後要改設定就改 `config.json` 重新產生，不要直接改產生出來的檔案。
2. `Task(app-builder)`：它先 `verify-plan.mjs verify`，再執行 scaffold，回報 `files`、`unresolved_placeholders`、`warnings`；不執行 npm。
3. 本 skill 對輸出目錄執行（告知使用者需要 Node 20 與網路取套件；不要 `cd`，一律以 `--prefix` 帶絕對路徑）：
   ```bash
   npm --prefix <輸出目錄> install --no-audit --no-fund
   npm --prefix <輸出目錄> run build
   node "${CLAUDE_PLUGIN_ROOT}/scripts/check-app-dist.mjs" <輸出目錄>/dist
   ```
   `check-app-dist` 不通過（金鑰、token、身分證樣式、殘留佔位符、sourcemap）→ 不交付，回報 findings。
   H0 的 `Dockerfile` 只把這份 `dist/` 裝進 nginx 映像（容器內不跑 npm），所以 `docker compose build` 一定在 build 與檢查之後。
4. 選用：`npm run preview` 後以內建瀏覽器開登入頁，只確認頁面載入與版本字樣；**不輸入真帳密**。
5. `npm run build` 會先做完整的型別檢查（`tsc -p tsconfig.app.json --noEmit`）再打包；型別錯誤就不會有 `dist/`。

### 改版（已經產生過的 APP）

- 計畫升 Revision 重新核准 → 改 `config.json` → scaffold 加 `--update`（`app-builder` 會自己加）。計畫與 `config.json` 放同一個目錄、一起改；交付前確認 `config.json` 產生的 `app.config.json` 與線上那一份相同。
- `--update` 的規則：`src/panels/` 內已有的檔案一律保留；其他範本檔只有「沒被手動改過」的才更新（依 `.scaffold.json` 記的雜湊判斷），手動改過的保留並列在 `kept_modified`；`app.config.json` 一律依 `config.json` 重新產生。
- `kept_modified` 不是空的：那些檔案沒有跟上範本。把客製內容搬到 `src/panels/`（程式）或 `config.json` 的 `proxies`（nginx）、`panels.<範本 ID>.options`（設定）之後，才用 `--force` 讓範本檔回到標準內容。`--force` 要使用者同意才加。
- 既有 `app.config.json` 有 `config.json` 產生不出來的鍵時 scaffold 會停下來（`dropped_keys`），不會默默丟掉。
- 舊版產生器產生的目錄沒有 `.scaffold.json`：內容與新範本不同的檔案都會先保留，逐一比對後再決定。
- 換版後瀏覽器可能還停在 service worker 的舊版：關掉分頁重開，或在開發者工具 Unregister。

## 4b. 擴充 APP：面板、表單橋接、LLM 授權、額外代理

表單 runtime（TempHtml）的巨集沒有 HTTP 步驟，表單自己不能呼叫外部 API。要「查外部資料再帶進表單」「一鍵跑完幾個按鈕」時，在 APP 加面板，由面板呼叫 API、經表單橋接寫回表單。

**面板（`src/panels/`）**
- 一張表單一個面板元件，登記在 `src/panels/index.ts` 的 `panels`（範本 ID → 元件）。面板收到 `bridge`、`fields`、`options`、`userInfo`。
- 客製程式（元件、服務、樣式）全部放 `src/panels/`；不要改 `src/components/`、`src/services/`，那些檔案改了就不能跟著範本更新。
- 面板程式由本 skill 在 scaffold 之後直接寫（`app-builder` 不寫）。寫完跑 `npm run build` 與 `check-app-dist`。
- 面板不寫 console、不把表單內容或查詢內容送進錯誤回報；不放帳密或金鑰。
- 登入、登出掛點（`src/panels/index.ts` 的 `hooks.onLogin`／`onLogout`）：面板要用的另一個服務需要跟著 APP 登入時才用（例如額外代理後面的站台要用同一組帳密另外取 token）。`onLogin` 收到的 payload 含使用者的密碼，只能送到 `proxies` 列出的同源路徑，不可存、不可寫 console、不可送進錯誤回報；要用掛點時寫進計畫的「擴充面板」一列，讓使用者知道密碼會多送到哪裡。不要為了這個去改 `src/services/api.ts`。

**表單橋接（`src/services/formBridge.ts`）**：面板只透過它碰表單。

| 方法 | 用途 | 注意 |
|---|---|---|
| `read(itemid)` | 讀欄位的值或顯示文字 | 找不到回空字串 |
| `setValues({ itemid: 值 })` | 寫欄位 | 寫完會重算：`SetValueByID` 本身不觸發計算式，不重算的話引用它的計算欄位是舊值 |
| `checkOption(itemid, 選項文字)` | 勾核取方塊的一個選項 | 已勾就不動 |
| `runAction(itemid, 逾時毫秒)` | 執行巨集按鈕並等它跑完 | 巨集不回傳完成訊號，橋接靠表單頁 console 的「Final result:」與「Error executing PIPLINE steps」判斷。平台改這兩句時要跟著改這個檔；預設逾時 180 秒 |
| `save()` | 存檔 | 與「提交表單」相同 |

**欄位對應**：itemid 只寫在 `config.json` 的 `panels.<範本 ID>.fields`（名稱 → itemid），面板從 `props.fields` 取，程式裡不寫死數字。itemid 一律由 `form_fields` 或 `online_template_get` 查出來寫進計畫。範本在編輯器按「重新編號」或改版增刪欄位後，對應表要重新核對（計畫升 Revision）。空欄位在計算式取值是 0，判斷有沒有內容用長度（例如 `LEN(x) >= 10`）。

**LLM 授權（H0）**
1. 使用者在 LlmGateway「我的 APP」登記：回呼網址 `http://localhost:<埠>/`，取得 App ID。App ID 是公開識別碼，不是金鑰，可以寫進計畫與 `config.json`。
2. `config.json` 加 `"llmGateway": { "clientId": "<App ID>" }`（授權網址預設 `<siteUrl>/llmgw/oauth/authorize`）。
3. APP 開啟時轉到 Gateway 授權（PKCE），token 只放該分頁的 sessionStorage，表單頁載入後交給表單頁。用量計入使用者本人的額度。
- 回呼網址要與登記的完全相同：登記 `localhost` 就用 `http://localhost:<埠>/` 開，用 `127.0.0.1` 開會被拒絕。換埠要重新登記。
- 沒設 `clientId` 時 APP 照常運作，但表單頁取 `api/llm-config` 得到 `enabled:false`：只經 Gateway 的模型（`form_validate` 的 `W_LLM_MODEL_GATEWAY_ONLY`）不能用。範本有這類按鈕而沒有 App ID 時，計畫的 LLM 一列寫明「LLM 按鈕不能用」，列入待辦。
- 落日模型（`W_LLM_MODEL_SUNSET`）先以 `edit-form` 改版再做 APP，避免上線後又要改。
- 「不在 app 內放任何帳密或 token」指的是檔案與建置輸出；使用者本人登入與授權後存在 sessionStorage 的 token 不在此限。

**額外代理（H0，`config.json` 的 `proxies`）**：面板要連站台以外的服務時用，讓瀏覽器維持同源。
- 每筆 `{ prefix, target, allow, hostHeader?, readTimeoutSec? }`。`allow` 是開放的路徑清單（結尾 `/` 表示以下全部，否則只開放那一個路徑），其餘一律 404。只開放面板真的要用的路徑。
- `target` 用 https；http 只允許 `host.docker.internal`（使用者電腦上的本機服務），因為帳密與 token 會以明文傳輸。
- 外部服務的憑證放在那個服務自己的設定裡，不放 APP、不放 `config.json`（scaffold 會拒絕）。
- H2 沒有自己的反向代理：外部 API 要由站台提供。

## 4c. 已知限制

- **埠預設只綁本機**（`127.0.0.1`）。設 `"bind": "0.0.0.0"` 之後，區網內任何電腦都能經這個 APP 的反向代理連到院內站台與額外代理；計畫要寫明理由。
- **Windows 的 Docker Desktop 看不到真實來源 IP**：容器看到的來源是 Docker 的閘道位址，nginx 的 IP 白名單（`allow`／`deny`）沒有用。要依來源 IP 限制時，把檢查放在 Docker 以外的服務。
- **HIS 內（B1）的表單不能用這個 APP 的面板**：HIS 的表單頁是 https，連 http 的本機或區網服務是混合內容，是否放行要在 HIS 端實測；需要時另外寫 HIS 表單的腳本，並維持與面板同一份邏輯來源。
- **Windows 上寫檔**：給 Windows PowerShell 5.1 執行的 `.ps1` 要存成有 BOM 的 UTF-8；以 heredoc 寫含反斜線的內容（Windows 路徑、正規表示式）會被吃掉跳脫，改用 Write 工具。

## 5. 交付

- 輸出目錄、`app.config.json` 摘要、`dist/` 檢查結果。
- H0：`docker compose build && docker compose up -d` → `http://localhost:<port>/`（有設 `llmGateway` 時一定用 `localhost` 開）；首次登入後實測「開啟表單 → 提交」。存檔走 `records/save`；有 LLM／語音按鈕時實測一次按鈕（§4b）。
- 有面板時：逐項實測面板的每個動作（帶入後計算欄位有更新、巨集跑完、存檔後回看），並在交付列出 `src/panels/` 的檔案與欄位對應表。
- H2：`dist/` 交平台放到 `web/apps/<slug>/`。
- 待辦清單：存檔白名單、LlmGateway APP 登記與 App ID（沒填時 LLM 按鈕不能用）、範本未驗證者、`kept_modified` 的檔案（改版時）。
- 清單裡有非病人表單時（§2b）：告知站台是否支援、紀錄只有填寫者本人查得到與下載得到（無法彙整他人的紀錄）、每人每張表單一筆（多筆用應用紀錄清單 `note/?app=<範本ID>`：紀錄鍵不可放病歷號、身分證號、姓名，刪除無法復原）、不能從 HIS 開啟存檔、H0／H2 的病歷號欄位不要輸入真實病歷號、不要用倉儲以病歷號查詢這類紀錄。
- 不交付任何含帳密或 token 的檔案；`config.json` 與 `app.config.json` 不含機敏資料（scaffold 會拒絕）。

## 個案管理（個管計畫）

完整流程由 `build-case-app` 負責（需求、兩類表單、建立／改版、測試清單），設計樣式與 OPAT 範例在 `references/CaseAppPatterns.md`；本節只放設定對照。依據：平台 `kunjulin/strucmed#349`～`#352`（`docs/gitbook/api-v2/cases.md`）。struNote 以 `<站台>/note/?case`（選個管計畫）或 `<站台>/note/?case=<編號>` 進入個案管理模式；不帶 `case` 時 struNote 照舊。預設關閉，站台要開 `V2:Cases:Enabled`；院外站台在 MFA 上線前不開。

一個個管計畫＝一張**收案表單**（它的每一筆紀錄是一個個案）＋數張**評估表單**（收案後反覆填寫）＋欄位對應＋成員名單。

| 設定 | tool 參數 | 說明 |
|---|---|---|
| 收案表單 | `intake_template_id` | 已上架的病人表單；建立後不可更換 |
| 評估表單 | `forms[]` | 已上架的病人表單，最多 20 張；`name` 可省略（伺服器用範本名稱） |
| 收案狀態 | `status_field` | 收案表單的字典名稱；清單的狀態篩選 |
| 個管師 | `manager_field` | 收案表單的字典名稱，值是**工號**；非成員憑它看到自己負責的個案 |
| 收案編號 | `case_no_field` | **評估表單**的字典名稱；值＝收案紀錄的編號。從個案頁或總覽按「＋ 新增／＋ 記錄」開的評估表單由 struNote 自動填入（平台 #350） |
| 清單欄位 | `list_fields[]` | 收案表單的字典名稱，最多 3 個；個案清單與總覽每列顯示 |

設計表單時的提醒：
- 收案表單要有綁了字典的「收案狀態」（建議 select 或 radio，值固定；已結案的值含「結案、結束、終止、取消、退出」之一，總覽才不列入）；要個管師時另加 textbox（填工號）。
- 每張評估表單要有一個綁字典的「收案編號」欄位，各張用同一個字典名稱；說明文字寫「收案編號（自動帶入）」，不必填、不送給 AI。評估表單不需要記錄者、記錄時間欄位（紀錄自帶）。
- 字典名稱最多 64 字、不含逗號。

誰看得到什麼：成員（含主持人、共同主持人）看全部個案；非成員只看自己建立、或個管師欄位是自己工號的收案紀錄。開啟別人建立的紀錄後再提交會另存一筆，不覆寫原紀錄。成員要開啟、存別人的紀錄仍受站台 `V2:RuntimeQuery`／`RuntimeSave` 白名單管控。

struNote 畫面（平台 #352）：總覽（收案中個案依最後一次評估分成需要留意、今日待記錄、今日收案、今日已記錄）、個案清單、個案頁、成員頁；開評估表單時旁邊顯示個案摘要（收案內容＋上一次評估）。個管計畫可存在站台本機（`Storage=local`，預設）或倉儲（`shared`，院內外互通，平台 #351），由站台管理者設定。

tool：`online_case_workspaces`（唯讀）、`online_case_workspace_create`、`online_case_workspace_update`（兩段式，plan 就是閘門，不需要 app-plan.md；update 限主持人，只傳要改的參數，需要平台 2026-12-19 之後的版本把 `PUT cases/workspaces/{id}` 放進 strucmed-mcp 白名單，舊站台回 403）。**個案清單、總覽、成員名單、病人紀錄沒有 tool**（平台對 strucmed-mcp 的 token 回 403）：成員由主持人在 struNote「成員」頁管理。
