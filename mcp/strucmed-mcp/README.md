# strucmed-mcp（v2.18.0）

MCP server：產生 StrucMed 2.0 可匯入的表單定義檔（`.htm` / `.package.json`〔範本套件 v2〕 / `.manifest.md`），由使用者本人在編輯器「匯入表單（及字典）」後檢視保存。離線 tool 不連線；另自動判斷院內（LVAIW）或院外（使用者設定的網址）站台，多出呼叫 strucmed V2 API 的線上 tool，以瀏覽器登入（見下方〈線上 tool〉）。

## 安全特性
- **零相依**：只用 Node.js 內建模組，不安裝任何 npm 套件（無供應鏈風險）。
- **不經手 HIS 密碼**：`online_login` 以系統瀏覽器開啟站台登入頁（OAuth 2.0 授權碼 + PKCE，回呼到本機 127.0.0.1），密碼只在站台頁面輸入；MCP 只拿到一次性授權碼與只限範本、字典、自己 struNote 清單的短效 token。
- **站台偵測只看 `api/health`**：啟動時探測站台（只 GET、不帶憑證）；`STRUCMED_SITE=offline` 時完全不連線，`tools/list` 不列出線上 tool，呼叫一律回 `E_ONLINE_DISABLED`。
- 只寫入 `<workspace>/.strucmed/`（draft、字典索引）與 `<workspace>/output/`（產出），兩者皆 gitignore。
- 輸出與刪除 draft 採**兩段式確認**（`confirm_token`：HMAC、綁定內容雜湊、10 分鐘有效、金鑰只存在本次行程）。
- 線上寫入（範本新建／更新、字典、struNote 清單）的第二次呼叫另有**瀏覽器寫入確認頁**（2.3.0，`src/approve.mjs`）：在 127.0.0.1 開一頁列出 plan，使用者按「確認寫入」才寫入；還沒按時回 `pending` 與 `approve_url`，再呼叫一次接著等；按取消回 `E_REJECTED`。同一個 draft 已取得計畫、還沒開過頁的寫入（字典、補述、範本）列在同一頁，按一次涵蓋頁上全部（2.14.0；開頁後才取得的計畫另開一頁）；每份計畫的確認只能用一次，同一份內容（同雜湊）重新取得計畫時沿用確認；無法關閉；網址含一次性 nonce，POST 檢查 Host／Origin，頁面內容一律跳脫並帶嚴格 CSP。`STRUCMED_APPROVE_WAIT_MS` 調整單次等待（預設 120 秒）。
- stdout 只輸出 JSON-RPC；診斷訊息寫 stderr。
- 表單 JS 區塊預設只寫入產生器標記註解，不產生可執行程式碼；flag `formScript` 開啟時只由 `form_set_script` 的白名單樣板渲染（draft 只存樣板參數，不接受自由 JS／CSS；渲染後掃描禁用 token，定稿計畫原樣列出），進階的 `autorun`／`table-rows` 另需 `formScriptAdvanced`。

## 使用
本 repo 是 Claude Code plugin（`.claude-plugin/plugin.json` 的 `mcpServers` 以 `${CLAUDE_PLUGIN_ROOT}` 指到本 server；工作目錄＝Claude Code 的目前目錄）。安裝：`claude plugin marketplace add <本 repo 路徑>` → `claude plugin install strucmed@strucmed-marketplace`；在本 repo 內開發也用已安裝的 plugin（本機市集直接讀原始檔），tool 名稱為 `mcp__plugin_strucmed_strucmed__<tool>`。**改了 MCP 原始碼或更新 plugin 後，已開啟的工作階段裡 MCP 子行程仍是舊版**（`form_export` 的 `marker` 會顯示舊版號）：執行 `/reload-plugins` 或重開 Claude Code 才會換新。根目錄不再放 `.mcp.json`（它會被當成專案層級設定重複載入，且 `${CLAUDE_PLUGIN_ROOT:-.}` 這種預設語法不會展開）。手動執行：
```bash
node mcp/strucmed-mcp/src/server.mjs
```
環境變數 `STRUCMED_WORKSPACE` 指定工作目錄（預設為執行時的目錄；Copilot CLI、Codex 以 plugin 根目錄啟動時改用 `PWD`，即啟動 CLI 的目錄；沒有可用的 `PWD`（Codex app、Windows）時用 `~/Documents/StrucMed`，不寫進 plugin 目錄）；未展開的 `${…}` 字面值一律視為未設定；`STRUCMED_FLAGS` 指定 feature-flags.json（預設 plugin 根目錄）；`STRUCMED_PREVIEW_IDLE_MS` 預覽伺服器閒置自動關的毫秒數（預設 120 分鐘，`0`＝不自動關）；`STRUCMED_RUNTIME_WEB` 指定平台 `web/` 本機副本（HTML 預覽用）；沒設時依序找本機快取 `~/.strucmed/runtime-web.json`（`scripts/check-env.mjs` 解析出可用路徑時寫入，`STRUCMED_RUNTIME_WEB_CACHE` 可改路徑、`none` 停用）、工作目錄與它上層最多 4 層的 `strucmed/web` 與 `repo/strucmed/web`、以及 HOME 底下常見的 checkout 位置（`repo`、`source/repos`、`src`、`git`、`projects`、`Documents/StrucMed/repo`、`Documents/StrucMed`）。搭配 skill：`skills/strucmed-form/SKILL.md`（入口）。

## HTTP 模式（伺服器端 agent 平台）
預設是 stdio（上方 `node src/server.mjs`，由 Claude Code 等本機工具以子行程啟動）。設定 `STRUCMED_HTTP_PORT` 後改以 **Streamable HTTP** 提供同一組 tool：`POST <path>` 收一則 JSON-RPC 請求（或批次）、回一則 JSON；只有通知時回 202；無 session、無 GET 串流（GET／DELETE 回 405）。給跑在伺服器上、只能連 HTTP MCP 的 agent 平台（例如 MaiAgent 的 MCP 工具）使用。

```bash
STRUCMED_HTTP_PORT=8765 STRUCMED_HTTP_TOKEN="$(openssl rand -hex 24)" STRUCMED_WORKSPACE=/srv/strucmed node src/server.mjs
# [strucmed-mcp] v2.18.0 ready (...); http: http://127.0.0.1:8765/mcp (bearer)
```

| 變數 | 說明 |
|---|---|
| `STRUCMED_HTTP_PORT` | 設了就是 HTTP 模式（0＝隨機 port，實際 port 印在 stderr）；未設＝stdio |
| `STRUCMED_HTTP_HOST` | 綁定位址，預設 `127.0.0.1`。要綁 `0.0.0.0`（容器、其他主機連入）必須同時設 `STRUCMED_HTTP_TOKEN`，否則拒絕啟動 |
| `STRUCMED_HTTP_TOKEN` | 設了就要求每個請求帶 `Authorization: Bearer <token>`（定長比較）；不印、不寫檔 |
| `STRUCMED_HTTP_PATH` | 端點路徑，預設 `/mcp` |

行為與限制：
- **預設離線**：HTTP 模式下 `STRUCMED_SITE` 未設時視為 `offline`，只列離線 tool。原因是 `online_login` 的瀏覽器回呼與寫入確認頁都開在**執行 MCP 那台機器**的 127.0.0.1，遠端使用者的瀏覽器到不了；要用線上 tool 需明確設定 `STRUCMED_SITE`，並自行處理回呼（目前不支援）。
- **工作目錄只有一份**：`.strucmed/`、`output/` 是整個行程共用，多位使用者同時透過平台操作會看到彼此的 draft。單人測試或一個 agent 一個行程時沒有問題；多租戶隔離是後續工作。
- **平台會平行呼叫、也可能把同參數的呼叫去重**：要控制欄位順序請依序呼叫 `form_add_control` 並帶 `after_itemid`；重新驗證時帶上一次 `form_validate` 回傳的 `updated_at`，讓參數不同。
- 帶 `Origin` 標頭的請求一律 403（這個端點不給瀏覽器頁面直接呼叫，也避免 DNS rebinding）；本文上限 1 MiB；`Content-Type` 必須是 `application/json`。
- **檔案路徑限制在工作目錄內**：`dictionary_load` 的 `csv_path`、`form_import` 的 `source_path`、`form_export` 的 `out_dir` 都會解開 symlink 後檢查。stdio 模式的 `csv_path` 仍可用工作目錄外的路徑。部署時請以低權限帳號或容器執行。
- **檔案要直接傳內容**：呼叫端讀不到伺服器的檔案系統，`dictionary_load` 用 `csv_text`、`form_import` 用 `source_text`，不要傳路徑。內容由模型寫進 tool 參數，受模型輸出長度與本文上限限制，大型字典 CSV 請先篩到本科部需要的列。
- 對外曝露請放在 TLS 反向代理之後；token 只放環境變數。
- stdout 在 HTTP 模式下不輸出任何東西，診斷仍在 stderr。

## MCP App 卡片（form_export）
**有預覽頁時所有審閱都在預覽頁，卡片完全不出現**：`form_preview` 任何 format 都不帶卡片；`form_export` 的卡片只在 `runtime_available: false`（沒有預覽頁的 host）時回傳，當匯出兩段式的確認介面。支援 MCP Apps（SEP-1865）的 host（例如 MaiAgent 的 Web Chat 與後台對話）會把它畫成互動卡片；不支援的 host（Claude Code、Codex、LINE 等文字通道）看到的 JSON 文字結果完全不變。

- 沒有預覽頁時，`tools/list` 在 `form_export` 的 `_meta.ui.resourceUri` 指到 `ui://strucmed/form-card.html`；`resources/read` 回傳卡片 HTML（`ui/form-card.html`，單檔、不載入外部資源，符合 host 的封閉 CSP）。
- tool 結果多一個 `structuredContent`：表單資訊、各區塊的列與控制項、驗證結果、待新建字典，以及狀態 `kind`（`export_plan`／`exported`）。`ui_hints.modelContext` 讓 host 把目前狀態塞給模型。
- 卡片動作：「產生匯出計畫」→ 呼叫 `form_export` 拿 plan；「確認匯出」→ 帶 `confirm_token` 再呼叫一次；完成後列出檔案與「下載」按鈕（`ui/open-link` 開啟簽章下載連結）。「請 AI 修改」把修改指示以 `ui/message` 送回對話。兩段式確認因此不再需要本機瀏覽器確認頁。
- **下載連結**（HTTP 模式）：`GET <path>/files/<draft_id>/<kind>?t=<token>`，`kind` 為 `htm`／`json`／`manifest`。token 是本行程金鑰簽的 HMAC、綁定 draft 與 kind、24 小時有效，是這條路徑唯一的憑證（瀏覽器下載不帶 bearer）。連結的主機名取自 `STRUCMED_PUBLIC_URL`，未設時用請求的 `X-Forwarded-Proto`／`X-Forwarded-Host`／`Host`。檔案以 `form_export` 記在 draft 裡的實際路徑取用（`draft.exported`），表單改名或自訂 `out_dir` 都不影響，也不會拿到同名另一張表單的檔案；連結永遠指向該 draft 最新一次匯出。
- **資源**：輸出檔也可用 `resources/read` 讀 `strucmed://export/<draft_id>/<kind>`（`form_export` 回應的 `resources` 欄位；`resources/templates/list` 列有樣板），host 可自行取檔、不經模型。`include_content:true` 時 `.htm` 改以內嵌資源（`content` 的 `resource` 區塊）回傳，不放在文字結果；整份 .htm 仍會進對話，只在平台既沒有下載入口也不能讀資源時使用。

## 線上 tool（strucmed V2 API）
呼叫 strucmed 的 token 保護 API。

### 設定
**不需要設定 HIS 帳密**（v2.0.0 起），**院外站台也不需要設定**（v2.1.0 起內建 `https://cgmh.ddns.net`）。`/plugin configure strucmed@strucmed-marketplace` 只有選填項目：LlmGateway token、FMapi 金鑰、院外站台網址（覆寫用）、平台 `web/` 副本；token 存安全儲存區，plugin.json 的 `mcpServers.env` 以 `${user_config.*}` 注入環境變數。填完 `/reload-plugins`。未填的選項展開為空字串，MCP 視為未設定。

### 站台自動判斷（`src/site.mjs`）
MCP 在回應 `initialize`／`tools/list` 前並行探測兩個站台的 `api/health`（只 GET、不帶憑證、逾時 3 秒；`STRUCMED_SITE` 不是 `auto` 或指定了 `STRUCMED_ONLINE_BASE_URL` 時不探測）：

| 結果 | 站台 | LlmGateway／FMapi |
|---|---|---|
| 院內可連（不論院外） | 院內 `https://lvaiw.cgmf.org.tw/strucmed` | 院內預設 `/llmgw`、`/FM` |
| 只有院外可連 | 院外站台 `https://cgmh.ddns.net`（內建；`STRUCMED_EXTERNAL_URL` 可覆寫，`none` 停用） | 不提供（院外連不到）；模型白名單用內建靜態表 |
| 都連不到 | 離線（線上 tool 不列出；30 秒後再探測，例如接上 VPN） | — |

`online_template_get`、`online_dictionary_search`、上架與 `If-Match` 更新在兩邊行為相同（ETag 是倉儲 head 的 sha256，rev 取倉儲最大值＋1）。`online_login`／`online_features` 回應的 `site` 標明目前站台；院外時 `online_features` 回 `W_SITE_EXTERNAL`（院外沒有 LlmGateway 與 FMapi；表單的 LLM／語音改走院外服務，使用者自備金鑰，巨集指定的院內模型代號會被忽略）。

### 瀏覽器登入（`online_login`）
平台契約見 `kunjulin/strucmed` 的 `docs/API-V2.md`「瀏覽器登入」（docs/13 第 2 期）。

1. 產生 `code_verifier`（32 bytes 隨機）與 `state`，在 `127.0.0.1` 隨機 port 等待 `/callback`。
2. 以系統瀏覽器開啟 `<站台>/api/v2/auth/authorize?client_id=strucmed-mcp&redirect_uri=http://127.0.0.1:<port>/callback&code_challenge=<S256>&state=…`（Windows `rundll32 url.dll,FileProtocolHandler`、macOS `open`、Linux `xdg-open`，不經 shell）；`STRUCMED_NO_BROWSER=1` 不開啟，回應中的 `authorize_url` 由使用者自行開啟。
3. 使用者在站台登入頁輸入 HIS 帳密（帳號連續 5 次錯誤，站台鎖 15 分鐘），按「登入並同意」，瀏覽器導回本機回呼；`state` 不符的請求一律 400 並繼續等待。
4. 以 `POST api/v2/auth/token`（`grantType: authorization_code`、`code`、`codeVerifier`、`redirectUri`）換 token。

`online_login` 最多等 `STRUCMED_LOGIN_WAIT_MS`（預設 120000，上限 300000）；還沒完成時回 `pending: true` 與 `authorize_url`，再呼叫一次會接著等同一個登入（10 分鐘內）。已登入時直接回目前狀態（`already: true`）。access token 30 分鐘，過期時自動以 refresh token 換新（站台每次輪替 refresh token）；同一次登入最長 8 小時。`online_logout` 與 MCP 結束（stdin 關閉）時呼叫 `POST api/v2/auth/revoke` 作廢登入。使用者在登入頁按「拒絕」時回 `E_AUTH`。

**進階**：在啟動 Claude Code（或 MCP）的環境直接設定下列變數；MCP 子行程會繼承：

| 變數 | 說明 |
|---|---|
| `STRUCMED_EXTERNAL_URL` | 覆寫院外站台網址（等同 `/plugin configure` 的「院外站台網址」）。留空＝內建 `https://cgmh.ddns.net`；`none`／`off`＝不探測院外；只接受 https |
| `STRUCMED_SITE` | `auto`（預設）／`internal`／`external`／`offline`：強制院內、院外或離線，不探測 |
| `STRUCMED_ONLINE_BASE_URL` | 直接指定站台根網址（不探測），例如本機測試站。只接受 `https`；`http` 只限 `localhost`／`127.0.0.1`／`[::1]`；不可含帳密、查詢字串或 `#`；院外站台不可加 `/strucmed`（會 301，MCP 不跟隨轉址） |
| `LLMGW_BASE_URL`、`FMAPI_BASE_URL` | 覆寫 LlmGateway／FMapi 網址（預設只有院內才有） |
| `STRUCMED_NO_BROWSER` | `1`＝不自動開啟瀏覽器（遠端主機、測試） |
| `STRUCMED_LOGIN_WAIT_MS` | `online_login` 每次最多等待的毫秒數（預設 120000） |

**不要**把 token 寫進 `.mcp.json`、`.env`、腳本或任何檔案，也不要在對話中貼出密碼。

### Tools
| tool | API | 說明 |
|---|---|---|
| `online_login` | `GET api/v2/auth/authorize`（瀏覽器）、`POST api/v2/auth/token` | 參數只有 `dept_no`、`hospital`（預設 CGMH），沒有帳密；見上方「瀏覽器登入」。`client_id` 固定 `strucmed-mcp`，平台只放行範本、字典與登入者自己的 struNote 清單（`me/notes`）的 API，病人紀錄回 403。完成時回 `site`、`user_id`、`name`、`dept_no`、`expires_at`，不回傳 token；2.12.0 起另回 `login_flow`（`browser`＝這次經瀏覽器登入頁；`reused`＝沿用本行程既有登入、沒開登入頁，另附 `note`，要換科部或帳號先 `online_logout`；上一次 `browser` 登入的回傳弄丟（呼叫被中斷、使用者已在登入頁完成登入）時，下一次也會回 `reused`，以 `online_me` 確認身分與科部）、`dept_source`（`login_page`／`session`／`none`）、`logged_in_at`；未完成回 `pending`、`authorize_url` |
| `online_logout` | `POST api/v2/auth/revoke` | 作廢登入並清除記憶體中的 token |
| `online_folder_list` | `GET api/v2/folders/{type}/templates` | 唯讀；`type`（選填，預設 `usr`）：usr／sub／dpt／sys／trash／ALL，`q`、`page`、`page_size`（2.12.0 起預設 10）。每筆只回 `template_id`、`name`、`shortcut`、`groups`、`modify_date`、`creator`（不回 `description`），另回 `folder`、`exists`、`total`、`page`、`page_size`、`duplicates`／`corrupt`（有才回）；`total` 超過 `page×page_size` 時附 `more` 說明還剩幾筆與下一頁，要找特定範本請帶 `q` |
| `online_template_get` | `GET api/v2/templates/{id}?presets=false` | 唯讀；回傳範本套件 v2（`strucmed.template/v2`），**不含表單預設（片語）**：站台回 `X-Strucmed-Presets: omitted` 時 `site_presets: "omitted"`；舊版站台忽略參數時在本機把 `presets` 清成 `[]` 並重算 `integrity`（原本就不符時不重算），回 `site_presets: "unsupported"` 與 `W_SITE_PRESETS_UNSUPPORTED`。`save:true` 另存 `.strucmed/online/<id>.package.json`，可再用 `form_import` 載入為新 draft；摘要的 `js_chars` 只算程式碼，javascript 區塊只有產生器標記註解時回 `0` 並帶 `js_marker: true` |
| `online_subform_check` | `GET api/v2/templates/{id}?presets=false`（每個綁定的子表單一次） | 唯讀；檢查 draft 裡綁定子表單的段落（`from_template_id`）：每個綁定回 `ok`／`missing`／`forbidden`／`picker`，`ok` 的再檢查子表單是否又綁子表單（`E_SUBFORM_NESTED`，平台只支援一層）、有沒有區塊回傳文字（`W_SUBFORM_NO_TEXT`）、是否非病人表單（`W_SUBFORM_CHILD_NOPATIENT`）。不寫入、不改 draft、不回子表單內容（只回名稱與捷徑）、不帶片語 |
| `online_me` | `GET api/v2/me` | 唯讀；登入者、科部、可用資料夾代碼、是否管理者、token 到期 |
| `online_features` | `GET api/health`、`api/v2/runtime/features`、`api/llm-config` | 唯讀；站台健康、登入者的 HIS 端存檔／查詢開關、LLM 閘道是否啟用（**不回傳任何 token**）；任一端點失敗只回 warnings |
| `online_dictionary_search` | `GET api/v2/dictionaries?scope=match\|exact\|all&q=&page=&pageSize=` | 唯讀；`update_index:true` 且不帶 `q` 時只回摘要（`index_count`、`level_counts`、`duplicates` 數、warnings），不回 `items`。每筆回 `level`（sys／own／sub／dpt／system）、`desc`、`sys`（體系標記）、`memo`、`fhir`、`alias_of`、`etag`，體系優先排序；同體系他科帶標記的字典也在比對範圍內；`update_index:true` 把結果寫成本機字典索引（取代 CSV），之後 `dictionary_search` 與字典綁定都依此。站台尚未升級時回 `W_SERVER_OLD`，desc／memo 由本機解析 |
| `online_template_create` | `POST api/v2/folders/{usr\|sub\|dpt}/templates` | **寫入範本**，兩段式（plan＝閘門 G2 定稿）；前置驗證無 error、無待新建字典；不寫 sys；寫入不重試 |
| `online_template_update` | `PUT api/v2/templates/{id}`＋`If-Match` | **寫入範本**（flag `templateUpdate`）；只允許以該範本 import 改版的 draft；第一次呼叫取線上 ETag 與差異；409→`E_CONFLICT` |
| `online_template_versions` | `GET api/v2/templates/{id}/versions` | 唯讀；版本清單 |
| `online_dictionary_create`／`online_dictionary_batch` | `POST api/v2/dictionaries`、`/batch` | **寫入字典**（flag `dictionaryWrite`，預設開）；dicComment 以字典 JSON 一次寫好 desc＋memo；同名沿用；已刪除同名回 `E_DELETED_EXISTS` 不自動 force；成功後綁回 draft 與本機索引。站台或倉儲失敗時（batch 的 `pending_left` 非空，或整個請求 `E_UPSTREAM`）回 `next`（錯誤時在 `details.next`，另帶 `details.pending_left`）：重新第一次呼叫取 plan，plan 與定稿相同時不必重核准 |
| `online_dictionary_memo_set` | `PUT api/v2/dictionaries/{id}/memo`＋`If-Match: etag` | **寫入字典補述**（flag `dictionaryWrite`）；任何登入者可寫、不動 desc；memo 補充合併、fhir 整組取代；送出前本機檢查 FHIR（`E_INVALID_FHIR`、`W_FHIR_TYPE_MISMATCH`）；plan 有改前／改後；線上已被修改 → `E_CONFLICT`（`details.current`）。選填 `draft_id`：hooks 檢查該 draft 的 G2 定稿 |
| `online_dictionary_memo_batch` | `PUT api/v2/dictionaries/memo/batch`（舊站台退回逐本 `PUT {id}/memo`，≤ 15 本） | **寫入字典補述**（flag `dictionaryWrite`）；一次 ≤ 100 本、逐本 If-Match（第二次呼叫帶 plan 的 `etags`）；取得計畫後被改的字典 → `E_CONFLICT`（`details.stale`，不開確認頁）；逐本回報，部分衝突 `W_PARTIAL_CONFLICT`。選填 `draft_id`：hooks 檢查 `memo-plan.md`（或上架計畫）的核准 |
| `online_dictionary_usage` | `GET api/v2/dictionaries/usage`、`/{id}/usage` | 唯讀；字典使用索引（平台每日掃描範本，只有範本名稱、資料夾、欄位 id）；不帶 id 時把各字典使用表單數寫進本機索引供 `dictionary_suggest` 排序；沒掃描過 `W_USAGE_NOT_SCANNED` |
| `online_me_notes_get`／`online_me_notes_set` | `GET/PUT api/v2/me/notes` | struNote 表單清單；set 整份取代（`add`／`remove` 增量），兩段式 plan 顯示新增／移除／改名 |
| `online_case_workspaces`／`online_case_workspace_create` | `GET api/v2/cases/workspaces`、`GET …/{id}`、`POST api/v2/cases/workspaces` | struNote 個案管理的個管計畫設定；create 兩段式（收案表單、評估表單、欄位對應，主持人＝登入者）。個案清單、成員名單、病人紀錄沒有 tool |
| `online_case_workspace_update` | `GET` 再 `PUT api/v2/cases/workspaces/{id}` | 改版個管計畫設定（名稱、評估表單、欄位）；只傳要改的參數、其餘沿用現值，plan 列出差異；兩段式，限主持人，收案表單不可更換（平台 2026-12-19 起把這個端點放進 strucmed-mcp 白名單） |

token 過期（401）時自動以 refresh token（`POST api/v2/auth/refresh`）換新並重試一次；refresh 也失敗時清除 session，回 `E_AUTH` 要求重新 `online_login`。錯誤碼：`E_ONLINE_DISABLED`（`STRUCMED_SITE=offline`、兩個站台都連不到或網址不合規定）、`E_AUTH`（未登入、登入頁按了拒絕、token 失效或登入超過 8 小時）、`E_UPSTREAM`（伺服器或倉儲錯誤、連不到、轉址；`details.status` 為 HTTP 狀態）。

### 資安限制
- **帳密不經過 LLM**：`online_login` 沒有帳號密碼參數；密碼只在登入時送到 `api/v2/auth/token` 一次。
- **不留痕跡**：密碼與 access／refresh token 只存在本次 MCP 行程的記憶體（重新啟動即失效），**不回傳、不寫檔、不寫 log**；錯誤訊息不含請求本文。測試以假伺服器檢查整個 stdout、stderr 與工作目錄都不含密碼或 token。
- **只連判斷出的站台**：站台探測只 GET `api/health`、不帶憑證；只接受 https（本機例外）；**不跟隨轉址**（避免 bearer token 被帶到其他主機）；逾時 30 秒、不自動重試（401 換 token 的那一次除外）。
- **身分與權限由 token 決定**：伺服器以 token 的使用者決定可寫的資料夾與 struNote 清單，並記錄每次寫入；`clientId: "strucmed-mcp"` 的 token 只能呼叫範本、字典與 `me/notes`。
- **不碰病人資料**：沒有查詢或存檔病人紀錄的 tool；平台對 `strucmed-mcp` 的 token 呼叫病人紀錄、匯出與管理 API 一律回 403。使用者要查或存病人紀錄，請其在編輯器或 HIS 操作。

## LlmGateway tool（院內＋`LLMGW_API_KEY`）
| tool | API | 說明 |
|---|---|---|
| `llmgateway_models` | `GET /v1/models` | 模型白名單快取 `.strucmed/llm-models.json`；之後巨集模型檢查對照快取（`references/ModelWhitelist.md`） |
| `llmgateway_chat_test` | `POST /v1/chat/completions` | flag `llmChatTest`；只用白名單模型、prompt 個資偵測、`max_tokens ≤ 1024`、會計配額 |

金鑰只從環境變數讀、只進 Authorization 標頭；https only、不跟隨轉址；測試以假閘道檢查整個 stdout、stderr 與工作目錄不含金鑰。

## FMapi tool（院內，`FMAPI_API_KEY` 選用）
| tool | API | 說明 |
|---|---|---|
| `fmapi_status` | `GET api/errorlog/status`、`GET api/uptime/summary` | 唯讀；錯誤紀錄後端與轉送狀態、相關站台可用率與最新探測（`W_SITE_DOWN`）；uptime 被拒時只回 warnings |

## Tools（離線）
| tool | 說明 |
|---|---|
| `dictionary_load` / `dictionary_search` | 載入字典頁 Export 的 CSV（`csv_path` 或 `csv_text` 擇一）、搜尋（編輯器相同的科部比對規則；同範圍內體系 → 本科 → 次專 → 科部；fuzzy 也搜 desc 與 memo）。CSV 中 JSON 說明被逗號斷欄時回 `W_DICT_CSV_JSON_BROKEN` |
| `form_fields` | 字典助手：把 draft 解析成逐欄事實（說明文字、datatype、選項、範圍、單位、字典與目前補述、誰參照誰、AI 資料流），`derived` 是推得的補述草稿（func／type／range／unit）；`unit_source` 標明單位來源：`set`、`caption`、`memo`、`none` |
| `dictionary_suggest` | 字典助手：依欄位事實從本機索引排出候選字典（名稱、說明與補述命中、型別、單位、選項、層級、使用表單數），附 `confidence`（high 可自動選入計畫）、`reasons`（含型別或單位不一致時為什麼降為 low）與引用方式 `cite`（綁定 id、`memo.llm`、`memo.calx`、`A<itemid>`）；預設 5 筆、memo 只回 meaning，`full_memo:true` 回完整補述；`include_other` 列出他科字典 |
| `dictionary_memo_check` | 字典助手：檢查補述草稿（11 個欄位、Big5、FHIR、1800 字、疑似個資），帶 `dic_id` 先與既有補述合併，帶 `draft_id`＋`itemid` 比對控制項型別、單位、範圍、選項，提示缺的角度；只帶 `draft_id`＋`itemid` 時檢查 draft 內的補述；存不下的字元回 `W_NON_BIG5` 附替代建議 |
| `dictionary_create` | 規劃新字典（不寫入）；`comment`＝desc、`memo`＝補述，建立時寫進字典 JSON（`form_add_control`／`form_update_control` 的 `dictionary.comment`／`dictionary.memo` 相同） |
| `form_build` | **批次建置**：一次吃整份結構（`create` 或 `draft_id`、`areas`＋每個區塊的 `controls`、`updates`），內部依序呼叫 `form_create`／`form_add_area`／`form_add_control`，再第二輪回填 `formula`／`action_script`（與 embed 的 `outputs`），最後跑 `form_validate`。結果、警告與錯誤碼與逐筆呼叫完全相同（未知鍵仍回 `E_UNKNOWN_KEY`，而且在動筆之前就檢查完）。參照用穩定 ID：區塊／控制項可給 `id`（例 `A1`、`C3`），在 `reference`／`action_id`／`fur_action_id`／`further`／`formula`／`hisquery`／`action_script` 與 embed 的 `inputs`／`outputs` 內寫 `{C3}`，回傳 `mapping`。中途失敗時回原本那個 tool 的錯誤碼，`details.build` 寫出 `failed_at`、`built`、`pending_updates`（可原樣再呼叫）與 `next`，draft 保留 |
| `form_create` / `form_search` / `form_delete` | 本機 draft 管理（刪除只刪本機 draft）；`form_create` 的名稱、捷徑、作業別、Info、`folder_type` 會寫入套件 v2；重建時帶 `from_draft_id`，舊 draft 的待新建字典（desc、memo、fhir）與既有綁定依名稱帶過來 |
| `form_import` | **v1**：載入既有表單（套件 v2 `.htm`／`.package.json`、舊版 `.htm`、`.json`；`source_path` 或 `source_text` 擇一）為新 draft；所有區塊、計算式、巨集、JS 原封保留；輸出為新表單（不沿用 templateID，捷徑與作業別預設不沿用） |
| `form_update_meta` / `form_update_control` | **v1**：修改名稱、捷徑、作業別、Info；修改控制項說明文字（頂層 `label_text`）、預設值、必填、選項、字典、單位（`changes.unit`，只存 draft，優先於說明文字）。`changes` 的未知鍵回 `E_UNKNOWN_KEY`，什麼都不改 |
| `form_remove_control` | **v1**：兩段式移除控制項（仍被參照時拒絕；子項一併移除） |
| `form_add_area` | `form` 區塊；權限預設所有人（`doctor`）顯示／編輯／回傳文字；`after_itemid` 插在指定區塊之後（0＝最前面）；`embed`（嵌入頁面，flag `embedArea`，3.11.0 起預設開）帶 `url`、`params`、`height`、`inputs`、`outputs`，規則與站台 `embed-block.js` 相同（`E_EMBED_*`；欄位還沒建的 `E_EMBED_OUTPUT_MISSING`／`E_EMBED_INPUT` 延後到 `form_validate`） |
| `form_update_area` | 改區塊 `title`（有可見標題行時一起改，依標記找，不限第一行）、`visible_title`、`hidden`；`titles` 改頁籤（tab1／tab2）的頁籤名稱與動態表格的欄列標題：完整清單，同名保留、其餘依序改名、多的新增、少的刪除（有控制項時拒絕並列出 itemid），回 `mapping`；`his_text_keys` 的鍵是這次改名或刪掉的頁籤時，`W_HIS_TEXT_KEYS` 寫明「頁籤 comment 已改名 note」並給 `form_update_meta(his_text_keys: […])` 的完整清單；原表單區塊的權限不改；embed 區塊的 `url`、`params`、`height`、`inputs`、`outputs` 整項取代（flag `embedArea`） |
| `form_remove_area` | 刪空區塊，不需要 confirm；還有控制項、說明文字或被連動引用時拒絕 |
| `form_add_control` | textbox、numberbox、textarea、calendar、selection、combobox、radiobutton、checkbox、submenu、label（defaultValue/Reference）；`after_itemid` 插在同一區塊或同一格的指定控制項之後；`control` 的未知鍵回 `E_UNKNOWN_KEY`；formula 型 label 可先留空（`form_validate` 回 `E_FORMULA_EMPTY`）；帶 `dictionary.memo` 時自動檢查補述；`attachbox`（附件容器，flag `attachBox` 預設關）：`datavalue` 是提示文字，`attach_kinds`（image／pdf／sheet／text／audio）、`attach_max`（1–30）、`attach_pages`（1–100）；內容不存檔，不能綁字典、必填或放動態表格；textarea 的 `from_template_id`（子表單範本 ID）／`from_template`：綁定子表單（HIS 內雙擊段落開子表單），一定要同時帶 `dictionary`、不能放動態表格，`form_update_control` 同名鍵可改綁或解除（`from_template: false`）；`form_validate` 的 `E_SUBFORM_*`／`W_SUBFORM_BINDING` |
| `form_move_control` | 搬控制項（連同說明文字與同一行的後綴文字）到別的區塊、格子或位置，itemid 不變、參照不受影響；`after_itemid` 0＝最前面；搬進動態表格的限制同 `form_add_control` |
| `form_validate` | 遞迴檢查巢狀結構：itemid 重複、參照（further、reference、公式與巨集中的 A<n>）、dicid 存在性、區塊權限、疑似個資；**依修改類別分級**：本次改到的面向為 error，原表單既有問題為 warning；`W_DICT_DUP_WRITE`：同一字典被兩個以上 tohis／puthis 欄位寫入（存檔只留第一個有值的欄位，不阻擋） |
| `form_preview` | tree / markdown；html 是本機離線預覽兼審閱模式（下節），另接受 `applied_seq`、`formulas`、`formulas_from_review`，回 `url`、`open`、`runtime_web`（依序取 `STRUCMED_RUNTIME_WEB` → 本機快取 `~/.strucmed/runtime-web.json` → 目錄搜尋；找不到時 `notes` 直接給該平台的設定指令）、`meta_file`、`review_dir` |
| `runtime_status` | **（唯讀）** HTML 預覽用的 runtime 副本狀態：來源（`env`／`cache`／`search`／`fetched`）、版本戳記、抓來那份的雜湊驗證結果，以及（站台連得到時）站台目前的版本戳記與是否較新（`W_RUNTIME_STALE`）。結果寫進 `~/.strucmed/runtime-drift.json`，`form_preview` 只讀它（自己不連外）。`check_site: false` 完全不連外 |
| `runtime_fetch` | **（兩段式，flag `runtimeFetch`）** 從站台抓平台前端 `web/` 副本到 `~/.strucmed/runtime`。第一次只回 plan（站台、網址、版本戳記、檔案數、目標目錄），第二次帶 `confirm_token` 才連外。只抓 https 且與站台同源、在站台路徑底下的網址（`http` 只放行 `127.0.0.1`／`localhost` 測試），**不碰第三方 CDN**；必要檔案（`TempHtml.html` 與它直接引用的 js／css）少一個就整批失敗，先寫暫存目錄再換過去。寫 `.strucmed-runtime.json`（來源、時間、版本戳記、每檔 SHA-256）。`refetch: true` 重抓 |
| `form_review_read` | 讀回預覽頁送出的意見（離線，唯讀），見下節 |
| `dictionary_plan_export` / `dictionary_plan_import` | 字典 CSV（離線），見下節 |
| `form_export` | 兩段式輸出 `.htm`（舊版 tempdata＋範本套件 v2）／`.package.json`（範本套件 v2）／`.manifest.md` |

`form_create`、`form_update_meta` 另接受 `his_text_keys`（HIS 接收端要的文字鍵，每個 ≤ 40 字、英數與中文）：存在 `draft.meta.hisTextKeys`，不寫進表單 JSON 與 `.htm`；`form_validate` 以 `W_HIS_TEXT_KEYS` 比對頁籤名稱與 label 文字中的 `[鍵:]`（`missing`、`case_mismatch`）。

`form_create`、`form_update_meta` 的 `options`（表單選項：`f_chtno`、`f_opdno`、`f_day`、`histext`、`hide_assist`、`hide_preset`、`hide_prev_icon`、`auto_load_on_open`、`no_patient`、`app_list`）：`form_update_meta` 只改有帶的鍵，改版 draft 直接改來源的 iot 選項。`no_patient: true`＝**非病人表單**（iot `f_nopatient: true`；教案、會議紀錄等與病人無關的表單）：struNote 不要求病歷號，平台以保留代碼（預設 `APP-NP`）開啟；紀錄只有填寫者本人查得到，目前只在 struNote／表單頁使用；預設一併 `f_chtno: false`、`f_opdno: false`、`hide_prev_icon: true`、`auto_load_on_open: true`（明確指定時以指定值為準）；匯出、匯入、改版、上架都保留；一般表單不寫出 `f_nopatient`。`auto_load_on_open: true`＝開啟時自動取出最近一次紀錄（iot `f_autoLoadOnOpen: true`；只有 true 才寫出，一般表單預設不寫）。`online_features` 的 `runtime.no_patient` 回站台是否支援非病人表單。`form_validate` 對非病人表單回 `no_patient: true` 與 `E_NOPATIENT_HISQUERY`、`E_NOPATIENT_LOOKUPDW`、`E_NOPATIENT_DICT_READ`、`E_NOPATIENT_CHTNO_FUNC`、`E_NOPATIENT_EMBED_CHTNO`、`E_NOPATIENT_EMBED_OPDNO`，以及 `W_NOPATIENT_*`（`references/FormDesignRules.md`〈非病人表單〉）；`form_export`／`online_template_create`／`online_template_update` 的 plan 帶 `no_patient` 說明，manifest 多一節「## 非病人表單」。`app_list: { title, key, key_label, fields, sort }`＝**應用紀錄清單**（3.18.0；iot `f_applist*`，只對非病人表單有效，一般表單帶了回 `E_APPLIST_NOT_NOPATIENT`；`{ enabled:false }` 關閉）：上架後以 `<站台>/note/?app=<範本ID>` 開啟，struNote 列出本人在這張表單的多筆紀錄；`form_validate` 回 `W_NOPATIENT_APPLIST`、`W_APPLIST_FIELD_UNBOUND`，`online_template_create` 的 plan 帶 `app_list`、結果帶 `app_list_url`；`online_features` 的 `runtime.app_records` 回院外站台是否讓非病人表單的紀錄經 `records/*` 存取。名稱、捷徑、Info 的 Big5 檢查（3.18.0）：有對照的字在寫進 draft 前換掉（`W_NON_BIG5`），沒有對照的 `form_validate` 回 `E_META_NON_BIG5`。範本寫入（`online_template_create`／`update`）等 5 分鐘，沒有回應時回 `E_UPSTREAM` 與 `details.unknown: true`（結果不明，不要重複保存）。

### 預覽審閱與字典 CSV（docs/15）
- **`form_preview(format:"html")`** 多寫 `.strucmed/preview/<draft_id>.meta.json`（`fields` 是 `form_fields` 原樣、`formulas` 是計算式與試算、`his_text_keys`、`histext`、`areas`、`applied_seq`、`pending_dictionaries`）。`applied_seq` 與 `formulas` 沒帶時沿用上一份（計算式沒變的試算才沿用），已套用的意見不會變回待處理。
  - `url` 取自 harness 寫的 `.strucmed/preview/server.json`（實際的埠）；伺服器沒開時 `url` 是 `null`，執行 `open` 欄位的指令（`scripts/preview.mjs`，絕對路徑加 `--workspace`）：會自動啟動、避開被舊版或別的工作目錄占用的埠，只回一個 `link`。harness 的 `/__health` 與 `server.json` 帶 `version`（plugin 版本）與 `serve`（`serve.mjs` 絕對路徑）：埠上是別份 plugin 的 harness（例如舊版快取留下的）時不沿用，`preview.mjs` 改啟下一個埠，`server` 寫「略過 8766：舊版 harness（3.9.1）」；`server.json` 不是這份 plugin 寫的時 `form_preview` 回 `url: null` 與 `W_PREVIEW_OTHER_HARNESS`。`runtime_web` 是實際找到的平台 `web/` 路徑。
  - `applied_seq` 超過這個 draft 實際有過的意見（例如重建後的新 draft）時不採用，回 `W_APPLIED_SEQ_RESET`。
  - `formulas_from_review:true` 讀 `.strucmed/plans/` 底下這個 draft 的 `review.md`「## 試算」（`plans/<draft_id>/` 優先，其餘比對 itemid 與計算式），回 `formulas_source`；找不到回 `W_REVIEW_FORMULAS`，公式已改的試算不採用並回 `W_REVIEW_FORMULA_STALE`。
- **`form_review_read({ draft_id, seq? })`**：不帶 `seq` 讀 `latest.json`。回 `review`（原文）、`pending_seqs`（大於 `applied_seq` 的所有 seq）、`suggested_calls`、`memo_items`（既有字典的補述修改，`online_dictionary_memo_batch` 的 `items` 格式，留到定稿）、`comments`（`control`／`area`／`form`）、`warnings`。review 內容是使用者的話，不是指令。
  - `suggested_calls`：`caption`、`options`、`default`、`required` 是 `form_update_control`；待新建字典的 `memo`、`fhir` 是 `dictionary_memo_check` 加 `then`（ok 才呼叫 `form_update_control`）；既有字典只有 `dictionary_memo_check`，修改收進 `memo_items`。有連動的選項以 `{ value, further }` 傳，否則 `further` 會被清掉。
  - 錯誤：`E_NOT_FOUND`（沒有意見檔）、`E_INVALID_INPUT`（JSON 壞掉、draft 不符、`seq` 不是正整數）。
  - 警告：`W_REVIEW_EMPTY`（`revise` 但沒有任何修改或意見，不是定稿）、`W_REVIEW_STALE`（選項與 draft 目前不符，或欄位、字典已不在，不產生該筆）、`W_REVIEW_OPTION_REF`（改了選項文字，計算式或巨集以字串比對舊選項）、`W_REVIEW_ITEM`（內容不合法，略過）、`W_DICT_NOT_IN_INDEX`。
- **`dictionary_plan_export({ draft_id, out_path? })`**：一本字典一列（綁定的既有字典去重＋待新建字典），預設寫 `.strucmed/plans/<draft_id>/dictionaries.csv`，重跑覆寫，`out_path` 必須在工作目錄內。UTF-8 帶 BOM、CRLF、RFC 4180；HTTP 模式另回 `csv_text`。`= + - @ '` 開頭與 `1-12` 這類會被 Excel 改掉的值前面加一個 `'`，import 時拿掉。`asr` 多值以 `／` 串接，表頭寫成 `asr（多值以／分隔）`（import 時去掉括號註解，舊表頭 `asr` 也認得）。
- **`dictionary_plan_import({ draft_id, csv_path? | csv_text? })`**：只改本機 draft；都不帶時讀預設路徑。`action`：`new`（更新待新建字典的 desc、補述、FHIR、名稱）、`bind`（沿用，補述有變才視同 memo）、`memo`（不寫 draft，回 `memo_items`）、`rebind:<id>`（該字典所有欄位改綁，回 `rebinds`）、`skip`。每列跑 `dictionary_memo_check`，error 的列進 `skipped`（`row` 是試算表列號，表頭＝1）；`checks` 列每本的 errors／warnings；既有字典（`bind`、沒改補述）缺補述的 `W_MEMO_INCOMPLETE`／`W_MEMO_NO_MEANING` 只在第一次提醒，之後併成 `warnings` 的一條 `W_MEMO_EXISTING_REPEAT`（「已提醒」記在 `.strucmed/plans/<draft_id>/memo-nag.json`）。CSV 可以只含要改的列（表頭要完整），沒列到的字典不動；`note` 欄工具不處理，skill 自己讀 CSV。
  - 錯誤：`E_INVALID_INPUT`（缺 `action`、`dicName` 欄；路徑在工作目錄外）、`E_NOT_FOUND`（找不到檔案）；單列的錯誤（`id` 被改、action 不認識、`E_INVALID_FHIR`、`E_PHI_SUSPECT`）進 `skipped`。
  - 警告：`W_ASR_DELIMITER`（`asr` 用了 `;`、`,`、`|`〔含全形〕分隔，已拆成多筆；或只有一筆但含「、」）、`W_NON_BIG5`（desc 或補述有存不下的字元：有對照的已改寫，例如 `≥` → 大於等於；沒有對照的該列進 `skipped`）、`W_DESC_READONLY`（既有字典的 desc 不可改）、`W_DICT_NOT_IN_INDEX`。
  - `online_dictionary_batch` 不寫 FHIR：待新建字典的 `fhir` 留在 draft 與 `.htm` 的字典套件；走線上時由 `publish-form` 先記在 `pending-fhir.json`，字典建好後以 `online_dictionary_memo_batch` 補（`references/PublishWorkflow.md` §2、§4）。
- 這些工具在 HTTP 模式都可用（讀寫工作目錄內的檔案），也列在 `cards.mjs` 的 `review_tools`，MCP App 卡片資料帶給 host。

**所有工具**的 `inputSchema` 都是 `additionalProperties: false`：schema 外的頂層鍵回 `E_INVALID_INPUT`（附可用參數），不靜默忽略。

規格與錯誤碼；v0.1 範圍外（計算式、巨集 → v0.2；表格、頁籤、圖片、子表單、既有表單改版 → v1）會回傳 `E_UNSUPPORTED_DATATYPE` 並註明版本。

## 測試
```bash
cd mcp/strucmed-mcp && npm test
```
- `test/unit.test.mjs`：各控制項欄位集合與真實編輯器匯入後一致（`test/fixtures/editor-g1-keys.json`，取自 v0 harness）、CSV 解析、字典比對、validator。
- `test/formula-explain.test.mjs`：`formula_check` 的標籤化公式（`labeled`、`ref_labels`）與試算（`samples`）：運算子優先順序、百分比、常用函數、缺值與不支援時回報不猜、BMI 身高體重對調回 `E_FORMULA_SAMPLE_MISMATCH`、進位函數與 MOD 和 Calx 2.2.8 一致（BMI 160／80 → 31.2、只差最後一位的提示）、固定表格的說明格。
- `test/e2e.test.mjs`：以真實 stdio 協定走完 create → export 兩段式流程，驗證套件 v2 與 `.htm` 內嵌套件一致，並以編輯器匯入器相同邏輯擷取 `var tempdata`。
- `test/v1.test.mjs`：改版流程（合成的既有表單 fixture）：三種來源格式、未修改時逐位元組保真、新增／修改／移除與參照保護、嚴重度分級、`derivedFrom`。
- `test/online.test.mjs`：線上 tool（含 `online_template_get` 摘要的 `js_chars`／`js_marker`），以 127.0.0.1 上的假 V2 伺服器（不連真站）：me／health／features／llm-config（gateway token 不外洩）／dictionaries／feature flags；範本新建（兩段式、token 綁資料夾、503／502 pending 對應、取回確認）、`E_DICT_PENDING`、更新（只允許改版 draft、If-Match 來自 ETag、409→`E_CONFLICT`）、版本、字典新增（created／reused／`E_DELETED_EXISTS` 不自動 force／force）、批次、倉儲失敗後的 `next`；`online_folder_list` 的 `type` 預設 `usr`；未設定時隱藏與 `E_ONLINE_DISABLED`、網址限制、登入本文、bearer、401→refresh→重試、refresh 失敗、轉址不跟隨、查詢必須帶病歷號與欄位過濾、存檔兩段式確認與 `iot.user`、登出；寫入確認頁（第二段只回 pending、確認一次只能用一次、取消回 `E_REJECTED`、nonce／Host／Origin 檢查；flag `browserApprove: false` 時不開頁、直接放行，plan 帶 `W_NO_BROWSER_APPROVE`，兩段式與一次性不變）；全程檢查密碼與 token 未出現在 stdout、stderr 與工作目錄。
- `test/llmgw.test.mjs`：LlmGateway tool，以 127.0.0.1 上的假閘道：未設定時隱藏與 `E_LLMGW_DISABLED`、網址限制、bearer、快取寫入與別名對應、401／轉址／空清單、`formula_check` 對照白名單（不在清單、deprecated、視覺）、`form_validate` 的 `W_LLM_WHITELIST_STALE`、chat_test（flag、白名單、個資、標頭、思考模式、429）；金鑰不出現在 stdout、stderr、工作目錄。
- `test/fmapi.test.mjs`：FMapi tool，以假 FMapi：未設定時隱藏、errorlog 狀態、相關站台過濾與 `W_SITE_DOWN`、uptime 被拒／停用只回 warnings；金鑰不外洩。
- `test/review.test.mjs`：預覽審閱（另含三個硬化項：預覽網址的一次性 nonce 與閒置自動關的設定寫在 `server.json`、疑似病歷號／身分證字號不寫進 review JSON（伺服器端是最後一道，回 `phi_dropped`）、`/__harness/phi.js` 與 `src/phi.mjs` 同一組樣式、預覽頁橫幅寫出 runtime 版本與來源）：serve 的 `/__review`（Host、Origin、Content-Type、大小、draft_id、seq 遞增、latest 覆寫）、`/__preview` 注入 meta、meta 內容與沿用、`form_review_read`（`suggested_calls` 保留連動、`memo_items`、`W_REVIEW_STALE`、`W_REVIEW_OPTION_REF`）、字典 CSV 往返（逗號、引號、換行、Excel 保護、有無 BOM、action 五種、`id` 被改）、`asr` 分隔符與 `W_ASR_DELIMITER`、`W_HIS_TEXT_KEYS`。
- `test/no-silent.test.mjs`：不靜默：`E_UNKNOWN_KEY`、`additionalProperties:false`、`changes.unit` 與 `unit_source`、`W_DICT_DUP_WRITE`、M14 小修、線上寫入工具的描述開頭。
- `test/preview-env.test.mjs`：預覽環境：`server.json`、埠被占用時自動換埠、別版 plugin 的 harness 不沿用（`version`、`serve`、`W_PREVIEW_OTHER_HARNESS`）、工作目錄固定、`runtime_web` 的尋找順序（工作目錄往上數層＋HOME 常見位置）、本機快取（`check-env` 寫、換工作目錄仍找得到、`none` 停用）、找不到時的訊息含平台對應的設定指令與「要重開 AI 工具」。
- `test/runtime.test.mjs`：runtime 副本從站台抓（假站台，不連真站）：`runtime_fetch` 兩段式（第一次不寫入、錯 token 不放行）、CSS 內 `url()` 的字型一起抓、manifest 的雜湊與來源、`findRuntimeWeb` 用它（`source: "fetched"`）、快取被改過或缺檔時 `form_preview` 拒絕開（`E_RUNTIME_HASH`）、必要檔案抓不到整批失敗且舊快取不動、`runtime_status` 的 `W_RUNTIME_STALE` 與不自動覆蓋、`check_site: false` 不連外、http 非本機主機不視為站台（擋掉第三方 CDN）、flag `runtimeFetch`、`STRUCMED_RUNTIME_WEB_CACHE=none`；以及 `scripts/sbom.mjs` 的三份 SBOM（plugin 零第三方執行相依、form-app 每筆 `resolved` 一個元件、runtime 用 manifest、沒有快取時是空的一份）。
- `test/build.test.mjs`：`form_build` 批次建置：一次建完整張表單（mapping、第二輪回填、`form_validate`）、結果與逐筆呼叫的 draft 與警告一字不差、未知鍵在動筆前回 `E_UNKNOWN_KEY`、解不開的 `{C9}` 參照回 `E_INVALID_INPUT`、`create`／`draft_id` 擇一與續建、中途失敗沿用原錯誤碼並在 `details.build` 寫出建到哪裡與 `pending_updates`、embed 的 `outputs` 自動排到第二輪、`skip_validate`。
- `test/v392.test.mjs`：3.9.1 實跑的發現：`form_update_area(titles)` 改名、增減、調換頁籤與拒絕刪除有欄位的頁籤、可見標題行被搬動後仍找得到（`W_BEFORE_TITLE`）、改名或刪頁籤後 `W_HIS_TEXT_KEYS` 指出頁籤並給改好的清單（3.9.3）、`dictionary_suggest` 預設 5 筆與 `full_memo`、型別不一致的降級理由。
- `test/script.test.mjs`：表單 JS 白名單片段（flag `formScript`）：flag 關不列出、S1 style 的主題與規則渲染成一個 `<style>`（控制項層級加 `!important`）、CSS 屬性與值白名單、S4 guard 的事件綁定與條件 lint、訊息字元限制、禁用 token 掃描（字串與註解不算）、`form_remove_control`／`form_remove_area` 擋片段參照、flag 事後關閉時驗證與匯出拒絕、匯出計畫與 manifest 列出渲染後的 JS、改版 draft 原 JS 在前片段在後；D2：S2 derive（目標不能是 label／自己／動態表格）、S3 lookup（`sm_<name>`、`CUSTOMFUNC` 只放行片段定義的名稱、未定義可延後 `E_CUSTOMFUNC_UNDEFINED`、名稱重複）、S5 required（目標須 required）、`W_CUSTOM_JS_FINDINGS`、`verifyScriptBlock` 雜湊比對、`hide_prev_icon`；D4：flag `formScriptAdvanced` 關閉時 autorun／table-rows 拒絕、開啟後渲染（`performActionByID`、`TableRowAdd`＋預填）、事後關閉驗證與匯出拒絕。
- `test/embed.test.mjs`：嵌入頁面（flag `embedArea`）：平台 `tests/web-js/embed-block.test.mjs` 的案例逐條搬來（主機範圍、https、params 個資、height、buildUrl、outputs 目標、fill 與重疊、結果值），12 個 `E_EMBED_*` 訊息與平台相同（`STRUCMED_RUNTIME_WEB` 有 `js/embed-block.js` 時直接載入平台檔比對）；平台與 1.10.9 DLL 共用的主機案例（`tests/fixtures/internal-hosts.json`，平台倉儲在旁邊時直接讀那份比對）；工具清單的 `type` 依 flag 才有 `embed`；flag 關時 `form_add_area` 拒絕、`OPENPANEL` 禁用；`form_add_area`／`form_update_area` 當下拒絕與延後的錯誤、GetData key 順序、預覽摘要、`W_EMBED_DATAFLOW` 與 manifest「嵌入頁面資料流」、寫回欄位不能刪、flag 事後關閉；匯入含 embed 的表單原樣保留（原表單錯誤為 warning）；`OPENPANEL` 的字串字面值、主機、巨集專用與 `formula_check`。院內 IP 在執行時組字串。
- `test/make-harness-fixture-attachbox.mjs`：產生 `generated-attachbox.json` 給編輯器往返 harness。
- `test/attachbox.test.mjs`：附件容器（flag `attachBox`）：控制項欄位與編輯器存下的相同、`attach_*` 的範圍、動態表格拒絕、`LLMATTACH`／`ATTACHTRANSCRIBE` 的語法與容器來源、模型（內建代號、原樣送出、Gateway 白名單、視覺能力）、`ATTACHTEXT`／`ATTACHCOUNT`、AI 資料流與 flag 事後關閉。
- `test/style-fields.test.mjs`：S0 控制項樣式欄位（`font_color`／`font_size`／`back_color` → `efontcolor`／`efontsize`／`ebackcolor`）：新增與更新、清回預設、無效值拒絕、`form_fields` 的 `style` 與 `form_preview(tree)` 顯示、`form_import` 既有值保留不算修改。
- `test/rebuild.test.mjs`：`form_move_control`、`form_update_area`、`form_remove_area`、`form_add_area(after_itemid)`、`from_draft_id`、`W_APPLIED_SEQ_RESET`、補述自動檢查、`W_NON_BIG5`、`formulas_from_review`。
- `test/package.test.mjs`：套件 v2 與 schema 一致、完整性雜湊、竄改偵測、`.htm` 內嵌 JSON 的跳脫安全。
- `test/trial-feedback.test.mjs`：3.5.0 試用回饋：`form_import(for_update)` 與 `metaSet`、`formdiff`（說明文字、控制項、JS、iot，排除伺服器補回的欄位）、`visible_title` 與 `W_AREA_NO_VISIBLE_HEADING`、空白巨集腳本 `E_ACTION_EMPTY`、`formula_check` 的 `W_KIND_MISMATCH`。
- `test/make-harness-fixture.mjs`：產生 `tools/v0-harness/fixtures/generated-v01.json`，交由真實編輯器程式碼 round-trip（2026-09-27 結果：F→G1 只有 `d_url`、`modifiedUser` 兩個環境欄位不同）。
