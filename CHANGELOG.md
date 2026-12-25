# 變更紀錄

strucmed plugin（`.claude-plugin/plugin.json`）與 MCP 伺服器（`mcp/strucmed-mcp`）的版本紀錄，新的在前。
「發佈」指以 `tools/release/release-plugin.mjs` 產生並推送到 `kunjulin/strucmed-plugin`（同仁安裝用的市集），並在該 repo 打 `v<版本>` tag、建 GitHub Release（3.6.0 起）。平台端的對應變更記在 `kunjulin/strucmed` 的 `docs/CHANGELOG.md`。

同仁更新：

```bash
claude plugin marketplace update strucmed-marketplace
claude plugin update strucmed@strucmed-marketplace
```

更新後開新工作階段。

---

## 3.28.0（MCP 2.30.0）— 2026-12-25：停用模型與新的預設模型 gemma4_31b

尚未發佈。依據：醫科 2026-12-27 停止 Qwen 系列、`llama3.1:8b`、`gemma3`、`gemma3:12b` 的服務；平台 `TempHtml.js?v=20261225`（strucmed 分支 `claude/gemma4-default`）把預設模型改為 Gemma 4 31B，執行時自動對應舊代號。

- 停用清單（`LLM_SUNSET`）由 qwen 系列擴大到 `gemma3`、`gemma3_12b`、`70b`、`gpt-oss-*` 與閘道模型名稱，日期由 2027-01-01 提前到 2026-12-27。替代代號與平台相同：`gemma4_31b`，原本會思考的用 `tgemma4_31b`（`tqwen3627b` 的後綴保留）；訊息另提醒長文件用 `nemotron35`。
- 新增或改到的巨集用停用代號：`E_LLM_MODEL_SUNSET`，2026-12-27 起 `E_LLM_MODEL_DEPRECATED`。既有表單沒動到的：一律 `W_LLM_MODEL_SUNSET` 附建議改寫（原本停用日後列 `E_LLM_MODEL_DEPRECATED`）。`LLMvision` 的舊代號也比照，不再回 `E_LLM_MODEL_UNKNOWN`。取消 `W_LLM_MODEL_ALIAS`。
- 新增 `W_LLM_MODEL_DEFAULT`：沒寫 model 與 LLM 控制項說明預設是 `gemma4_31b`、只經 Gateway；有白名單快取時也檢查預設模型。
- 沒有 Gateway 時 `LLMvision`／`LLMATTACH` 改為「不送出」（原本改用 `gemma3:12b`）；`LLMvision` 提醒 8 MiB 上限。
- `llmgateway_models` 的 `aliases` 只列可用代號，另回 `retired_aliases`；`llmgateway_chat_test` 收到停用代號時比照 HIS 端改用替代模型。
- 規則、agent、skill、README 與範例同步更新。

---

## 3.27.1（MCP 2.29.1）— 2026-12-23：嵌入頁面的標題不再顯示在表單上（說明更正）

尚未發佈。依據：平台 kunjulin/strucmed#374（`TempHtml.js?v=20261223`，LVAIW 2026-12-23 部署，HIS 已實測）拿掉嵌入頁面上方的標題行。plugin 原本的說明寫「顯示在 iframe 上方」，AI 會誤以為設了 `title` 使用者就看得到標題。

- `form_add_area`、`form_update_area` 的說明與錯誤訊息：embed 的 `title` 只供辨識，不顯示在表單上。
- 規則（`FormDesignRules.md`〈嵌入頁面〉、`EmbedPageContract.md`、`Gates.md`、`form-planner`）：預設不加標題；需求明講要顯示標題或說明時，在 embed 前面另加文字區塊（`visible_title: true`）。
- schema 的 `title` 說明同步。工具行為與產出的 JSON 沒有改變，既有表單不用改。

---

## 3.27.0（MCP 2.29.0）— 2026-12-19：與 AI 共同製作個案管理 APP（build-case-app、改版個管計畫）

2026-12-20 發佈（strucmed-plugin `v3.27.0`，含 3.25.0、3.26.0）。`online_case_workspace_update` 需要平台把 `PUT api/v2/cases/workspaces/{id}` 放進 strucmed-mcp 白名單（kunjulin/strucmed#353，已合併），站台部署前回 403；其餘功能沿用已合併的平台 #349～#352。

依據：OPAT（門診靜脈抗生素治療）測試計畫的實作經驗：收案表單與每日施打紀錄各走一次 create-form、再建立個管計畫；實測後平台補上收案編號自動帶入、評估表單名稱自動帶入、總覽與個案摘要。這一版把整套流程與樣式寫成 skill，並讓 Claude 可以改版既有個管計畫。

**skill／規則**
- 新增 `build-case-app`：前提檢查（站台開關、建立權限）→ 需求一次問完 → 收案表單與評估表單（各走 `create-form`／`publish-form`，需求附上個案管理的必要條件）→ 建立或改版個管計畫 → 交付開啟網址與站台測試清單。
- 新增 `references/CaseAppPatterns.md`：需求訪談表、最小樣式、必要條件（收案狀態的結案用字、收案編號同一本字典且自動帶入、不放記錄者與時間欄位）、OPAT 完整範例（表單、提示詞樣式、個管計畫設定）、站台測試清單、改版。
- `references/AppBuildWorkflow.md`「個案管理」：收案編號改為 struNote 自動帶入、`forms[].name` 可省略、總覽與個案摘要、資料存放（local／shared）、update tool。
- `build-form-app` 3a 與 `strucmed-form` 分流表改指向 `build-case-app`。

**MCP**
- 新增 `online_case_workspace_update`（兩段式＋瀏覽器確認頁）：只傳要改的參數（`add_forms`／`remove_forms` 或完整 `forms`、欄位、名稱），工具先讀現值、整份送出；plan 列出 `changes` 差異；限主持人，收案表單不可更換；確認後現值被改過時 `E_CONFIRM_MISMATCH`。
- `online_case_workspace_create`：plan 多提醒沒設收案狀態欄位；`forms[].name` 說明改為「省略＝伺服器用範本名稱」；`case_no_field` 說明改為 struNote 自動帶入。

**測試**：`online.test.mjs` 加改版（合併現值、差異、移除、沒有差異、參數衝突、非主持人、確認後被改動）。

---

## 3.26.0（MCP 2.28.0）— 2026-12-19：struNote 個案管理的個管計畫

未單獨發佈，併入 3.27.0 發佈（2026-12-20）。對應的平台功能（`api/v2/cases`、struNote `?case`，kunjulin/strucmed#349）已合併。

依據：個管師需要跨病人的個案清單與收案後的追蹤評估。平台在 struNote 加了個案管理模式；plugin 這一版讓 Claude 可以查看與建立「個管計畫」的設定，其餘（個案清單、成員、病人紀錄）留在 struNote。

**MCP**
- 新增 `online_case_workspaces`（唯讀）：列出登入者是主持人或成員的個管計畫，帶 `id` 讀單一個；回 `can_create` 與 struNote 的開啟網址 `open_url`。
- 新增 `online_case_workspace_create`（兩段式＋瀏覽器確認頁）：收案表單、評估表單（≤20）、收案狀態／個管師／收案編號欄位、清單欄位（≤3）；主持人＝登入者。plan 會提醒沒設個管師或收案編號欄位的影響。
- 個案清單、成員名單、病人紀錄沒有 tool：平台對 strucmed-mcp 的 token 回 403。

**skill／規則**
- `build-form-app` 多一條「個案管理（個管計畫）」路徑（3a）；`references/AppBuildWorkflow.md` 加「個案管理」一節（設定對照、表單設計提醒、可見範圍）。
- `rules/AGENTS.md`、README：`online_case_workspace_create` 列入有瀏覽器確認頁的寫入 tool。

**測試**：`online.test.mjs` 加個管計畫的讀取、兩段式建立、輸入檢查與站台未開啟。

---

## 3.25.0（MCP 2.27.0）— 2026-12-16：巨集步驟 AIRESULT（病人最近一次 AI 推論結果）

未單獨發佈，併入 3.27.0 發佈（2026-12-20）。對應的平台功能（`TempHtml.js` 20261216c、`api/v2/runtime/query/ai-result`，kunjulin/strucmed#344）已合併。

依據：HIS 端需要在表單裡帶回病人最近一次 AI 推論結果（醫科 LatestAIResult），再交給 LLM 摘要。平台新增巨集步驟 `AIRESULT(id)`，plugin 這一版讓 `formula_check`／`form_build`／`form_validate` 認得並檢查它。

**MCP**
- `formula_check`／巨集白名單：認得 `AIRESULT(id)`。只能是巨集步驟（計算式 `E_MACRO_STEP_POSITION`，大小寫不對 `E_MACRO_STEP_CASE`）；只有一個參數、不能指定病歷號（`E_MACRO_SYNTAX`）；目標直接寫 itemid 數字（`A12` 是 `E_MACRO_TARGET_REF`），可用 textarea／textbox／label；`AIRESULT("")` 回 `W_AIRESULT_NO_TARGET`（後續步驟讀不到結果）；一律回 `W_AIRESULT_NEEDS_DEPLOY`（需要平台 20261216c 與站台設定 `V2:AiResult:Url`，舊站 `/go/` 不支援；`.strucmed/policy.json` 設 `"runtime_ai_result": true` 關閉）。
- `form_build`：`{C3}` 在 `AIRESULT` 的目標位置換成數字；目標算進參照（刪除會被擋）。
- `form_validate`：非病人表單用 `AIRESULT` 是 `E_NOPATIENT_AIRESULT`；有 `AIRESULT` 時回 `W_AIRESULT_DATAFLOW`（以病歷號向醫科取回 AI 推論結果，結果是 AI 產生的參考資訊），並列進 manifest「AI 資料流」；`W_AI_DATAFLOW` 只計算送 LLM／語音服務的步驟。
- 測試：新增 `test/airesult.test.mjs`（4 項）。

**Skill 與文件**
- `FormulaMacroRules.md`：寫入目標與步驟指令清單加 `AIRESULT`，新增語法與陷阱，交付告知加 `W_AIRESULT_NEEDS_DEPLOY`、`W_AIRESULT_DATAFLOW`。
- `MacroRecipes.md`：新增 R14「帶回病人最近一次 AI 推論結果」（`AIRESULT` → `LLMQUERY` 摘要）。

---

## 3.24.0（MCP 2.26.0）— 2026-12-12：區塊放進頁籤、左右並排、文字預覽（mount／layout／TEXTPREVIEW）

2026-12-13 發佈（strucmed-plugin `v3.24.0`）。對應的平台功能（`TempHtml.js` 20261212）已合併，並已部署到院內站台。

依據：復健科 PAC 治療師評估表單需要「上方基本資料＋左欄頁籤（量表是頁籤頁裡的固定表格）＋右欄 HIS 文字預覽」的版面。平台新增頁籤頁的穩定代號 `pageid`、區塊排版屬性 `mount`／`layout` 與巨集 `TEXTPREVIEW`，plugin 這一版讓 `form_build` 能建出同樣的表單。

**MCP**
- `form_add_area`／`form_build`：
  - tab1／tab2 每一頁輸出穩定的 `pageid`（預設 `p1`、`p2`…；新參數 `page_ids` 可自訂），回傳 `pages`（index、title、pageid）。
  - 新參數 `mount: { tab, page }`：把文字區塊或固定表格放進頁籤的某一頁；`tab` 可寫 itemid 或 `form_build` 的穩定 ID（`"{TAB}"`），`page` 可寫 pageid 或頁籤名稱（省略＝第一頁），存進範本的一律是 pageid。
  - 新參數 `layout: { row, span, sticky }`：相鄰且 `row` 相同的區塊左右並排（12 等分）。
- `form_update_area`：可設定、修改、取消（`false`）`mount`／`layout`；`titles` 改名、增減頁籤時既有 pageid 不變，`mapping` 多回 `pageid`；要刪的頁還有區塊掛著時拒絕。`form_remove_area` 在頁籤還有區塊掛著時拒絕。
- `toFormJson`：`mount`／`layout` 接在區塊物件最後、`pageid` 接在 `datatitle` 之後，與編輯器 `GetData` 的輸出相同；匯入的 draft 原值保留。
- `form_validate`：比照編輯器 `AreaLayoutErrors`，`E_MOUNT_TYPE`、`E_MOUNT_TARGET`、`E_MOUNT_PAGE`、`E_MOUNT_ORDER`、`E_MOUNT_LAYOUT`、`E_LAYOUT_ADJACENT`、`E_LAYOUT_SPAN`、`E_LAYOUT_EMBED_FILL`、`E_LAYOUT_ROW_SINGLE`、`E_LAYOUT_ROW_MAX`、`E_LAYOUT_ROW_SUM`（原表單既有、這次沒動到的只列 warning）；用到時加 `W_LAYOUT_RUNTIME`（需要平台 `TempHtml.js` 20261212 以上，IE11 與舊站 `/go/` 降級為依序排列）。只放被掛載區塊的頁籤頁不再報 `W_EMPTY_AREA`。
- `formula_check`／巨集白名單：認得 `TEXTPREVIEW(id[, "auto"])`。只能是巨集步驟；目標直接寫 itemid 數字（`form_build` 的 `{C3}` 在這個位置換成數字）、必須是 textarea；`E_TEXTPREVIEW_TARGET`、`E_TEXTPREVIEW_MODE`、`W_TEXTPREVIEW_MODE`、`W_TEXTPREVIEW_NEEDS_DEPLOY`。`form_validate` 另有 `W_TEXTPREVIEW_DICT`、`W_TEXTPREVIEW_AREA`；目標算進參照（刪除會被擋）與 `W_RENUMBER_MACRO` 的範圍。
- `form_preview`：tree／markdown 標出頁籤頁的 pageid、每一頁放入了哪些區塊、區塊的「放入頁籤」「並排 列」；html 在本機 runtime 副本的 `TempHtml.js` 比 20261212 舊時回 `W_PREVIEW_LAYOUT_RUNTIME`。
- 測試：新增 `test/area-layout.test.mjs`（12 項），其中驗收項以 `form_build` 建出復健科 PAC 表單、`form_validate` 無錯誤，並在旁邊有平台 checkout 時與 `tests/web-js/fixtures/pac-rehab-form.mjs` 比對區塊骨架；`v1tables`、`v392` 的期望值跟著 pageid 更新。

**Skill 與文件**
- `TablesTabsRules.md`：新增〈把區塊放進頁籤、左右並排〉。
- `LayoutPatterns.md`：新增版型 G「上方基本資料＋左欄頁籤內固定表格＋右欄文字預覽」（復健科 PAC）、檢查項 L11、計畫的寫法。
- `FormulaMacroRules.md`、`MacroRecipes.md`（R13）：`TEXTPREVIEW` 的語法、陷阱與交付告知。
- `RuntimeVerification.md`：預覽頁沿用平台 `web/` 副本，新版部署後以 `runtime_fetch(refetch: true)` 更新；部署前可用 `STRUCMED_RUNTIME_WEB` 指到平台 checkout。

**行為改變**
- 新建的 tab1／tab2 頁籤頁一律帶 `pageid`（以前沒有這個鍵）。舊 runtime 與舊編輯器會忽略它；匯入的既有頁籤不會被補上，除非有區塊掛到它。

**已知限制**
- 還沒套用平台 20261212 的站台（舊站 `/go/`、院外站台是否已同步，發佈時未確認）與 IE11：這種表單看到的是依序排列的版面、文字預覽是空的，表單資料不受影響。
- 動態表格、圖片不能放進頁籤（平台列為第二階段）。
- StrucForm 內建瀏覽器的並排與 `sticky`、`TEXTPREVIEW` 的 `"auto"` 平台尚未在 HIS 內實測。

---

## 3.23.0（MCP 2.25.0）— 2026-12-09：母表單＋子表單（段落綁定子表單）

2026-12-09 發佈（strucmed-plugin `v3.23.0`，一併帶出 3.22.0）。

依據：使用者詢問能不能請 AI 編輯一張大表單、讓它的段落叫出多張子表單。平台早就支援段落輸入框「指定子表單」（HIS 內雙擊段落開子表單、填完帶回文字），但 plugin 新產生的表單不支援（`form_add_control` 的 `from_template_id` 直接回「排在 v1」），改版時只能原封保留。

**MCP**
- `form_add_control`（含 `form_build`）：textarea 新增 `from_template_id`（子表單範本 ID）與 `from_template`（不給 ID＝雙擊時從清單選）。寫入前就擋：沒有同時綁字典（子表單紀錄以段落的字典 ID 對回母表單，編輯器存檔也會擋）、放進動態表格、ID 格式不對、非 textarea。`form_build` 在預檢階段就擋缺字典，一個都不建。
- `form_update_control`：同名鍵可綁定、改綁、改成清單選，`from_template: false` 解除；綁定中的段落拿掉字典會被擋。`form_move_control` 不能把綁定的段落搬進動態表格。
- `form_validate`：`E_SUBFORM_DICT`、`E_SUBFORM_IN_TABLE`、`E_SUBFORM_ID`、`E_SUBFORM_SELF`（原表單既有、這次沒改到的只列 warning）；有綁定時 `W_SUBFORM_BINDING` 列出全部綁定並提醒離線預覽開不了子表單；非病人表單另列 `W_SUBFORM_NOPATIENT`（平台尚未在 struNote 實測）。
- 新工具 `online_subform_check`（唯讀）：逐一讀綁定的子表單（`presets=false`），回 ok／missing／forbidden／picker；ok 的再檢查子表單是否又綁了子表單（`E_SUBFORM_NESTED`，平台只支援一層）、有沒有區塊回傳文字（`W_SUBFORM_NO_TEXT`）、是否非病人表單（`W_SUBFORM_CHILD_NOPATIENT`）。不寫入、不改 draft、不回子表單內容。
- `form_fields` 每欄加 `subform: { template_id }`，`derived.func` 註明子表單段落；`form_export` 的 manifest 加「## 子表單綁定」與保存前確認項。
- 測試：新增 `test/subform.test.mjs`（8 項）與 `online.test.mjs` 的 `online_subform_check`（假站台：存在、不存在、巢狀、沒有回傳文字、清單選、只有 GET）。

**Skill 與文件**
- 新 skill `compose-form`：需求與拆分 → 組合計畫 `compose-plan.md` → 子表單逐張以 `create-form`／`edit-form` 建立並各自 G2 上架（或沿用既有範本）→ 母表單段落綁定範本 ID 與字典 → `online_subform_check` → 母表單 G2 → 交付附上架後實測清單。
- 新規則檔 `references/SubformRules.md`：平台行為、設計規則（每段落一本字典、不放動態表格、只支援一層、子表單要回傳文字、通常不設作業別、資料夾）、MCP 用法與錯誤碼、草案寫法、上架後實測。
- `FormDesignRules.md`、`create-form`、`edit-form` 拿掉「子表單綁定不支援」；`publish-form` 在有綁定時先跑 `online_subform_check`，定稿檔加「### 子表單」（`Gates.md` §2、§3）；`form-planner`、`form-builder`、`form-reviewer` 加子表單段落的寫法與檢查；`strucmed-form` 入口加分流。

**已知限制**
- 離線預覽開不了子表單（runtime 要向站台取紀錄），綁定只能在站台編輯器的表單預覽或 HIS 實測。
- 子表單放在個人資料夾時其他醫師開不開得到、非病人表單綁子表單，都尚未實測。

---

## 3.22.0（MCP 2.24.0）— 2026-12-09：巨集寫入目標不再被換成 A<n>；警告合併；匯出到工作目錄外

未單獨發佈，併入 3.23.0 發佈。

依據：2026-12-03 以 `form_build` 做「急診檢傷分類（AI 輔助）」表單（HIS 近三個月病歷整理病史、口述擷取生命徵象與主訴、AI 建議 TTAS 級數；26 個 AI 步驟）的回顧。

**修正：巨集寫入目標（嚴重）**
- `form_build` 把 `action_script` 裡所有 `{C3}` 都換成 `A3`，包括 `LLMQUERY({C3}, …)` 的第一個參數。平台 runtime 會先以 Calx 求值目標 id（`TempHtml.js` pipelineFunction 的 `calx('evaluate', params[0])`；`MACRO`、`VOICETOTEXT`、`SETVALUEBYID` 也一樣），`A3` 得到的是欄位 #3 的**內容**而不是 itemid，回覆寫不到。修正前只有 `W_MACRO_TARGET_DYNAMIC` 警告，`form_validate` 仍回 `valid: true`、`form_export` 照常輸出；那張表單的 26 個步驟都中了，是看到警告後逐顆按鈕改成數字才修好。
- `form_build`：`LLMQUERY`／`LLMvision`／`LLMATTACH`／`VOICETOTEXT`／`MACRO`／`SETVALUEBYID`／`SETDICTATIONBYID` 第一個參數的 `{C3}`（或 `{#C3}`）一律換成數字 `3`；prompt 等其他位置照舊換成 `A3`。
- lint：目標寫成單一欄位參照 `A<n>` 回 error **`E_MACRO_TARGET_REF`**（附修正寫法）；其他運算式照舊 `W_MACRO_TARGET_DYNAMIC`。改版表單原封保留的巨集依慣例降為 warning（原表單既有）。
- 測試 `test/llmgw.test.mjs` 原本就寫了 `LLMQUERY(A3, …)`，一併改成數字。

**其他**
- `form_validate`：相同代碼、相同內容的警告合併成一則，訊息加「共 N 處：#9、#14…」並回 `itemids`（例：每顆按鈕都用 `nemotron35` 時 `W_LLM_MODEL_GATEWAY_ONLY` 原本列二十幾次，把其他警告淹沒）。`form_build`／`form_update_control` 的 `script_warnings` 也合併，註明「共 N 步」。
- 新增 `W_PROMPT_INPUT_LARGE`：LLM 步驟的 prompt 帶入 3 個以上 HIS 參照的整段資料（`GetAllString`／`GetAllJson`）、單一來源超過 180 天、或合計超過 360 天時提醒（`formula_check` 帶 `draft_id` 與 `form_validate` 都會檢查）。
- 新增 `W_MACRO_DUPLICATE_STEPS`：本次新增或修改的兩顆巨集按鈕有 3 個以上相同步驟時提醒兩邊同步（平台沒有按鈕互叫的函數，例如「口述並擷取」與「依逐字稿重新擷取」只能各寫一份）。
- `form_export`：本機（stdio）模式的 `out_dir` 可以是工作目錄外**已存在**資料夾的絕對路徑（例如使用者自行上架用的雲端同步資料夾），plan 列出完整路徑與 `outside_workspace: true`；相對路徑、不存在的資料夾拒絕；HTTP 模式照舊限工作目錄內。原本只能先匯出到 `output/` 再手動複製。
- `form_create`／`form_build` 的 `groups` 說明寫明要與 `shortcut` 一起設（只設作業別時表單不會出現在 HIS 清單，`W_NO_SHORTCUT`）。

**`LLMQUERY` 第 4 個參數 temp 與調低的預設 temperature（2026-12-09，配合平台 `TempHtml.js?v=20261209`，平台尚未部署）**
- 平台：`LLMQUERY(id, prompt, model, temp)` 多一個選填的 `temp`（0～1）；`nemotron35`、`gemma4_31b` 系列的預設 temperature 調低（不思考 0.2 → 0.1；思考沒寫後綴、`-high` 0.5 → 0.2，`-medium` 0.3 → 0.2，`-low` 維持 0.1），既有表單不必修改。緣由是使用者反映 Nemotron 的回答每次差異偏大。
- lint：有寫第 4 個參數回 `W_LLM_TEMP_PLATFORM`（更舊的 runtime、還沒同步的舊站 `/go/` 遇到 4 個參數會把模型當成空的、默默改用預設模型；院外站台不看）；超出 0～1、不是數字、空字串回 `W_LLM_TEMP_RANGE`；`LLMQUERY` 超過 4 個參數回 `E_MACRO_SYNTAX`（原本不檢查）。模型照樣檢查第 3 個參數。
- 文件：`FormulaMacroRules.md`（預設不要寫 `temp`）、`ModelWhitelist.md` §1（新的預設值）、`PromptPatterns.md`（回答差異太大時的處理順序）、公式巨集開發文件。
- 測試：`test/macro-target.test.mjs` 加 1 項。
- **發佈前提**：平台 `?v=20261209` 部署到 LVAIW `/strucmed`，舊站 `/go/` 以平台 `deploy/go-llmtemp` 同步。

**文件**：`MacroRecipes.md` §1 加「寫入目標」「按鈕互叫」兩列、配方的 `<C_out>`／`A<C_src>` 寫明哪個換數字、新增 R12（一次口述擷取多個欄位；目前沒有一次回覆拆進多欄的做法）；`FormulaMacroRules.md` 陷阱、`PromptPatterns.md` §2 與 lint 表、`agents/form-builder.md`、`agents/form-reviewer.md`、`docs/07` lint 對照表。

**測試**：新增 `test/macro-target.test.mjs`（5 項：lint 目標、`form_build` 換數字、警告合併與兩個新提醒、`W_PROMPT_INPUT_LARGE` 門檻、`form_export` 工作目錄外）。

---

## 3.21.2（MCP 2.23.3）— 2026-12-06：樣式片段可以把頁籤內的欄位排成對齊的欄

依據：PAC 復健病房治療師評估表單。頁籤內不能放固定表格，控制項又都是行內元素，`width`／`min-width` 不會生效，排不出對齊的欄。

**MCP**
- `form_set_script` 的 `style` 規則新增 `display`，只接受 `inline-block`。搭配 `width`／`min-width`，可以在頁籤內把「說明文字控制項＋欄位」排成固定寬度、上下對齊的欄。
- 不加 `!important`：被 `further` 藏起的欄位仍然隱藏（預覽實測：勾選前隱藏，勾選後出現）。`display` 的其他值（`none`、`block` 等）照樣拒絕。
- 測試：新增 `inline-block` 渲染與拒絕其他值。

**文件**
- `references/ScriptAddonRules.md`：屬性清單加上 `display`（只能 `inline-block`），並說明用途。

---

## 3.21.1（MCP 2.23.2）— 2026-12-06：樣式片段可以設行高

尚未發佈。

依據：PAC 復健病房治療師評估表單。runtime 的行高固定 20px，樣式片段不能設 `line-height`，只能在每列之間插空行來拉開列距，畫面不好看。

**MCP**
- `form_set_script` 的 `style` 規則新增 `line-height`：`normal`、倍數 `1`～`3.99`（最多兩位小數），或長度（`px`、`em`、`rem`、`%`）。設在 `area:N` 時，區塊內的控制項都會繼承。不加 `!important`。
- 測試：新增 `line-height` 渲染與拒絕不合法值（含 `;` 注入、倍數超出範圍）。

**文件**
- `references/ScriptAddonRules.md`：屬性清單加上 `line-height`，並註明要加大列距時設在區塊，不要插空行。

---

## 3.21.0（MCP 2.23.1）— 2026-12-03：表單 APP 可以擴充（面板、表單橋接、LLM 授權、額外代理）與改版不覆寫

發佈（2026-12-03）：strucmed-plugin `3e9a359`（已推送 main；發佈樹由本 repo `26a32d4` 產生）。發佈時：`release-plugin.mjs` ok、255 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）363 項：357 過、4 失敗、2 略過，失敗的 4 項是 Windows 環境問題（符號連結、預覽埠），與這次的修改無關。tag：strucmed-plugin `v3.21.0`（→ `3e9a359`）、本 repo `v3.21.0-src`（`26a32d4`）；GitHub Release「strucmed 3.21.0（MCP 2.23.1）：表單 APP 可以擴充與改版不覆寫」已建立並標為 latest。發佈樹的 CHANGELOG 仍寫「尚未發佈」與「登入掛點沒有驗證」（那兩處在發佈後才更正）。尚未：自市集更新本機安裝並在新的工作階段實測。

依據：2026-11 到 12 月以 `build-form-app` 做「用藥諮詢」表單 APP（H0）的過程回顧。scaffold 之後手動改了 10 個範本檔（表單旁的查詢面板、把查詢結果帶入欄位、一鍵執行巨集、LlmGateway 授權、另一個上游的代理、只綁本機），重新 scaffold 會全部蓋掉；技能文件寫「登記 LlmGateway APP 走 PKCE」，但範本沒有 PKCE 程式，只登記不會生效。

**範本（`templates/form-app/`）**
- 新增 `src/services/formBridge.ts`（表單橋接）：`read`、`setValues`（寫完重算，因為 `SetValueByID` 不觸發計算式）、`checkOption`、`runAction`（等巨集跑完；靠表單頁 console 的「Final result:」「Error executing PIPLINE steps」判斷，另有逾時）、`save`。
- 新增 `src/panels/`（擴充面板登記處）：範本 ID → 元件，面板收到橋接與 `app.config.json` 的欄位對應。`FormView` 在有登記時把面板顯示在表單旁邊。
- `src/panels/index.ts` 另有登入、登出掛點 `hooks.onLogin`／`onLogout`（`src/services/api.ts` 在站台登入成功後、登入狀態被清除時呼叫；掛點出錯不影響登入）。面板要用的另一個服務需要用同一組帳密另外取 token 時用它，不必再手改 `api.ts`。`onLogin` 的 payload 含密碼，文件要求只送到 `proxies` 列出的同源路徑、不存不記錄，並寫進計畫。舊的 `index.ts` 沒有 `hooks` 也能建置。
- 新增 `src/services/llmgw.ts`：H0 以授權碼＋PKCE 向 LlmGateway 取得使用者本人的 token（只放 sessionStorage），`FormView` 在表單頁載入後交給表單頁（設兩次，因為表單頁自己的 `llm-config` 取完會清掉）。`llmGateway.clientId` 空白時不啟用。
- `compose.yaml` 的埠預設只綁 `127.0.0.1`（原本綁所有介面）。
- `npm run build` 改為先做完整型別檢查（`tsc -p tsconfig.app.json --noEmit`）；修掉範本原有的 3 個未使用變數錯誤（`AppLayout`、`BarcodeScanner`，行為不變）。

**產生器（`scripts/scaffold-form-app.mjs`）**
- `config.json` 新欄位：`bind`（`127.0.0.1`／`0.0.0.0`）、`llmGateway.clientId`（授權網址預設 `<siteUrl>/llmgw/oauth/authorize`）、`panels`（範本 ID → `fields` 名稱對 itemid、`options`）、`proxies`（H0 額外的同源反向代理：只開放 `allow` 列出的路徑，其餘 404；http 上游只允許 `host.docker.internal`）。
- 新增 `--update`：`src/panels/` 內已有的檔案一律保留；其他範本檔依 `.scaffold.json` 記的雜湊判斷，沒被手動改過才更新，改過的保留並列在 `kept_modified`。既有 `app.config.json` 有手動加的鍵時停下來（`dropped_keys`）。`--force` 仍覆寫範本檔，但也保留 `src/panels/`。
- 輸出多了 `mode`、`bind`、`written`、`unchanged`、`kept_modified`、`preserved`、`warnings`、`llm_gateway_callback`、`extra_proxies`。H2 不再先複製 Docker 檔再刪除（結果相同）。
- 設定檢查多擋 `client_secret` 字樣。

**技能與文件**
- `references/AppBuildWorkflow.md`：更正 H0 的 LLM 說明與計畫範本的「LLM／語音路徑」一列（要有 App ID 才生效）；計畫範本加「連接埠綁定」「擴充面板」「額外代理」；新增「改版」、§4b「擴充 APP」、§4c「已知限制」（Docker Desktop 看不到真實來源 IP、HIS 內的混合內容、Windows 寫檔的坑）。
- `skills/build-form-app/SKILL.md`：B2 加 4b（擴充）、4c（改版）；「不放 token」改為指檔案與建置輸出。
- `agents/app-builder.md`：既有目錄用 `--update`、不用 `--force`；回覆多 `Mode`、`Kept-Modified`、`Preserved`、`Warnings`。
- `templates/form-app/README.md`：設定表、擴充面板、LLM 授權。

**相容性**：沒有新欄位的 `config.json` 產生的 APP 行為與 3.20.1 相同，除了埠改成只綁本機，以及 `npm run build` 多了型別檢查。3.20.1 以前產生的目錄沒有 `.scaffold.json`，第一次 `--update` 時內容與新範本不同的檔案都會保留。

**測試**：新增 `mcp/strucmed-mcp/test/form-app-scaffold.test.mjs` 7 項（預設值、新設定、13 種要拒絕的設定、`--update`／`--force`、`dropped_keys`、H2、範本的橋接與 PKCE 片段）。另在開發機實際產生一份含示範面板的 APP：型別檢查、`npm run build`、`check-app-dist` 通過，產生的 `nginx.conf` 在容器內 `nginx -t` 通過。**瀏覽器實測（2026-12-03）**：把「用藥諮詢」APP 搬到這個架構後在 `localhost` 實跑通過：PKCE 轉頁與回呼、面板顯示、Gateway token 交給表單頁、巨集經 `/llmgw`、額外代理經 Docker 連到本機站台、面板查詢後帶入欄位、一鍵執行（讀欄位、執行巨集並等完成、勾選項）、登入掛點（站台登入成功後向額外代理取 token，nginx 紀錄確認，面板隨後可查詢）。**沒有驗證**：`onLogout` 掛點、`save()`、H2。

## 3.20.1（MCP 2.23.1）— 2026-11-29：Gemma 4 31B 的後綴不能調思考長短（說明更正）

發佈（2026-11-29）：strucmed-plugin `2a4c664`（PR 以 squash 合併到 main；發佈樹由本 repo `8c35fa7` 產生），tag `v3.20.1` 指向該提交，GitHub Release 已建立並標為 latest。發佈樹產生時：`release-plugin.mjs` ok、251 檔、掃描無發現；發佈樹 `node --test`（Linux 容器）356 項：354 過、1 失敗、1 略過，失敗的是站台連線的測試（`STRUCMED_EXTERNAL_URL=none`），與這次的修改無關。tag 與 Release 由同仁在開發機建立；`claude plugin validate . --strict` 的結果沒有記錄到。

依據：院內 2026-11-29 以測試表單實測，`tnemotron35-low`／`-medium`／`-high` 的思考內容有差別，`tgemma4_31b-low`／`-medium`／`-high` 看不出差別。醫科同日回覆：`reasoning_effort` 在上游是以提示詞引導，不強制控制思考量，Gemma 4 的官方文件也沒有控制思考量的方法；思考長度上限的參數要較新的 vLLM，上游目前的版本不支援。

**行為沒有改**：代號、檢查規則、`llmgateway_chat_test` 送出的參數都與 3.19.0 相同（Gemma 4 照舊送 `reasoning_effort`，無害，上游日後支援時不必改）。

**說明更正**
- `references/ModelWhitelist.md`：Gemma 4 的三個後綴實際只差 temperature，不能控制思考長短；建議表由「要調整思考強度的推理」改為「`nemotron35` 系列不合用時的替代（思考只能開或關）」。要調思考長短用 `tnemotron35` 系列。
- `references/PromptPatterns.md`、`llmgateway_chat_test` 的 `reasoning_effort` 參數說明同步。

**測試**：沒有新增測試（只改說明文字與版號）。

---

## 3.20.0（MCP 2.23.0）— 2026-11-28：EXAMDATA 新增 GetValueByItem（一次帶出多種檢查的最新報告）

發佈（2026-11-28）：strucmed-plugin `a335f47`（已推送 main；發佈樹由本 repo `8f7f5a8` 產生）。發佈時：`release-plugin.mjs` ok、251 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）361 項：355 過、4 失敗、2 略過，失敗的 4 項同上（Windows 環境問題）。tag：strucmed-plugin `v3.20.0`（→ `a335f47`）、本 repo `v3.20.0-src`（`8f7f5a8`）；GitHub Release「strucmed 3.20.0（MCP 2.23.0）：EXAMDATA 新增 GetValueByItem」。同日自市集更新本機（3.16.0 → 3.20.0），以 stdio 啟動安裝版 MCP（`strucmed-mcp` 2.23.0）呼叫 `formula_check`：`GetValueByItem(N73-060)`、`(N73-085A)` 只有 `W_PATIENT_DATA_READ`；`GetValueByItem()` 回 `W_HISQUERY_VALUE`；加 `InItem` 回 `W_HISQUERY_METHOD`；兩行 `InItem` 的 HISQUERY 回 `W_HISQUERY_PREFER_BYITEM`、改寫成 `GetValueByItem` 後沒有；舊版 2.19.0 同一條回 `E_HISQUERY_SYNTAX`。尚未：在新的對話工作階段實測（當時 CLI 登入過期，`claude -p` 無法執行）。

依據：醫科工程師 2026-11-28 說明新增 `EXAMDATA.<搜尋條件>.GetValueByItem(收費代碼)`，只回該代碼最新一筆；`InItem` 是搜尋條件，每行各呼叫一次檢查報告 package，`GetValueByItem` 在搜尋條件相同時只呼叫一次，其餘各行沿用第一次抓出的資料。GitBook「EXAMDATA 檢查報告」同日更新（change request #1292、#1293，含核醫以 `HISQUERY` 逐行帶出 N73-060 等十項的範例）。「計算式 HIS 參照」其他子頁自 3.16.1 核對後沒有更新。

**MCP：`lintHisQuery`（`formula_check` kind=hisquery、label HIS 參照、`HISQUERY` 巨集共用）**
- `EXAMDATA` 取值條件加上 `GetValueByItem`。修正前 `EXAMDATA.InDays(1080).GetValueByItem(N73-060)` 會回 `W_HISQUERY_METHOD` 與 `E_HISQUERY_NO_GETTER`。
- `GetValueByItem()` 沒寫代碼、或代碼不像收費代碼（`N73-060`、`N73-085A`、`X75-011` 這類「英數-英數」）時 `W_HISQUERY_VALUE`；同一段又加 `InItem` 時 `W_HISQUERY_METHOD`（代碼不同時可能查不到資料）。
- 新增 `W_HISQUERY_PREFER_BYITEM`：同一個 `HISQUERY` 字串裡有兩行以上搜尋條件相同的 `EXAMDATA…InItem(代碼)` 時，建議只需最新一筆的改用 `GetValueByItem`（只呼叫一次 package）。參數是 `CONCATENATE` 等運算式時照舊只有 `W_HISQUERY_DYNAMIC`，不做這項檢查。

**文件**：`references/FormulaMacroRules.md` 的 HIS 參照表加上 `GetValueByItem` 與多種檢查的寫法；`docs/01` §6.4 同步。

**測試**：`test/v02.test.mjs` 的「HIS query lint: IPDDATA / OPDATA / EXAMDATA per GitBook」加上 `GetValueByItem` 範例、參數檢查與 `W_HISQUERY_PREFER_BYITEM`（相同與不同搜尋條件）。全部測試（Windows）361 項：356 過、4 失敗、1 略過，失敗的 4 項是 symlink 與預覽伺服器埠的測試（Windows 環境問題，main 上相同）。

---

## 3.19.0（MCP 2.22.0）— 2026-11-28：Gemma 4 31B 的模型代號；Nemotron、Gemma 4 的思考強度

原為草稿 PR #155 的 3.17.0；3.18.0 先合併，改以 3.19.0 合併，並一起發佈 3.18.0 的內容（3.18.0 沒有單獨發佈）。

發佈（2026-11-28）：strucmed-plugin `8e57cb2`（已推送 main；發佈樹由本 repo `a994f50` 產生）。發佈時：`release-plugin.mjs` ok、251 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）356 項：350 過、4 失敗、2 略過，失敗的 4 項是 symlink 與預覽伺服器埠的測試（Windows 環境問題，main 上相同）。tag：strucmed-plugin `v3.19.0`（→ `8e57cb2`）、本 repo `v3.19.0-src`（`a994f50`）；GitHub Release「strucmed 3.19.0（MCP 2.22.0）：Gemma 4 31B 的模型代號；Nemotron、Gemma 4 的思考強度」。GitBook「生成式 AI 巨集函數」change request #1290 同日合併。尚未：從市集更新後的對話實測。

**發佈前提已滿足（2026-11-28）**：院內 LVAIW 部署平台 `722a464`（`TempHtml.js?v=20261127`）與 LlmGateway 的 `Gemma-4-31b`；舊站 `/go/`（HIS「AI小助手」視窗開的 `/go/temp2.html`）以平台 `deploy/go-gemma4` 同步（`?v=20261128a`）。同一張測試表單的 `LLMQUERY(…, "gemma4_31b")` 在 `/strucmed` 與 AI小助手各執行一次，LlmGateway 逐筆紀錄（token `strucmed`、`goweb`）都是 `Gemma-4-31b`、200；LlmGateway Playground 以 `Gemma-4-31b` 讀影像可用。GitBook「生成式 AI 巨集函數」同日更新（change request #1290）。

依據：醫科 2026-11-26 提供 Gemma-4-31b（與 Nemotron 同一個管控端點，max_token 65536）與兩個模型的思考參數；平台同日加上對應的巨集代號（平台 CHANGELOG 2026-11-27）。

**MCP：模型代號**
- 新增 `gemma4_31b`（不思考）、`tgemma4_31b`、`tgemma4_31b-low`／`-medium`／`-high`（思考）→ 閘道模型 `Gemma-4-31b`，只經 Gateway（`W_LLM_MODEL_GATEWAY_ONLY`，訊息改為列出實際的閘道模型）。`LLMvision` 可用 `gemma4_31b`，`LLMATTACH` 另有 `tgemma4_31b`；請求上限 8 MiB。
- `gemma4_31b`、`tgemma4_31b` 自「已移除」清單拿掉（原本回 `E_LLM_MODEL_UNKNOWN`）。有白名單快取而清單內沒有 `Gemma-4-31b` 時照舊回 `E_LLM_MODEL_NOT_ON_GATEWAY`。
- `llmgateway_models` 的別名對照加上 `gemma4_31b`、`tgemma4_31b`。

**MCP：`llmgateway_chat_test` 的思考參數**
- Nemotron-3.5-Super-VL、Gemma-4-31b 依別名比照 HIS 端送出：`t` 開頭＝`enable_thinking: true`，其餘明確送 `false`（原本 Nemotron 不送，模型預設會思考，`nemotron35` 的試跑其實是思考後的回答）。
- 思考強度：Nemotron 的 `-medium` 加 `chat_template_kwargs.medium_effort`，`-low` 再加 `thinking_token_budget: 512`，`-high` 只開思考；Gemma 4 的後綴送 `reasoning_effort`，不送 `thinking_token_budget`（上游不支援）。新參數 `reasoning_effort`（`low`／`medium`／`high`）可覆寫別名的後綴，`thinking` 可覆寫是否思考。對應常數與函式在 `calx-catalog.mjs`（`thinkingParams`、`NEMOTRON_LOW_THINKING_BUDGET`）。
- 思考時加 `W_LLM_THINKING_BUDGET`：思考內容算在 `max_tokens`（試跑上限 1024）內，回答可能被截斷。

**文件**：`references/ModelWhitelist.md`（Gemma 4 31B 的代號、前提與建議；`tnemotron35` 的後綴改為同時調 temperature 與思考長短；拿掉「公告前不要寫 Gemma 4 代號」）、`PromptPatterns.md`、`FormulaMacroRules.md`、`MacroRecipes.md`、`tune-prompt`、`build-form-app`（舊站 `/go/` 2026-11-28 起也有 `nemotron35`、`gemma4_31b` 系列的 `LLMQUERY`／`LLMvision` 代號，沒有 `LLMATTACH`）、`form-reviewer`。

**測試**：`test/v02.test.mjs`（Gemma 4 代號的巨集檢查）、`test/llmgw.test.mjs`（各別名送出的思考參數）。Linux 容器 `node --test` 340 項：336 通過、1 略過、3 失敗；失敗的 3 項是預覽伺服器的埠與站台連線，修改前相同，與這次無關。

**尚未實測**：`reasoning_effort` 的效果、表單內 `LLMvision`／`LLMATTACH` 用 `gemma4_31b`；Nemotron 的 `medium_effort`、`thinking_token_budget` 經 Gateway 的實際思考長度。

## 3.18.0（MCP 2.21.0）— 2026-11-28：與平台 #290～#303 同步（名稱、捷徑、Info 的 Big5 檢查、範本寫入逾時、應用紀錄清單、`runtime.app_records`）

沒有單獨發佈，併入 3.19.0 發佈。版號跳過 3.17.0（草稿 PR #155 原用 3.17.0，後來以 3.19.0 合併）。

依據：平台 `kunjulin/strucmed` 自 3.16.0 依據的 `01f8fa4` 之後合併到 `1911ad9`（#290～#304）。院內 LVAIW 2026-11-23 部署 `d504cad`、2026-11-25 部署 `a69d4d0`；院外 `cgmh.ddns.net` 2026-11-23 部署 `d504cad`（`APP_RECORDS` 開啟）。以平台 `docs/CHANGELOG.md`、`docs/API-V2.md`「非病人表單 → 應用紀錄清單」、`docs/gitbook/api-v2/strunote.md`、`docs/PLAN-app-record-list.md`、`web/js/scripts.js?v=20261123d`、`web/js/TempHtml.js?v=20261125` 為準。2026-11-23 以未登入的 GET 確認院外 `runtime/features` 回 `appRecords: true`、`TempHtml.js?v=20261124j`。

**名稱、捷徑、Info 的 Big5 檢查（平台 #299）**
- 原因：這三個欄位原樣寫進資料夾清單的 `dictVal`，倉儲（Big5／CP950）存不下的字元會吃掉結尾的 `}`，清單這一筆變成壞掉的 JSON——表單存了卻不在清單裡，再存回 404。2026-11-22 院內有使用者匯入本工具產生的示範表單（Info 含「≥」）後保存 7 次，個人清單留下 7 筆損毀項目（平台直接改寫清單清掉）。平台 #299 起保存時回 400，並記錄「外掛匯出時只對字典做 Big5 檢查，Info 不在其中」。
- `form_create`、`form_import`、`form_update_meta`：名稱、捷徑、Info 寫進 draft 前，有對照的字換掉（`≥`→「大於等於」、`²`→`^2`…，同字典補述的替代字表），回 `warnings` 的 `W_NON_BIG5`；`form_import` 沿用來源的 Info、捷徑也一樣。
- `form_validate`：沒有對照的字（emoji、圈號）回 error **`E_META_NON_BIG5`**，指出欄位、字元、碼位與位置，擋住輸出與上架。
- `FormDesignRules.md`〈必守規則〉、`PublishWorkflow.md` 錯誤表（站台回 400 時怎麼做）。

**範本寫入逾時（平台 #298）**
- 平台 #298 起，倉儲慢時保存會重試讀清單、清單上傳逾時會重讀查核，一次保存最久約 2 分半到 4 分鐘。原本所有線上呼叫都是 30 秒逾時，範本寫入只回「無法連線（逾時）」，看不出可能已經寫入，有重複建立範本的風險。
- `online_template_create`／`online_template_update` 的寫入改等 5 分鐘；送出後沒有回應（逾時、連線中斷）回 `E_UPSTREAM`，`details` 帶 `unknown: true`、`pending: true`，訊息寫「結果不明……請勿重複保存」，先以 `online_folder_list`／`online_template_versions` 確認。只送一次，不自動重送。其他呼叫維持 30 秒。
- `PublishWorkflow.md` 錯誤表加 `details.unknown` 一列。

**應用紀錄清單（平台 #290、#291）**
- 平台：struNote 以 `<站台>/note/?app=<範本ID>` 開啟時，不顯示表單清單，改列出填寫者本人在這張非病人表單的多筆紀錄（一個 `recNo` 一筆），可新增、修改、刪除；設定在範本 iot 的 `f_applist`、`f_applistTitle`、`f_applistKey`、`f_applistKeyLabel`、`f_applistFields`、`f_applistSort`，只對非病人表單有效。
- `form_create`／`form_update_meta` 的 `options` 新增 **`app_list: { title, key, key_label, fields, sort }`**（`{ enabled:false }` 關閉）。勾選時六個鍵都寫出、沒勾沒有這些鍵，與編輯器 `scripts.js?v=20261123d` 相同；長度、規則、最多 3 個顯示欄位不合就拒絕（不默默截斷）。改版 draft 原樣保留來源的 `f_applist*`；`no_patient:false` 時比照編輯器存成 `f_applist:false`。一般表單的輸出不變（測試固定）。
- `form_validate`：`E_APPLIST_NOT_NOPATIENT`（一般表單設了清單；改版時原表單既有的列 `W_APPLIST_NOT_NOPATIENT`）、`W_APPLIST_FIELD_UNBOUND`（顯示欄位不是這張表單綁定的字典，或沒設）、`W_NOPATIENT_APPLIST`（網址、紀錄鍵規則、不可放病歷號／身分證號／姓名、刪除無法復原）。開了清單時不再列 `W_NOPATIENT_AUTOLOAD`（以紀錄鍵開啟一律載入）；沒開時它與 `W_NOPATIENT_FORM` 改為指向應用紀錄清單。
- manifest「## 非病人表單」多一段「應用紀錄清單」；`online_template_create` 的 plan 帶 `app_list`，新建結果帶 `app_list_url`（`<站台>/note/?app=<範本ID>`）。
- 範本套件 v2：`$defs/iotOptions` 加 `f_applist*`；套件驗證檢查 `f_applist` 是布林、其他是字串。
- 文件：`FormDesignRules.md` 新增〈應用紀錄清單〉，〈紀錄主體與紀錄鍵〉改寫（「struNote 畫面沒有輸入 `recNo` 的地方」已不正確），補「帶 `recNo` 開啟時不帶入近期紀錄」（`TempHtml.js?v=20261124i`）；`AppBuildWorkflow.md` §2b（多筆紀錄先建議應用紀錄清單，自製 APP 可用 `records/query/list`、`records/delete`）；`create-form`（需求階段新增「應用紀錄清單」一列、交付 3b）、`edit-form`、`publish-form`、`build-form-app`、`Gates.md`、`form-planner`、`form-builder`、`form-reviewer`、三份 README。

**`online_features` 的 `runtime.app_records`（平台 #294）**
- 院外站台不開 `V2:RuntimeSave`／`RuntimeQuery`（它們也管病人紀錄），改以 `V2:Note:AppRecords` 讓本人的非病人表單紀錄經登入後的 `records/*` 存取。這時 `runtime.save`、`query` 是 false，但非病人表單照樣能存、應用紀錄清單照樣能用。`runtime.app_records` 回站台的 `appRecords`（舊站台沒有＝false）；`AppBuildWorkflow.md`、`build-form-app` 改寫判讀說明。

**其他**
- 表單 APP 範本（`templates/form-app/vite.config.ts`）：首頁不進 service worker 的快取、不攔頁面導覽（平台 struNote 的同樣修正 #295、#296）；原本改版後第一次開啟會是舊版。nginx 本來就對 `index.html`、`sw.js` 回 `no-store`。
- `EmbedPageContract.md` §3、`FormDesignRules.md`〈嵌入頁面〉：`"fill"` 的高度算法依平台 #303（`TempHtml.js?v=20261125`）更新。

**評估後沒有改的**
- #293（院外 `api/v2/runtime/*` 改要 token）：plugin 只呼叫仍可匿名的 `runtime/features`，以及院外本來就停用的 `runtime/apps`；表單 APP 的 token 由站台的表單頁帶入（`window.v2Token`），不受影響。
- #302（VOICETOTEXT 上游忙碌時自動重試、失敗時不覆寫欄位）：規則文件沒有描述舊行為，不需改。
- plugin 仍然沒有、也不提供查詢、存檔或刪除紀錄的 tool（平台對 `strucmed-mcp` 的 token 一律 403）。

**測試**
- 新增 `test/meta-big5.test.mjs`（4 項）、`test/applist.test.mjs`（9 項）、`test/form-app-sw.test.mjs`（1 項）；`online.test.mjs` 新增寫入逾時與 `runtime.app_records` 各 1 項（假伺服器的範本寫入逾時設成 1 秒）；`nopatient.test.mjs` 的文件斷言隨〈紀錄主體與紀錄鍵〉改寫。
- `node --test`（macOS）356 項：352 過、1 略過、3 失敗。失敗的是預覽伺服器的埠 2 項與站台偵測 1 項，修改前在 `main` 上就失敗（草稿 PR #155 也記錄同樣 3 項），與這次無關。

**尚未確認**
- 沒有以真實站台實測：上架帶 `f_applist` 的範本、以 `note/?app=` 開啟、5 分鐘逾時、站台回 Big5 400。平台行為引用平台 repo 的文件、程式與其 CHANGELOG 的實測紀錄。
- 表單 APP 範本的快取修正沒有實際建置驗證（範本的 npm 相依不在 repo 測試範圍）。

---

## 3.16.1（MCP 2.19.1）— 2026-11-25：HIS 參照補上 IPDDATA、OPDATA、EXAMDATA（`formula_check` kind=hisquery 誤報修正）

發佈（2026-11-26）：strucmed-plugin `2f2faa7`（已推送 main；發佈樹由本 repo `6a499fc` 產生）。發佈時：`release-plugin.mjs` ok、248 檔、掃描無發現（第一次掃描擋下本段「文件」一行的開發文件完整路徑，改寫為 `docs/01`、`docs/03` 後重跑）；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）340 項：334 過、4 失敗、2 略過，失敗的 4 項是預覽頁的埠與 symlink 測試（Windows 環境問題，main 上相同）。tag：strucmed-plugin `v3.16.1`（→ `2f2faa7`）、本 repo `v3.16.1-src`（`6a499fc`）；GitHub Release「strucmed 3.16.1（MCP 2.19.1）：HIS 參照補上 IPDDATA、OPDATA、EXAMDATA」。尚未：從市集更新後的對話實測、以真實表單在 HIS 端實跑 OPDATA／IPDDATA／EXAMDATA 參照。

依據：使用者以 `formula_check`（kind=hisquery）檢查 `OPDATA.InDays(30).GetAllJson()`，回 `E_HISQUERY_SYNTAX`「必須以 LABDATA / OPDDATA / ERDDATA / Procedure 開頭」。GitBook「計算式 HIS 參照」一節已有 **OPDATA 手術紀錄**、**IPDDATA 住院會診**、**EXAMDATA 檢查報告**，外掛的白名單過時，正確的寫法被當成錯誤。這一版以 GitBook 各頁（2026-11-25 逐頁核對 LABDATA、OPDDATA、ERDDATA、IPDDATA、OPDATA、EXAMDATA、Procedure）為準。

**MCP：`lintHisQuery`（`formula_check` kind=hisquery、label HIS 參照、`HISQUERY` 巨集共用）**
- 新增函數：`IPDDATA`（`InName(consultation)` 必填、`InDays`；`GetAllString`／`GetLatestString`／`GetAllJson`）、`OPDATA`（`InDays`、`InDuration`、`InADM`、`InSource`、`InDr`；`GetAllString`／`GetLatestString`／`GetAllJson`／`GetValueByName`／`GetDateByName`）、`EXAMDATA`（`InDays`、`InADM`、`InItem`；同上五種取值）。
- OPDDATA／ERDDATA 補上文件列出的 `InDr`，但文件標「規劃中」→ `W_HISQUERY_PLANNED`。
- **OPDATA（手術）與 OPDDATA（門診）只差一個字母**：函數名稱拼錯時 `E_HISQUERY_SYNTAX` 附最接近的名稱與這句提醒；在 OPDDATA 用了 OPDATA 才有的條件（`InADM`、`GetAllJson`…）時 `W_HISQUERY_METHOD` 提醒是否寫錯。
- 參數檢查：`InDuration(yyyyMMdd-yyyyMMdd)` 格式、日期存在、起日不晚於訖日（新代碼 `E_HISQUERY_DURATION`）；`InSource` 只接受 `O`／`I`、`InADM()` 不帶參數（`E_HISQUERY_SYNTAX`）；OPDATA／EXAMDATA 的 `GetValueByName` 名稱與 IPDDATA 的 `InName` 不在文件清單時 `W_HISQUERY_VALUE`（大小寫不同時 `W_HISQUERY_CASE`）。
- `InDays` 的 180 天上限只套用在文件寫明的 LABDATA／OPDDATA／ERDDATA；IPDDATA／OPDATA／EXAMDATA 文件沒寫上限，只檢查是正整數。

**文件**：`references/FormulaMacroRules.md` 新增「HIS 參照的函數與條件」表；`docs/01` §6.4、`docs/03` 的限用清單更新；`references/PromptPatterns.md` 的 `LABDATA.InDays(365)`（超過上限）改為 180。

**測試**：`test/v02.test.mjs` 新增「HIS query lint: IPDDATA / OPDATA / EXAMDATA per GitBook」：GitBook 頁面範例全部通過（含 `OPDATA.InDays(90).GetAllJson()`）、OPDATA／OPDDATA 拼錯與互換的提示、參數格式、180 天上限範圍。`node --test`（Windows）340 項：334 過、4 失敗、2 略過；失敗的 4 項是預覽頁的埠與 symlink 測試，未改動的 HEAD 上相同。

---

## 3.16.0（MCP 2.19.0）— 2026-11-22：非病人表單規則與平台現況同步（`{opdno}` 升為 error、`auto_load_on_open`、紀錄主體與紀錄鍵、`runtime.no_patient`）

發佈（2026-11-22）：strucmed-plugin `2d05446`（已推送 main；發佈樹由本 repo `e40e0ef` 產生）。發佈時：`release-plugin.mjs` ok、248 檔、掃描無發現（第一次掃描擋下 `test/nopatient.test.mjs` 裡的倉儲 API 名稱，修正後重跑）；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）339 項：333 過、4 失敗、2 略過，失敗的 4 項是預覽頁的埠與 symlink 測試（Windows 環境問題，main 上相同）。tag：strucmed-plugin `v3.16.0`（→ `2d05446`）、本 repo `v3.16.0-src`（`e40e0ef`）；GitHub Release「strucmed 3.16.0（MCP 2.19.0）：非病人表單規則與平台現況同步」。尚未：從市集更新後的對話實測、登入真實站台實測非病人表單（建立、上架、struNote 開啟、存檔）、院外站台登入後的實測。

依據：3.15.0 加入非病人表單時平台還沒實作，許多行為是「依介面約定推定」並列為「待平台確認」。平台 `kunjulin/strucmed` 之後合併 #276（非病人表單）、#278（存檔雙向驗證、稽核、使用規範）、#280（測試帳號）、#282（查詢強制 `sheetid`、資料下載只含本人、`recNo` 作為嚴格的紀錄鍵、帶鍵開啟一律載入），院方 2026-11-22 核准紀錄主體設計（平台 `docs/PLAN-record-subject.md` 第 0A 節），同日部署到院內 LVAIW `/strucmed`（`b11e446`）與院外站台 `cgmh.ddns.net`（`01f8fa4`），並以院內正式倉儲實測。這一版以平台 `main`（`01f8fa4`）的 `docs/API-V2.md`「非病人表單」、`docs/gitbook/api-v2/strunote.md`、`web/js/embed-block.js`、`web/js/TempHtml.js` 為準，把規則、檢查、說明改成確定的。plugin 仍然沒有、也不提供查詢或存檔病人紀錄的 tool。

**3.15.0「待平台確認」各項的答案**

| 3.15.0 的推定 | 平台現況 | 這一版 |
|---|---|---|
| 保留代碼實際值 | `APP-NP`（`V2:Note:NoPatientChtno`；空字串＝停用） | 說明文字不變；`online_features` 新增 `runtime.no_patient` 回站台實際值 |
| 非病人表單的 `opdno` | 表頭 `Opdno`＝`APP`、`Deptno`＝`APP`；`opdno` 是「紀錄主體」，現行固定 `APP` | `W_NOPATIENT_OPDNO_FUNC` 的訊息由「多半是空值」改成「讀到的是紀錄主體代碼 `APP`」 |
| `strucmed.context` 的內容 | `chtno: ''`、`opdno: ''`、`noPatient: true`（不送保留代碼） | `W_NOPATIENT_EMBED_CONTEXT`、`EmbedPageContract.md` 改寫（原本寫「仍送出保留代碼」是錯的） |
| 嵌入頁 `params` 的 `{opdno}` | 與 `{chtno}` 同為 `E_EMBED_NOPATIENT`：編輯器擋存檔、runtime 不載入 | `W_NOPATIENT_EMBED_OPDNO` → **`E_NOPATIENT_EMBED_OPDNO`（error）** |
| 平台部署前的暫行做法 | 院內、院外站台都已部署（2026-11-22） | 所有「暫行輸入固定代碼」的文字移除，改成「站台是否支援」 |

**會影響既有用法的變更**
- **`{opdno}` 由 warning 升為 error**：非病人表單的嵌入頁 `params` 帶 `{opdno}`，3.15.x 只警告（`W_NOPATIENT_EMBED_OPDNO`），現在是 `E_NOPATIENT_EMBED_OPDNO`——不能輸出、不能上架。嚴重度規則不變：新建或這次才設成非病人的一律 error；原表單本來就是非病人表單、這次沒動到的嵌入頁列 warning（原表單既有）。代碼 `W_NOPATIENT_EMBED_OPDNO` 不再出現。
- **非病人表單預設多寫 `f_autoLoadOnOpen: true`**：`options.no_patient: true` 現在一併預設 `auto_load_on_open: true`（明確給 false 時不寫）。3.15.x 建出的非病人表單沒有這個鍵，匯入後原樣保留並列 `W_NOPATIENT_AUTOLOAD`。
- **一般表單的輸出不變**：不寫 `f_nopatient`、`f_autoLoadOnOpen`，iot 的鍵與順序與 3.15.1 相同（測試固定）；沒有任何 `NOPATIENT` 訊息；`W_EMBED_DATAFLOW` 的文字不變。

**MCP：選項**
- `form_create`／`form_update_meta`／`form_build` 的 `options` 新增 `auto_load_on_open`（→ iot `f_autoLoadOnOpen: true`，編輯器「開啟表單時自動取出本次就醫最近一次紀錄」）。只有 true 才寫出。非病人表單預設 true：struNote 不帶 `recNo`，每人每張表單只有一筆，沒勾時開頁是空白、存檔會覆寫上一筆（平台 2026-11-22 院內實測的覆寫陷阱；帶 `recNo` 開啟時平台一律載入，不受這個選項影響）。改版 draft 直接改來源 iot，`iot_options` 多回 `f_autoLoadOnOpen`。
- 範本套件 v2：`$defs/iotOptions` 新增 `f_autoLoadOnOpen`（布林），套件驗證拒絕非布林值；`f_nopatient` 的說明更新。

**MCP：`form_validate`（非病人表單才檢查）**
- error 新增 `E_NOPATIENT_EMBED_OPDNO`（見上）。`E_NOPATIENT_EMBED_CHTNO` 的訊息改為平台的實際行為（編輯器擋存檔、runtime 不載入，`E_EMBED_NOPATIENT`）。`E_NOPATIENT_HISQUERY`、`E_NOPATIENT_LOOKUPDW` 補「平台執行時不送出」。
- warning 新增：
  - `W_NOPATIENT_AUTOLOAD`：沒有開「開啟時自動取出」（明確關閉，或來源表單沒有勾）。
  - `W_NOPATIENT_HIS_LIST`：設了捷徑與作業別（會出現在 HIS 清單）。HIS 內開啟時 HIS 仍帶真實病歷號，存檔會被平台的雙向檢查拒絕；站台關閉 API 存檔或退回直連倉儲時伺服器擋不到，紀錄會存在該病歷號下。
- 訊息更新：`W_NOPATIENT_LOADDOC`（平台只取回這張表單、同一個 `recNo`、自己建立的紀錄；拿掉「平台尚未部署前可能取到別人的」）、`W_NOPATIENT_OPDNO_FUNC`（見上表）、`W_NOPATIENT_EMBED_CONTEXT`（見上表）、`W_NOPATIENT_DICT_WRITE`（補「只有建立者本人查得到、下載得到，資料下載對原作者與管理者也只含本人的紀錄，目前無法彙整他人的紀錄」）、`W_NOPATIENT_FORM`（紀錄表頭 `chtno`＝`APP-NP`、`deptNo`＝`APP`、`opdno`＝`APP`、`recNo`＝紀錄鍵；只有本人查得到、查詢須帶 `sheetid`；HIS 內不能存檔；站台是否支援）。非病人表單的 `W_EMBED_DATAFLOW` 改寫成「送出科別、使用者（病歷號與門診序號是空字串，另帶 `noPatient: true`）」。

**MCP：嵌入頁檢查與平台 `embed-block.js` 同步**
- `src/embed.mjs` 是平台 `web/js/embed-block.js` 的對應實作，`test/embed.test.mjs` 在找得到平台副本時逐字比對訊息與結果。平台加了 `E_EMBED_NOPATIENT`、`W_NOPATIENT_HIS`、`W_NOPATIENT_LOOKUP` 之後，這項比對在平台 repo 放在旁邊的開發機上會失敗（`main` 也一樣；找不到平台副本的環境會略過比對，所以不會發現）。這一版補上三則訊息、`isNoPatientForm`、`patientParams`，`validateForm` 對帶 iot `f_nopatient` 的完整範本 JSON 回 `E_EMBED_NOPATIENT`（`CODES` 12 → 13）。`form_validate` 不受影響：它只傳區塊、沒有 iot，非病人表單的回報仍是 `E_NOPATIENT_EMBED_CHTNO`／`E_NOPATIENT_EMBED_OPDNO`。

**MCP：站台是否支援非病人表單**
- `online_features` 的 `runtime` 新增 `no_patient`，來源是站台 `GET api/v2/runtime/features` 的 `noPatientChtno`：有值 → `{ supported: true, chtno }`；沒有這個欄位（站台尚未更新）或空字串（站台停用）→ `{ supported: false, reason }`。院內、院外站台 2026-11-22 起都回 `APP-NP`（院外已實測，見「尚未確認」前一段）。
- 不支援的站台會把 `f_nopatient` 的表單當成一般表單、要求病歷號：規則改成「不要在那個站台使用，不輸入真實病歷號，也不自行輸入保留代碼」（已更新的平台對一般表單帶保留代碼回 400；代碼由平台決定，範本與用戶端只送旗標）。沒有登入、無法判斷時，交付寫「尚未確認」，不推定。

**manifest 與定稿檔**
- manifest「## 非病人表單」改寫：站台支援、紀錄表頭、只有本人查得到與下載得到、HIS 內不能存檔、開啟時自動取出的狀態、保留代碼登錄（`chtno` 為 `Shortcut` 或以 `APP` 開頭的都不是病人紀錄；`500` 是測試用病歷號）。`form_create`／`form_import`／`form_update_meta` 的 `no_patient_note` 與上架 plan 的 `no_patient` 同步改寫（共用 `model.mjs` 的 `NOPATIENT_NOTE`）。

**skills／agents／references**
- `FormDesignRules.md`〈非病人表單〉整節改寫：站台是否支援、取捨表（加「HIS 內開啟」「紀錄筆數」）、新小節〈紀錄主體與紀錄鍵（`opdno`、`recNo`）〉（一筆紀錄由 `user`＋`sheetid`＋`opdno`＋`recNo` 定位；`recNo` 由表單頁 `?recNo=` 帶入，英數字與 `_`、`.`、`-`，最多 64 字，沒帶時是 `none`、自成一個鍵；只認完全相同的 `recNo`；帶 `recNo` 開啟一律載入；struNote 沒有輸入 `recNo` 的地方，每人每張表單一筆；取值規則須先登錄）、〈查詢、下載與分析〉（查保留代碼必須帶 `sheetid`，否則 400，`DRAWimg`／`XMLtxt` 例外；只回自己建立的紀錄；資料下載只含本人；保留代碼登錄）、檢查代碼表、交付必須告知。
- `build-form-app`：**B1 對非病人表單明確擋下**（第 4c 步與清單列一律 ✗「不能在 HIS 內使用，請改走 B2」；原本只寫「通常不從 HIS 開」）。B2 第 3b 步改寫：先看 `runtime.no_patient`、建議 H1、多筆紀錄怎麼帶 `recNo`、查詢與下載的限制。`AppBuildWorkflow.md` 新增 §2b。
- `create-form`（選項說明與交付 3b）、`edit-form`、`publish-form`（定稿前以 `online_features` 確認站台支援）、`FormulaMacroRules.md`、`Gates.md`、`PublishWorkflow.md`、`RevisionWorkflow.md`、`EmbedPageContract.md`、`form-planner`（不設作業別；需求要彙整他人紀錄時列待決）、`form-builder`、`form-reviewer`（`W_NOPATIENT_AUTOLOAD`、`W_NOPATIENT_HIS_LIST` 列「必須修正」）、三份 README 同步。

**評估後沒有做的**
- `G_OPDNO()`／`GETOPDNO()`／`GETPACSNO()` 沒有升為 error：平台照常回值（`APP`），不擋；只改訊息。
- `LOADDOC`／`LOADXML` 維持 warning：平台已限制為這張表單、同一個 `recNo`、自己的紀錄，使用上是安全的。
- 沒有新增 `recNo`／`opdno` 的表單選項：兩者是開啟表單頁的 APP 帶入的執行期值，不在範本定義裡；取值規則要先向平台登錄。
- **表單 APP 範本（`templates/form-app/`）沒有改**：H0／H2 產生的 APP 清單頁仍是同一個病歷號欄位（非病人表單也要填值才能開，平台會忽略這個值），也不帶 `recNo`。這次只改規則、檢查、說明與測試；範本改成依 `me/notes` 的 `noPatient` 免填病歷號、支援 `recNo` 列為後續工作。文件已寫明這個限制並建議非病人表單走 H1（struNote）。產生的 APP 與 `scaffold-form-app.mjs` 沒有查詢紀錄的程式（測試固定），不受「查詢須帶 `sheetid`」影響。
- 本機預覽頁（`form_preview(html)`）沒有改：預覽不需要病歷號，也不模擬 `recNo`。

**院外站台實測（2026-11-22，唯讀 GET，未登入）**
- 平台 `main` `ff2c22d` 的 `docs/CHANGELOG.md` 記錄院外站台 `cgmh.ddns.net` 已部署 `01f8fa4`（含 #276、#278～#280、#282、#283）。
- `GET https://cgmh.ddns.net/api/v2/runtime/features` 回 200：`noPatientChtno: "APP-NP"` → `runtime.no_patient` 會是 `{ supported: true, chtno: "APP-NP" }`。`GET api/health` 回 200。
- 前端檔案：`js/embed-block.js` 含 `E_EMBED_NOPATIENT`；`TempHtml.html` 引用 `TempHtml.js?v=20261124h`、`embed-block.js?v=20261120`；`js/TempHtml.js` 含嚴格紀錄鍵（`noPatientRecNoKey`）與 `strucmed.context` 的 `noPatient` 處理。
- 規則文字因此改成「院內、院外站台都已支援」；`runtime.no_patient` 的判斷保留，用在其他站台、回退後的站台或無法確定版本時。
- 沒有做：登入院外站台、以 MCP 的 `online_features` 實際呼叫、開表單或存檔。未帶使用者呼叫時 `save`、`query` 是 false（匿名呼叫的結果，不代表登入者的白名單狀態）。平台的部署紀錄也寫明院外「struNote 以測試帳號開非病人表單、存檔」尚未實測。

**尚未確認**
- 這一版沒有以真實站台實測（建立、上架、struNote 開啟、存檔）；平台行為引用平台 repo 的文件、程式與其 CHANGELOG 記載的院內實測結果。
- 「沒勾開啟時自動取出、不帶 `recNo` 時存檔會覆寫上一筆」是依平台 CHANGELOG 2026-11-22 的實測記錄（帶鍵情形）與修正說明（「沒帶鍵時仍依表單選項」）推得；不帶鍵的情形平台記錄裡沒有單獨的實測項目。

**測試**：見本版 PR 說明（Windows；與 `main` 的 4 項環境性失敗相同）。`test/nopatient.test.mjs` 13 → 16 項並改寫既有斷言：四個預設與 `auto_load_on_open`、一般表單 iot 鍵與順序固定、`E_NOPATIENT_EMBED_OPDNO`、`W_NOPATIENT_EMBED_CONTEXT`／`W_EMBED_DATAFLOW` 的新文字、`W_NOPATIENT_LOADDOC`、`W_NOPATIENT_HIS_LIST`、`W_NOPATIENT_AUTOLOAD`、`W_NOPATIENT_DICT_WRITE`、manifest 各點、套件驗證、規則文件一致性（沒有過時的暫行做法；〈紀錄主體與紀錄鍵〉、查詢限制、B1 擋下、保留代碼登錄都在；產生的 APP 沒有查詢紀錄的程式）。`test/online.test.mjs` 新增 1 項（`runtime.no_patient` 三種情形）並更新上架 plan 的斷言。

## 3.15.1（MCP 2.18.1）— 2026-11-20：預覽伺服器改由 MCP 常駐承載（修復 Antigravity 預覽連線被拒）；Antigravity Windows hook 免裝 Node.js

**預覽伺服器改由 MCP 行程常駐承載（`form_preview(format: "html")`）**
- **問題**：Antigravity（Windows）的 `run_command` 在指令結束時會回收整個子行程樹，`scripts/preview.mjs` 以 `detached: true` 背景啟動的 `serve.mjs` 在印出連結後立刻被結束，使用者點開預覽連結出現 `ERR_CONNECTION_REFUSED`。
- **修正**：
  - `tools/v0-harness/serve.mjs` 抽出 `startPreviewServer()`，同時保留獨立 CLI 執行模式。
  - 新增 `mcp/strucmed-mcp/src/preview-server.mjs`，由常駐的 `strucmed-mcp` 行程直接啟動／沿用只聽 `127.0.0.1` 的本機預覽伺服器（遇到被占用的埠自動跳下一個、runtime 變更時自動重啟、MCP 結束或閒置超時時自動關閉並清理 `server.json`，不留孤兒行程）。
  - `server.mjs` 在 `form_preview(format: "html")` 且 runtime 可用時自動確保預覽伺服器啟動，直接回傳 `url`、`link`、`port`、`server`；舊版或獨立執行 `scripts/preview.mjs` 時也會自動沿用同一台伺服器。
  - 更新 `skills/verify-runtime/SKILL.md`、`rules/AGENTS.md`、`tools.mjs` 說明。
  - 新增 `mcp/strucmed-mcp/test/preview-server.test.mjs`（涵蓋 MCP stdio 端到端預覽、審閱送出與讀回、`preview.mjs` 沿用、埠衝突跳埠、runtime 切換重啟、MCP 關閉自動清理）。

**Antigravity：Windows 不用另外安裝 Node.js 也能跑 G2 定稿 hook**
- Windows 版 Antigravity 沒有 `agy-node` 指令：MCP 的 `agy-node` 由 Antigravity 內部對應到內建 Node（log：「Using bundled agy-node」），hook 在 cmd.exe 執行，看不到這個對應。沒有裝 Node.js 的電腦，3.15.0 的 hook 仍會擋下所有 `call_mcp_tool`。
- `hooks.json` 的指令最後加一個選擇：`(set ELECTRON_RUN_AS_NODE=1&& "%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe" hooks/antigravity/validate-gate.js)`，以 Electron 的 `ELECTRON_RUN_AS_NODE` 讓 `Antigravity.exe` 當 Node（v24）執行。macOS／Linux 的 sh 遇到這段會失敗、照舊阻擋。全部找不到時仍以非 0 結束、阻擋。
- `test/host.test.mjs` 檢查四個選擇與這一段。README 支援表改寫。
- 實測（本機 Windows、Antigravity 2.0 app 內建 Electron 44.9.1）：cmd.exe 在 PATH 沒有 node 時走 `Antigravity.exe`，回 `{"decision":"ask"}`；空輸入回 deny；sh 完全沒有 node 時 exit 1。未在 Antigravity 對話中實際觸發 hook；Antigravity 裝在預設位置以外時不適用。

## 3.15.0（MCP 2.18.0）— 2026-11-20：非病人表單（`no_patient` → iot `f_nopatient`）；Antigravity hook 支援 Windows

發佈（2026-11-20）：strucmed-plugin `b1f87ed`（已推送 main；發佈樹由本 repo `6663319` 產生）。發佈時：`release-plugin.mjs` ok、246 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）333 項：327 過、4 失敗、2 略過，失敗的 4 項是預覽頁的埠與 symlink 測試（Windows 環境問題，main 上相同）。tag：strucmed-plugin `v3.15.0`（→ `b1f87ed`）、本 repo `v3.15.0-src`（`6663319`）；GitHub Release「strucmed 3.15.0（MCP 2.18.0）：非病人表單、批次建置 form_build；Antigravity hook 支援 Windows」。尚未：從市集更新後的對話實測、Windows 上的 Antigravity 實測、平台端 `f_nopatient` 實測。 3.14.0 未單獨發佈，與本版一起發佈。

**Antigravity：G2 定稿 hook 支援 Windows**
- `hooks.json` 的 `strucmed-gate` 原本用 sh 的 `for … do … done` 找 node，Windows 由 cmd.exe 執行時出現「n was unexpected at this time.」，所有 `call_mcp_tool` 都被擋下。改成 cmd.exe 與 sh 都懂的 `agy-node … || "$HOME/Library/Application Support/Antigravity/bin/agy-node" … || node …`；三個都找不到時指令以非 0 結束，仍然阻擋。`validate-gate.js` 收到空輸入時改為阻擋（前一個 node 失敗後重跑時 stdin 已讀完，不能放行）。實測：本機 cmd.exe 與 sh 都回 `{"decision":"ask"}`；Antigravity 2.0 app 在 Windows 上未實測。

依據：院方決定——醫學教育等與病人無關的表單（例「教案一頁通」：教師備課、上傳參考資料、院內 LLM Gateway 產生教案）由平台自動帶固定保留代碼開啟，struNote 不再要求病歷號。平台端在 `kunjulin/strucmed` 另行實作，介面約定：範本 tempdata 的 iot 項目新增布林 `f_nopatient`（預設 false）；平台以保留代碼（預設 `APP-NP`）開啟非病人表單，「上次紀錄」只看自己的。**平台尚未部署前**，struNote 仍會要求病歷號，暫行做法是輸入固定代碼，且不要用倉儲以病歷號查詢這類紀錄。

**MCP：選項**
- `form_create` 的 `options` 新增 `no_patient`（→ iot `f_nopatient: true`）。true 時預設一併 `f_chtno: false`、`f_opdno: false`、`hide_prev_icon: true`；使用者明確指定時以指定值為準（`W_NOPATIENT_OPTION` 提醒）。一般表單**不寫出** `f_nopatient`，輸出與 3.13.0 逐位元相同。
- `form_update_meta` 新增 `options`（同一組選項，只改有帶的鍵）。新 draft 改 `meta.options`；改版 draft 直接改來源的 iot 選項，回 `options_changed` 與 `iot_options`。`no_patient: true` 一併套用上述三個預設；`no_patient: false` 只移除 `f_nopatient`，不自動改回其他選項。
- `options` 現在會檢查：不認得的鍵回 `E_UNKNOWN_KEY`、型別不對回 `E_INVALID_INPUT`；空字串與 null 視同沒給。**會受影響的既有用法**：以前 `form_create` 的 `options` 帶錯鍵或錯型別會被靜默忽略，現在會被拒絕。
- 匯出 `.htm`（舊版 tempdata 與套件）、`.package.json`、`form_import`（三種來源）、改版、`online_template_create`／`online_template_update` 都保留 `f_nopatient`。`form_create`／`form_import`／`form_update_meta`／`form_validate` 回 `no_patient: true`。
- 範本套件 v2：`schemas/strucmed-template-v2.schema.json` 新增 `$defs/iotOptions`（`f_nopatient` 布林，預設 false）；套件驗證拒絕非布林的 `f_nopatient`。套件的 `template` 沒有對應欄位，選項只在 `form` 的 iot。

**MCP：`form_validate`（非病人表單才檢查）**
- error：`E_NOPATIENT_HISQUERY`（label HIS 參照、巨集 `HISQUERY`）、`E_NOPATIENT_LOOKUPDW`（`LOOKUPDW`、`DWLOOKUP`、`LOOKUPDEFAULTSETTING`、`SETLOOKUPDEFAULT`、`LOOKUPIOT`）、`E_NOPATIENT_DICT_READ`（字典角色 `fromhis`／`puthis`：開表單時以病歷號從倉儲帶值，等同宣告式的 LOOKUPDW）、`E_NOPATIENT_CHTNO_FUNC`（`G_CHTNO()`、`GETCHTNO()`：讀到的是保留代碼）、`E_NOPATIENT_EMBED_CHTNO`（嵌入頁 `params` 用 `{chtno}`）。
- warning：`W_NOPATIENT_OPDNO_FUNC`（`G_OPDNO()`、`GETOPDNO()`、`GETPACSNO()`）、`W_NOPATIENT_EMBED_OPDNO`（`{opdno}`）、`W_NOPATIENT_EMBED_CONTEXT`（embed 仍以 `strucmed.context` 送出保留代碼）、`W_NOPATIENT_LOADDOC`（`LOADDOC`、`LOADXML`）、`W_NOPATIENT_OPTION`、`W_NOPATIENT_DICT_WRITE`（寫入字典的值都在同一個保留代碼下）、`W_NOPATIENT_FORM`（每張都有；交付時必須告知平台部署前的暫行做法與「不要用倉儲以病歷號查詢」）。
- 嚴重度：本工具新建的表單、或這次以 `form_update_meta` 才設成非病人的，違規一律 error（不能輸出、不能上架）；改版時原表單本來就是非病人表單、這次沒動到的部分照既有慣例列 warning（原表單既有），改到就是 error。
- 函數名稱只比對字串以外的部分（提示詞文字提到函數名或 `{chtno}` 不算）；舊式整段以引號包住的步驟也會檢查。`{user}`、`{deptNo}`、`G_USERNM()`、`G_DEPTNO()`、LLM 巨集、附件容器不受影響。
- 評估後**沒有**列為 error 的：`{opdno}` 與讀就醫號的函數（介面約定沒有定義非病人表單的就醫號，只警告）；`LOADDOC`／`LOADXML`（平台只給看自己的紀錄，只警告）。

**manifest 與定稿檔**
- manifest 多一節「## 非病人表單」（struNote 不需病歷號、平台以保留代碼開啟；平台部署前的暫行做法；不要用倉儲以病歷號查詢；舊版編輯器另存可能遺失選項），「套件內的選項」與「保存前確認清單」各加一列。
- `form_export`、`online_template_create`、`online_template_update` 的 plan 新增 `no_patient` 說明；`Gates.md` §2、§3 與 `PublishWorkflow.md` §3、§5 規定定稿檔「### 上架」列出並在交付時告知。

**skills／agents／references**
- `FormDesignRules.md` 新增〈非病人表單〉：何時提出、取捨表、檢查代碼、交付必須告知。`FormulaMacroRules.md`、`RevisionWorkflow.md`、`AppBuildWorkflow.md` 同步。
- `create-form`：需求明顯與病人無關（教案、備課、會議紀錄、教學評量的教師備課、行政登記）時在需求階段提出「非病人表單」選項並寫清楚取捨；交付新增第 3b 點。`edit-form`：`form_update_meta` 的 `options`、把既有表單改成非病人表單的做法。`publish-form`：定稿檔與交付。`build-form-app`：B1 檢核表新增「非病人表單」一列與第 4c 步，B2／H1 struNote 的計畫與交付。
- `form-planner`（第 8b 步：草案不得有病人資料讀取，需求衝突回 `Blocked`；沒被告知時只列待決、不自行設定）、`form-builder`（`form_create` 帶 `options.no_patient`；遇 `E_NOPATIENT_*` 不自行刪改）、`form-reviewer`（檢查 6e；`Ready` 條件加上設定與草案一致、沒有 `E_NOPATIENT_*`）。

**待平台確認**
- `f_nopatient` 以外的行為都依介面約定推定：保留代碼實際值、非病人表單的 `opdno`、`strucmed.context` 的內容、舊版編輯器另存是否保留未知的 iot 鍵、`api/v2` 寫入時是否保留。平台部署後請以真實站台實測一張非病人表單（建立、上架、struNote 開啟、存檔、上次紀錄），再決定 `{opdno}` 等是否升為 error。
- 本機預覽頁（`form_preview(html)`）沒有改：預覽本來就不需要病歷號。

**測試**：`mcp/strucmed-mcp` `node --test`（Linux，Node 22；合併 main 的批次建置 `form_build` 之後重跑）333 項：332 過、0 失敗、1 略過（`catalog: builtin list matches the vendored Calx`，需要平台 repo 副本，環境性）。新增 `test/nopatient.test.mjs` 13 項（含 `form_build` 的 `create.options.no_patient`）（選項寫入與預設、一般表單輸出不變、選項檢查、乾淨表單通過、各 `E_NOPATIENT_*` 觸發與不觸發、`.htm`／`.package.json`／manifest 匯出與兩種來源重新匯入保留、改版的 warning／error 分級、`form_update_meta`）與 `online.test.mjs` 1 項（上架 plan 列出、POST 的 iot 帶 `f_nopatient`）。

---

## 3.14.0（MCP 2.17.0）— 2026-11-20：示範後的摩擦點修正八項（runtime 副本尋找與**從站台抓＋雜湊驗證**、批次建置 `form_build`、小表單快速路徑、定稿檔瘦身、示範表單字典模式、flag `browserApprove`、**SBOM**）

未單獨發佈，與 3.15.0 一起發佈。

來源：2026-11-10 在嘉義長庚用 3.11.1 做示範（只有身高、體重、BMI、體重分級四欄的表單），實際遇到的摩擦點。三種工具（Claude app、Codex、Antigravity）的相容性不變：沒有引入只有某一個 client 有的 tool 或行為。

**1. runtime web 副本的尋找與錯誤訊息（影響最大）**
- `src/runtime-web.mjs` 的 `findRuntimeWeb(root)` 原本只試三個相對於工作目錄的位置（`<ws>/strucmed/web`、`<ws>/repo/strucmed/web`、`<ws>/../strucmed/web`）。示範時工作目錄是 app 產生的暫存資料夾，離平台 repo 很遠，所以 `form_preview(format:"html")` 回 `runtime_available: false`，整個審閱迴圈退回對話。預覽功能本身沒壞，壞的是「找路徑」與「找不到時的訊息」。
- 順序改為：`STRUCMED_RUNTIME_WEB` → **本機快取 `<HOME>/.strucmed/runtime-web.json`** → 目錄搜尋。任何來源解析出可用路徑時，`scripts/check-env.mjs` 就把它寫回快取（`saveRuntimeWeb`），之後換工作目錄也找得到（不能設環境變數的工具，例如以 plugin 安裝的 Antigravity，跑一次 `check-env.mjs` 就好）。快取路徑可用 `STRUCMED_RUNTIME_WEB_CACHE` 改，`none` 停用。
- 候選從 3 個擴充為：工作目錄本身與**往上最多 4 層**的 `strucmed/web` 與 `repo/strucmed/web`，再加 HOME 底下常見的 checkout 位置（`~/repo`、`~/source/repos`、`~/src`、`~/git`、`~/projects`、`~/Documents/StrucMed/repo`、`~/Documents/StrucMed`、`~`）。沒有寫死任何一台機器的路徑。
- 找不到時的訊息改成能照著做：直接給該平台的設定指令（Windows `setx STRUCMED_RUNTIME_WEB "<路徑>"`、其他 `export STRUCMED_RUNTIME_WEB=<路徑>`）、說明**要重開 AI 工具**、指出設定好後跑一次 `check-env.mjs` 會寫進快取，最後才列試過的位置（只列前 6 個）。訊息由 `runtime-web.mjs` 的 `helpText()` 單一實作，`form_preview` 的 `notes`、`scripts/preview.mjs`、`scripts/check-env.mjs` 三處一致。
- `form_preview` 的 `notes` 另寫出副本來源是 `env`、`cache` 還是目錄搜尋；`check-env.mjs` 的 `runtime_web` 多回 `source`、`cache_file`、`cache_written`、`tried`。

**2. 新增批次建置 tool `form_build`**
- 示範時三個子代理建一張四欄表單，加上 `agents/form-builder.md` 的「每一輪只送出一個工具呼叫」，八次以上的循序來回。`form_build` 把它壓成一次呼叫。
- 吃整份結構：`create`（`form_create` 的參數）或 `draft_id`、`areas`（每個區塊是 `form_add_area` 的參數，另有 `id` 與 `controls`）、`controls`（`form_add_control` 的參數，另有 `id`）、`updates`（第二輪的 `form_update_control`）。
- 內部**重用現有單筆呼叫的程式路徑**（直接呼叫那些 tool 的 handler）：先建區塊、再建控制項（說明文字＋控制項＋換行），最後第二輪回填 `formula`／`action_script`（與 embed 的 `outputs`），再跑一次 `form_validate`。行為、警告與錯誤碼（`E_UNKNOWN_KEY`、`E_EMBED_*`、`W_DICT_PREFER_SYSTEM`、`W_NEW_DICTIONARY`…）與逐筆呼叫完全相同；測試逐一比對同一張表單批次建與逐筆建的 draft 內容與警告，一字不差。
- 參照用穩定 ID：`form_add_area` 與 `form_add_control` 各占用剛好 1 個 itemid、依呼叫順序，所以 `form_build` 先**唯讀**算出每個 `id` 的 itemid，再把 `reference`／`action_id`／`fur_action_id`／`further`／`formula`／`hisquery`／`action_script` 與 embed 的 `inputs`／`outputs` 裡的 `{C3}` 換成實際值（`formula` 與 `action_script` 換成 `A<itemid>`），回傳 `mapping`。所以可以引用之後才建的欄位，`A<itemid>` 與 `action_id` 都解得開。每一步另核對實際 itemid 與預測相同，不同就停止（`E_DUP_ITEMID`），不會默默綁錯。
- **所有能先檢查的都在動筆之前檢查完**（未知鍵、`id` 格式與重複、`create`／`draft_id` 擇一、占位符解不開、`updates` 的 `id`／`itemid`），失敗時一個區塊也沒建。
- 中途失敗：錯誤碼與訊息**沿用原本那個 tool**，訊息後面附「失敗在哪一步、draft 保留、已建幾個區塊幾個控制項」，`details.build` 寫出 `failed_at`、`steps`、`mapping`、`built`、`pending_updates`（args 可原樣再呼叫）與 `next`。draft 留在明確狀態，呼叫端接著修而不是整張重來。非 `ToolError` 的意外錯誤才回新錯誤碼 `E_BUILD_FAILED`。
- `agents/form-builder.md` 改用 `form_build`（tools 清單加上兩種前綴的 `form_build`）；`skills/create-form/SKILL.md` §3、`skills/edit-form/SKILL.md` §3 跟著改。**「一輪一個工具呼叫」的規則只留給建完之後的修補**與 `form_build` 不適用的情況（插在既有欄位中間、只改一兩個欄位）。表單 JS 不在 `form_build` 內，仍由 `form_set_script` 在建完後一次設定。
- MCP 伺服器的 `instructions` 與離線 tool 清單（25 → 26）跟著更新。

**3. 小表單快速路徑**
- `skills/create-form/SKILL.md` §3 與 `skills/edit-form/SKILL.md` §3 寫明門檻，不留給臨場判斷：1 個區塊、控制項 ≤ 6、沒有巨集／LLM／表單 JS／嵌入頁面、沒有待新建字典 → skill 直接用 `form_build` 建，**略過 `form-planner`**，`form-reviewer` 只跑一輪（最後一輪）。超過門檻才走三代理流程。
- 快速路徑仍然要做：每個存檔欄位的 `dictionary_suggest`、每條計算式的 `formula_check`、`form_validate`、預覽頁審閱、G2。省掉的只有草案檔與 reviewer 的中間輪次。沒有草案檔時「審閱修改紀錄」改記在 `.strucmed/plans/<draft_id>/changes.md`。

**4. 定稿檔瘦身**
- `references/Gates.md` §3 與 `skills/publish-form/SKILL.md`：「### 驗證結果」**每條計算式只留一列**（`labeled`、白話、「通過幾／共幾」），試算細節指向 `review.md` 的「## 試算」；只有不符或無法離線試算的樣本才在該列下面逐列展開。warning 的本文只寫在「### 警告」，不在驗證結果重複。
- 「### 警告」**同一件事只寫一行**：既有字典沒有補述併成「既有字典 N 本無補述（名稱…）」一行（`W_DICT_NO_MEMO`、`W_MEMO_INCOMPLETE`、`W_MEMO_NO_MEANING`、`W_MEMO_EXISTING_REPEAT` 算同一件事），`W_REF_NO_MEMO` 去重後也只寫一行，其他同碼的警告併成一行。比照 MCP 在 CSV 重複匯回時用 `W_MEMO_EXISTING_REPEAT` 併過一次的做法。
- `agents/form-reviewer.md` 的輸出同樣去重（「## 必須修正」不併：每一項都要能照著改）。

**5. 示範表單的字典模式**
- `agents/form-planner.md`：呼叫端標示是示範或測試表單時（判斷依據：不上架、沒有捷徑也沒有作業別），`confidence: high` 的候選直接綁定；同層級的近似候選（`HEIGHT` vs `HEIGHT2`、`WEIGHT` vs `WEIGHT2`）與信心較低的替代字典只記成該欄的備註，**不列會停下來問人的「### 待決」**。本科層級（體系／本科／次專／科部）的候選一律不問；他科候選維持原本要問的規則。memo 與需求衝突仍列「### 待決」（那是臨床定義問題）。
- `skills/create-form/SKILL.md` §3 第 1 步把「是不是示範或測試表單」傳給 planner。

**6. feature flag `browserApprove`（預設 `true`）**
- `feature-flags.json`、`src/flags.mjs`、`src/approve.mjs`：預設 `true`，行為與 2.3.0 起完全相同。設成 `false` 時第二段呼叫（帶 `confirm_token`）直接寫入，不開 127.0.0.1 那一頁——遠端或用手機操作這個工具時碰不到它。
- 兩段式 `confirm_token`（含「只能用一次」與「必須是第一段記下的同一份 plan」）與 G2 在對話中的核准都照舊，沒有放寬。`STRUCMED_NO_BROWSER=1` 的語意不變（只是不自動開瀏覽器）。
- **取捨誠實寫出來**：`references/SecurityInvariants.md` 第 2 條、`references/PublishWorkflow.md` §4、`skills/publish-form/SKILL.md`、README〈遠端操作：關掉瀏覽器確認頁〉都寫明「`browserApprove: false` 再加上 AI 工具處於自動核准模式時，就沒有任何在 AI 之外的人看過 plan」。
- flag 關閉時每份 plan 都會多一條 `W_NO_BROWSER_APPROVE`（`approve.offer()` 併進 `plan.warnings`），所以它一定出現在定稿檔的「### 警告」；skill 不得省略或改寫，並要在對話中口頭說一次。`awaitApproval` 的回傳也帶 `browser_approve: false` 與同一條警告。
- 可攜的第二道把關寫成「**AI 工具自己的「要不要允許這次 tool 呼叫」提示**」（Claude Code、Codex、Antigravity 都有）；文件明確寫出**不要**把 `AskUserQuestion` 當成唯一閘門（Codex 與 Antigravity 沒有這個 tool）。
- `hooks/antigravity/validate-gate.js`：沒有 G2 定稿檔時仍回 `ask`，但 flag 關閉時 `reason` 改寫成「這個允許提示是唯一在 AI 之外的把關…自動允許的話就沒有人看過這份 plan」。它以 CommonJS 直接讀同一份 `feature-flags.json`（讀不到當 `true`）。`mcp_config.json`（Antigravity manifest）結構不變：MCP 與 hook 都落在 plugin 根目錄的同一份 flags 檔。

**7. runtime 副本改成從站台抓，並做雜湊驗證**（第 1 項的延伸）

來源：醫院資安審查要 SBOM 表，且不得使用中國來源不合規元件，所以「把平台前端內附進 plugin」正式排除——`TempHtml.html` 引用約 25 個第三方元件（jQuery、Bootstrap、moment、numeral、jstat、fancytree、html2canvas…），內附會把它們全部拉進 plugin 的合規與 SBOM 範圍。另外使用者本機那份是 `ver 20261018b`、站台已經是 `ver 20261108`，**版本漂移是現況，而且預覽畫面完全看不出來**。

- `src/runtime-fetch.mjs`（新）、`src/runtime-tools.mjs`（新，兩個 tool）。`findRuntimeWeb` 的順序變成：`STRUCMED_RUNTIME_WEB` → 本機快取 → 目錄搜尋 → **站台抓來的 `<HOME>/.strucmed/runtime`**（`source: "fetched"`）。`STRUCMED_RUNTIME_WEB_CACHE=none` 同時停用後兩者（都在 HOME 底下）。
- `runtime_fetch`（flag `runtimeFetch`，預設開）**兩段式**：第一次只回 plan（站台、網址、版本戳記、要抓幾個檔案、目標目錄、「這是對外連線」），同意後第二次帶 `confirm_token` 才連外；已有通過驗證的快取時第一次就回 `already`，要重抓才帶 `refetch: true`。
  - 只抓 **https 且與站台同源、在站台路徑底下**的網址（`http` 只放行 `127.0.0.1`／`localhost` 測試），轉址後的位置也檢查。**絕不從任何第三方 CDN 抓**。
  - 要抓哪些：`TempHtml.html` ＋ 它直接引用的 js／css（必要，少一個就整批失敗）＋ 這些 CSS 內 `url()` 的字型與圖片（選用，抓不到只記 `skipped`／`W_RUNTIME_SKIPPED`）。先寫暫存目錄再 rename 換過去，中途失敗舊快取不動、不留半套。單檔 8 MB、整批 48 MB 上限。
  - manifest `.strucmed-runtime.json`：來源網址與站台、抓取時間、版本戳記（從 `<!-- ver … -->` 解析）、每個檔案的 bytes 與 SHA-256。
- **開預覽前驗雜湊**：`form_preview` 與 `scripts/preview.mjs` 在 `source: "fetched"` 時重算每個檔案的 SHA-256，不符或缺檔就回 `E_RUNTIME_HASH`、`runtime_available: false`，**拒絕開**，不默默使用。
- **版本漂移主動講**：`runtime_status`（唯讀）比對站台目前的版本戳記，較新時回 `W_RUNTIME_STALE` 並請使用者決定，**不自動覆蓋**；使用者自己管理的副本（`source: "env"`）一律不動。結果寫 `runtime-drift.json`，`form_preview` 只讀它（**MCP 維持「預設離線」**，比對站台這件事只在 `runtime_status` 裡做）。站台連得到但超過 24 小時沒比對時 `form_preview` 回 `W_RUNTIME_UNCHECKED`；離線時不提醒（比不出來，提醒只是雜訊）。
- `form_preview` 新增回傳 `runtime_source`、`runtime_version`、`runtime_verified`；**預覽頁底部橫幅**寫出目前跑的 runtime 版本與來源（站台快取另標雜湊是否通過，失敗時整條變紅）。
- 文件：`skills/verify-runtime/SKILL.md` 多了第 0 步（開預覽前先 `runtime_status`）、`references/RuntimeVerification.md` §1、`references/SecurityInvariants.md` 第 10 條、README〈網頁預覽〉與〈runtime 副本從站台抓〉。

**8. SBOM 自動產生**

- `scripts/sbom.mjs`（新）產三份 CycloneDX 1.5 JSON ＋ `sbom-index.json`（列出三份與閱讀順序），**分開不混**：
  1. `sbom-plugin.json`（3 個元件）：自有程式（plugin 與 MCP 版本，標 `strucmed:runtime-dependencies: 0`）、改寫自 jQuery Calx 2.2.8 的計算式語法檢查（MIT，供應者 Xsanisty／Ikhsan Agustian，來源國 ID）、宿主提供的 Node.js ≥20（標 `strucmed:shipped-with-plugin: false`）。metadata 寫明對外連線、病人資料 403、以及「表單 APP 的相依不在這一份」。
  2. `sbom-form-app.json`（533 個元件）：從 `templates/form-app/package-lock.json` 產，含遞移相依、`purl`、`integrity` 轉成的 SHA-512 雜湊、`resolved` 來源網址；`dev` 的標 `scope: "excluded"`。metadata 明說這是**產出物相依，不是 plugin 的執行相依**，並記錄所有 `resolved` 都是 `registry.npmjs.org`（沒有鏡像或私有來源）。
  3. `sbom-runtime.json`：第 7 項那份 manifest 轉成 SBOM／provenance（站台版本戳記、每檔 SHA-256）。沒有快取時是空的一份並寫明原因，不是錯誤。
- 每一筆都有 `supplier` 與來源國（`strucmed:country`）；判斷不出來的標 `unknown`，**不猜**。
- 根目錄新增 `package.json`（只有 scripts、零相依，發佈時排除）：`npm run sbom`、`npm test`、`npm run check-env`。**不加 `type: "module"`**：`hooks/*.js` 是 CommonJS。
- `tools/release/release-plugin.mjs` 在複製之後產一份到 `<out>/sbom/` 並納入掃描（`--no-sbom` 可略過），summary 多一個 `sbom` 欄位；`sbom/` 進 `.gitignore`（發佈時重新產）。
- 文件：README〈SBOM〉一節（三份各是什麼、給誰看）。

**順手的三個硬化項**

- `tools/v0-harness/serve.mjs`：預覽網址加**一次性 nonce**（做法同 `src/approve.mjs`，伺服器啟動時產生、寫進 `server.json`，重啟就失效；`form_preview` 與 `scripts/preview.mjs` 從那裡讀來組網址），**閒置自動關**（`STRUCMED_PREVIEW_IDLE_MS`，預設 120 分鐘，`0`＝不關）。只聽 `127.0.0.1` 與 `Host`／`Origin` 檢查不動；`/__review` 帶了 nonce 就必須正確（沒帶仍照舊，交給 `Host`／`Origin`）。
- **審閱意見擋掉疑似個資**：規則集中到 `src/phi.mjs`（`validate.mjs` 改用它，行為不變），預覽頁載入 `/__harness/phi.js`（由 `phi.mjs` 產生，不在瀏覽器另寫一套），`serve.mjs` 在寫檔前再擋一次（**伺服器端是最後一道**：頁面端可被繞過）。被擋掉的 `values`／`text_output`／意見文字不寫進 review JSON，只留 `phi_dropped`（位置與原因），頁面也告訴使用者擋了哪幾個。
- **可驗證的範圍**寫進 `references/SecurityInvariants.md` 開頭與 README 顯眼處：`strucmed-mcp` 的 token 只能使用範本、字典與登入者自己的 struNote，平台對病人資料 API 一律回 403；對外連線四處一覽表。

**測試**（`node --test test/*.test.mjs`）
- `test/build.test.mjs`（新，9 項）：一次建完整張表單（`mapping`、第二輪回填、`form_validate`）、批次與逐筆的 draft 內容與警告一字不差、未知鍵在動筆前回 `E_UNKNOWN_KEY` 且沒有建出 draft、解不開的 `{C9}` 回 `E_INVALID_INPUT` 並列出已知 id、`create`／`draft_id` 擇一與續建時 itemid 接續、中途失敗沿用原錯誤碼並照 `pending_updates` 補完後通過、建區塊失敗時的階段與 `built`、embed 的 `outputs` 自動排到第二輪、`skip_validate`。
- `test/approve.test.mjs`：新增 `browserApprove` 兩種狀態（開著時仍要在確認頁按、plan 不加警告；關閉時不開頁直接放行、plan 帶 `W_NO_BROWSER_APPROVE` 且不重複加、仍只能用一次、仍要有第一段的同一份 plan）。
- `test/preview-env.test.mjs`：`runtime_web` 的新尋找順序（往上數層＋HOME 常見位置）、本機快取（`check-env` 寫、換工作目錄仍找得到、同路徑不重寫、沒有 `TempHtml.html` 不寫、`none` 停用）、找不到時的訊息含該平台的設定指令與「要重新啟動 AI 工具」。
- `test/runtime.test.mjs`（新，9 項，127.0.0.1 上的假站台，不連真站）：`runtime_fetch` 兩段式與錯 token、CSS 內 `url()` 的字型一起抓、manifest 的雜湊與來源、`findRuntimeWeb` 的 `source: "fetched"`、快取被改過或缺檔時 `form_preview` 拒絕開、必要檔案抓不到整批失敗且舊快取不動、`runtime_status` 的 `W_RUNTIME_STALE` 與不自動覆蓋、`check_site: false` 不連外、http 非本機主機不視為站台、flag `runtimeFetch`、`STRUCMED_RUNTIME_WEB_CACHE=none`；以及 `scripts/sbom.mjs` 的三份 SBOM。
- `test/review.test.mjs` 加 4 項硬化：`server.json` 的 nonce 與 `idle_ms`、疑似個資不寫進 review JSON（含 `phi_dropped`）、`/__harness/phi.js` 與 `src/phi.mjs` 同一組樣式、預覽頁橫幅。`preview-env`／`review` 的預覽網址斷言改帶 nonce。
- `test/no-silent.test.mjs` 的「所有工具 `additionalProperties:false`」涵蓋 `form_build`（它的 `inputSchema` 是 getter，所以 `additionalProperties` 寫在 getter 內）。
- 合併 `origin/main`（3.11.1 → 3.12.3）之後：**311 項、305 通過**。Windows 上剩 4 項既有失敗與本次無關：符號連結需要管理者權限（`http.test.mjs`）、預覽 harness 的換埠與 pid 偵測需 `lsof`／`ps`（`preview-env.test.mjs` 2 項）、`scripts/preview.mjs` 在 Windows 起不了背景 harness（`v02.test.mjs`）。
- 順手修掉三個環境相依的測試問題（與本次功能無關，但會干擾驗證）：`preview.mjs` 訊息的路徑分隔符斷言、`cards.test.mjs` 的匯出路徑分隔符、以及 `cards.test.mjs` 要卡片的測試沒有關掉 runtime 尋找（開發機常設 `STRUCMED_RUNTIME_WEB`，`cardsEnabled` 會因此翻掉）。

---

## 3.13.1（MCP 2.16.1）— 2026-11-20：移除已下架的 QWEN 語音服務

發佈（2026-11-20）：strucmed-plugin `babb666`（已推送 main；發佈樹由本 repo `d7af12e` 產生）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Linux）294 項：293 過、0 失敗、1 略過（需要平台 repo 副本）。tag：strucmed-plugin `v3.13.1`（→ `babb666`）、本 repo `v3.13.1-src`（`d7af12e`）；GitHub Release「strucmed 3.13.1（MCP 2.16.1）：移除已下架的 QWEN 語音服務」。tag 與 Release 於 2026-11-20 由維護者在本機補上。尚未：從市集更新後的對話實測。

院內 QWEN 語音服務已於 2026-10 底下架（3.13.0 把它列為「待院方確認」，此版處理）。
- `VOICETOTEXT(id, 'QWEN')` 不再接受：回 `E_ASR_PROVIDER`，訊息寫明「已於 2026-10 底下架，請改用 'ASUS'」。語音服務只剩 `'ASUS'`。
- 依既有慣例：本次新增或改到的巨集是 error（寫入當下拒絕）；改版時原表單既有、沒動到的列 warning（原表單既有），不擋上架，但那顆按鈕在 HIS 端已無法轉寫，請改成 `'ASUS'`。
- 文件：`MacroRecipes.md` R4、`docs/01`。
- 測試：`test/v02.test.mjs` 補 `'QWEN'` 與 `'ASUS'` 的案例。

---

## 3.13.0（MCP 2.16.0）— 2026-11-20：qwen 系列列為落日模型，建議與範例改用 `nemotron35`／`tnemotron35`；院外站台的 LLM／語音敘述更正

發佈（2026-11-20）：strucmed-plugin `96644ca`（已推送 main）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Linux）294 項：293 過、0 失敗、1 略過（需要平台 repo 副本）。tag：strucmed-plugin `v3.13.0`（→ `96644ca`）、本 repo `v3.13.0-src`（`9357086`）；GitHub Release「strucmed 3.13.0（MCP 2.16.0）：qwen 系列列為落日模型，改用 nemotron35／tnemotron35」。tag 與 Release 於 2026-11-20 由維護者在本機補上。尚未：從市集更新後的對話實測。

依據：院方決定（2026-11-19）——qwen 系列（`qwen3627b`、`tqwen3627b` 與 `-low`／`-medium`／`-high`、`qwen332b`、`tqwen332b`；閘道模型 `Qwen3.6:27B`、`qwen3:32b`）屬中國開源模型，**建議不採用**，LlmGateway 設落日條款，**2027-01-01 下架**。取代：Nemotron 3.5 Super VL（`nemotron35` 不思考、`tnemotron35` 思考，另有 `-low`／`-medium`／`-high`；只經院內 LlmGateway）。模型說明依 StrucMed GitBook「生成式 AI 巨集函數」。

**行為變化（MCP）**
- 新增落日常數 `LLM_SUNSET`（`src/calx-catalog.mjs`：下架日 `2027-01-01`、落日別名與替代寫法；調整只改這裡）。qwen 別名**仍認得**，不會變成 `E_LLM_MODEL_UNKNOWN`。
- **下架日之前**：
  - 本次新增或改到的巨集用了 qwen（含舊別名 `70b`、`gpt-oss-*`、模型取自欄位預設值、`LLMATTACH` 直接寫閘道 id）→ **`E_LLM_MODEL_SUNSET`（error）**：`form_add_control`／`form_update_control` 當下拒絕、不寫入 draft；`formula_check` 回 error。訊息附替代寫法，finding 另帶 `replacement`。
  - 改版時原表單既有、這次沒動到的巨集 → **`W_LLM_MODEL_SUNSET`（warning）**，不擋匯入、驗證、輸出與上架。只要改到該巨集（腳本、按鈕名稱、寫入目標）就要一併換模型。
  - 不需要白名單快取也會檢查；qwen 還在閘道上、狀態正常時一樣回報。
- **下架日（台灣時間 2027-01-01 00:00）起**：一律 `E_LLM_MODEL_DEPRECATED`（訊息寫明已下架與替代寫法）；原表單既有、沒動到的依既有慣例列 warning（原表單既有）。
- 替代對應：`qwen3627b`／`qwen332b` → `nemotron35`；`tqwen3627b`／`tqwen332b` → `tnemotron35`；`tqwen3627b-low`／`-medium`／`-high` → `tnemotron35-low`／`-medium`／`-high`。
- `E_LLM_MODEL_UNKNOWN` 的「可用」清單不再列出 qwen。
- `llmgateway_models`：別名對應把 `nemotron35`／`tnemotron35` 排在前面，qwen 標「落日：2027-01-01 下架，不要新用」；清單含 qwen 時回 `W_LLM_MODEL_SUNSET`。`llmgateway_chat_test`：qwen 仍可試跑（比對既有表單用），回 `W_LLM_MODEL_SUNSET`。
- 既有的 `W_LLM_MODEL_GATEWAY_ONLY`（`nemotron35` 系列只經院內 LlmGateway）不變。
- **會受影響的既有用法**：`.strucmed/policy.json` 的 `llm_models` 若只列 qwen，改用 `nemotron35` 後會回 `E_LLM_MODEL_POLICY`，請一併更新清單。

**建議、範例、樣板**
- `ModelWhitelist.md` §3 改寫：整理、摘要、擷取、長文件（約 262K 上下文）用 `nemotron35`；推理（鑑別診斷、依準則判斷、多條件比對）用 `tnemotron35`，固定格式用 `tnemotron35-low`（後綴調的是回答的變化程度，不是思考長短）；一次看多張影像、讀影像上的文字用 `LLMvision`／`LLMATTACH` 搭配 `nemotron35`（LLMATTACH 一次最多 8 MB）；短句翻譯、簡單整理 `gemma3_12b`／`tw`。新增 §5 落日模型、§6 院外站台。每處建議 `nemotron35` 都寫明「只經院內 LlmGateway」。
- `PromptPatterns.md`（P8、模型表、樣板 A～F，新增 C2＝GitBook 官方範例 5）、`MacroRecipes.md`（R1～R4、R8、R11）、`FormulaMacroRules.md`、`Gates.md`、`RuntimeVerification.md` 的模型全部改為 `nemotron35`／`tnemotron35`。
- `form-planner` 不選 qwen（使用者指定時回 `NeedsRevision`）；`form-builder` 遇到 qwen 不寫入、不自行換模型；`form-reviewer` 新增檢查 6d：新增或改到的巨集用 qwen →「必須修正」，改版時原表單既有的列 warning 並給替代寫法；`Ready` 條件加上「沒有落日模型」。`create-form`、`edit-form`、`tune-prompt`、`build-form-app`、`strucmed-form`、`hooks/prompt-reminder.js` 同步。
- README、`docs/01`、`docs/07`、`docs/08`、`docs/10`、`docs/case-mmse-cdr.md` 的範例與模型清單更新；歷史實測紀錄保留當時的模型名稱並註明已列落日。研究筆記未更動，也不被 references 引用。
- GitBook 預告的 Gemma 4 31B 尚未公告寫法，本版不加（`gemma4_31b` 仍是已移除的舊代號）。

**院外站台（cgmh.ddns.net、struNote）敘述更正**：原本寫「院外站台不提供 LLM 與語音」。現況：LLM 控制項、`LLMQUERY`、`LLMvision` 改走站台允許的院外 LLM 服務（目前 OpenAI），`VOICETOTEXT` 與語音小助手改走院外語音服務（OpenAI、Groq）；使用者自備 API 金鑰（只存在瀏覽器）；巨集指定的院內模型代號會被忽略，改用設定畫面選的模型；第一次使用會出現「院外 LLM／語音轉錄使用注意事項」；IE 舊版 temp.html 在院外不提供。
- 更正：`online_features` 的 `W_SITE_EXTERNAL`、`form_validate` 的 `W_AI_DATAFLOW` 與院外的 `W_LLM_WHITELIST_STALE`、manifest「AI 資料流」說明、`scripts/check-env.mjs`、`connect-strucmed`、README〈院內與院外〉、MCP README、`docs/10`。AI 資料流揭露現在寫明「院外開啟時資料送往院外服務」。
- 不變：院外沒有 LlmGateway 與 FMapi，plugin 的 `llmgateway_*`、`fmapi_*` 在院外不提供，模型白名單用內建靜態表；院內模型的行為要回院內實測。

**未處理、待院方確認**：`VOICETOTEXT` 的語音服務 `'QWEN'`（院內 ASR）不在這次院方列出的代號內，MCP 仍接受；文件改為新案用 `'ASUS'`。若它也要落日，再加進 `LLM_SUNSET` 同一套機制。

**測試**：`mcp/strucmed-mcp` `node --test`（Linux，Node 22）294 項：293 過、0 失敗、1 略過（`catalog: builtin list matches the vendored Calx`，需要平台 repo 副本，環境性）。新增落日測試 2 項（下架日前後、替代對應、舊別名、欄位預設值、LLMATTACH 閘道 id、新增／改到拒絕、原表單既有只提醒）；`llmgw.test.mjs` 假閘道加入 `Nemotron-3.5-Super-VL`；範例、fixture（`tools/v0-harness/fixtures/generated-v02.json`）改用 `nemotron35`。

---

## 3.12.6（MCP 2.15.6）— 2026-11-19：線上範本取回時不含表單預設（片語）

發佈（2026-11-19）：strucmed-plugin `0a7a77e`、tag `v3.12.6`、GitHub Release「strucmed 3.12.6（MCP 2.15.6）：線上範本取回時不含表單預設（片語）」；本 repo tag `v3.12.6-src`（`c687749`）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）292 項：284 過、6 失敗、2 略過，失敗的 6 項與 3.12.5 相同（Windows 環境問題）。尚未：從市集更新後的對話實測（含院外舊版站台的 W_SITE_PRESETS_UNSUPPORTED）。

平台對應：strucmed #271（`GET api/v2/templates/{id}?presets=false`，回應標頭 `X-Strucmed-Presets: omitted`；2026-11-19 已部署 LVAIW `/strucmed`）。

**取回範本不再把片語存到本機（#136）**：表單預設（片語）是使用者在 HIS 填好後存下的內容，可能含病人資料；3.12.5 以前 `online_template_get(save:true)` 會把片語整包存進 `.strucmed/online/<id>.package.json`（3.12.5 只擋住匯入與匯出，存檔仍有片語）。
- `online_template_get`：一律帶 `presets=false`。站台回 `X-Strucmed-Presets: omitted` → `site_presets: "omitted"`；沒有標頭（院外或其他站台仍是舊版、忽略參數）→ 本機把 `presets` 清成 `[]`、`integrity.sha256` 以 `[]` 重算（原本就不符時不重算，`form_import` 照樣判定竄改），回 `site_presets: "unsupported"` 與 `W_SITE_PRESETS_UNSUPPORTED`。存檔、`include_package`、不存檔三種回應都不含片語。
- `online_template_update`：更新前讀線上版本的 GET 也帶 `presets=false`；`ETag`／`If-Match` 不變。
- 文件：MCP README、`SecurityInvariants.md`、`RevisionWorkflow.md`、`edit-form`。
- 測試：`test/online.test.mjs`（假伺服器模擬新舊站台）。

另含 #135：`release-plugin.mjs` 的 dirty 檢查只看有追蹤的檔案（開發工具，不進發佈版）。

---

## 3.12.5（MCP 2.15.5）— 2026-11-19：改版時表單預設（片語）不再默默匯出

發佈（2026-11-19）：strucmed-plugin `4e9bb69`、tag `v3.12.5`、GitHub Release「strucmed 3.12.5（MCP 2.15.5）：改版時表單預設（片語）不再默默匯出」；本 repo tag `v3.12.5-src`（`13e7f8f`）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）289 項：281 過、6 失敗、2 略過，失敗的 6 項與 3.12.4 相同（Windows 環境問題）。尚未：從市集更新後的對話實測。

**片語的個資防護（#132）**：同仁以另一院區的線上範本改版，來源套件的表單預設（片語，F6）含真實病人識別資料；`form_validate` 不掃描 `source.presets`，`form_export` 卻原樣寫進套件，是人工抽查才發現。上架本文本來就不含片語，外洩路徑只有匯出。
- `form_import`：預設**不帶入**來源片語（回 `presets_dropped`，notes 說明）；`keep_presets: true` 才保留。**行為改變**：以前匯入套件會自動帶入。
- `form_validate`：掃描片語的名稱與內容。身分證字號、「姓名／病歷號／身分證：」→ `E_PHI_SUSPECT`（error，擋下匯出）；只有 7–10 位數字 → `W_PHI_SUSPECT`；沒命中 → `W_PRESETS_EXPORTED`。訊息只寫第幾筆與命中類型，不帶片語內容。
- `form_update_meta`：新增 `drop_presets: true`，不必手改 draft JSON。
- `edit-form`、`RevisionWorkflow.md`、`SecurityInvariants.md`、form-reviewer 同步。
- 測試：`test/v1.test.mjs`。

---

## 3.12.4（MCP 2.15.4）— 2026-11-18：巨集步驟與參數切分看引號（提示詞可寫半形逗號與括號）

發佈（2026-11-18）：strucmed-plugin `2eeaf22`、tag `v3.12.4`、GitHub Release「strucmed 3.12.4（MCP 2.15.4）：提示詞可寫半形逗號與括號」；本 repo tag `v3.12.4-src`（`16ba1d6`）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）288 項：280 過、6 失敗、2 略過，失敗的 6 項與 3.12.3 相同（Windows 環境問題）。尚未：從市集更新後的對話實測、HIS 端部署 strucmed #264 後的按鈕實測。

平台對應：strucmed #264（`extractPiplineSteps` 看引號，`TempHtml.js` `?v=20261124b`、IE11 `temp.html` 20261118、編輯器 `AttachSplitTop`）。

**巨集切分與平台一致（#129）**：3.12.3 照舊規則（只算括號、不理引號）切分，`LLMvision(21, "a, b", "gemma3_12b")` 回 `E_FORMULA_SYNTAX`（第 2 個參數字串沒有結束的引號），新版 runtime 上是誤報，擋下合法的腳本。
- 引號（`"` 或 `'`，以同一種引號結束）內的逗號與括號不算分隔與深度，沒有反斜線跳脫；步驟與 `LLMQUERY`／`LLMvision`／`VOICETOTEXT`／`LLMATTACH`／`ATTACHTRANSCRIBE` 的參數同一套。
- `E_MACRO_SPLIT` 只留在 runtime 與 Calx 切法真的不同的地方：字串內的 `\"`、整段以引號包住的舊式步驟裡又用同一種引號的字串。
- 新警告 `W_MACRO_SPLIT_NEEDS_DEPLOY`：HIS 端還是舊版 runtime 時會切錯，每個巨集提醒一次；部署 #264 後在 `.strucmed/policy.json` 設 `"runtime_quote_aware_split": true` 關閉。`LLMATTACH` 的容器清單 runtime 會接回去，不列入。
- Calx 不支援 `""` 跳脫：語法錯誤訊息加上說明（改用另一種引號，或 `CHAR(34)`／`CHAR(39)`）。
- `FormulaMacroRules.md`、`MacroRecipes.md`、`PromptPatterns.md`、form-reviewer：拿掉「字串內不要放半形逗號與括號」，改寫新規則。
- 測試：`test/v02.test.mjs`。

## 3.12.3（MCP 2.15.3）— 2026-11-17：模型 Nemotron 3.5 Super VL（`nemotron35` 系列）、嵌入頁 APP 啟動橋接頁

發佈（2026-11-17）：strucmed-plugin `05bf2e7`、tag `v3.12.3`、GitHub Release「strucmed 3.12.3（MCP 2.15.3）：Nemotron 3.5 Super VL、嵌入頁 APP 啟動橋接頁」；本 repo tag `v3.12.3-src`（`3dbaeeb`）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）291 項：283 過、6 失敗、2 略過，失敗的 6 項與 3.12.2 相同（Windows 環境問題）。同日在本機從市集更新 3.12.2 → 3.12.3，快取的 MCP 是 2.15.3，`tnemotron35` 回 `W_LLM_MODEL_GATEWAY_ONLY`。尚未：更新後新對話的實測、站台上 nemotron35 按鈕的實際呼叫。

平台對應：strucmed #261（Nemotron 3.5，`TempHtml.js`／`attachbox.js` `?v=20261124`）、#260（APP 啟動橋接頁 `app-launch.html`）。

**Nemotron 3.5 Super VL（#126）**：3.12.2 把這些代號當成未知模型，`form_update_control` 拒絕寫入巨集，G2 過不了。
- 認得的代號：`LLMQUERY` 的 `nemotron35`（不思考）、`tnemotron35`／`-low`／`-medium`／`-high`（思考）；`LLMvision` 的 `nemotron35`；`LLMATTACH` 的 `nemotron35`、`tnemotron35`。都對應到閘道模型 `Nemotron-3.5-Super-VL`，有 `llmgateway_models` 快取時一併檢查存在與狀態。
- 新警告 `W_LLM_MODEL_GATEWAY_ONLY`：這個模型只經院內 LlmGateway。站台沒有啟用 Gateway 時 `LLMQUERY` 顯示提示、不送出（不會改用別的模型），`LLMvision`／`LLMATTACH` 改用 `gemma3:12b`；`LLMATTACH` 另提醒一次請求上限 8 MiB。舊站 `/go/` 沒有這些代號。
- `ModelWhitelist.md`、`PromptPatterns.md`、`FormulaMacroRules.md`、`MacroRecipes.md` R11、build-form-app B1 清單（只經 Gateway 的模型要求站台啟用 Gateway）。
- 測試：`test/v02.test.mjs`、`test/attachbox.test.mjs`。

**嵌入頁 APP 啟動橋接頁（#125）**：需要 API 金鑰的 APP 由站台代持金鑰，表單的 embed 指向 `app-launch.html?app=<代號>`。
- `W_EMBED_DATAFLOW` 不再只列站台：`online_features` 另讀 `api/v2/runtime/apps` 寫成 `.strucmed/embed-apps.json`，揭露 APP 名稱、實際主機、站台送給 APP 的欄位與可寫回的 key；沒有目錄時寫「以站台登錄表為準」。
- 新警告 `W_EMBED_BRIDGE_APP`、`W_EMBED_BRIDGE_OUTPUT`、`W_EMBED_BRIDGE_PANEL`；manifest「嵌入頁面資料流」標明實際的 APP。

## 3.12.2（MCP 2.15.2）— 2026-11-16：嵌入頁 APP 試做回饋（契約摘要、高度規則、`W_EMBED_LOCALHOST`）

發佈（2026-11-16）：strucmed-plugin `2c0a1e9`、tag `v3.12.2`、GitHub Release「strucmed 3.12.2（MCP 2.15.2）：嵌入頁契約摘要、高度規則、本機網址警告」；本 repo tag `v3.12.2-src`（`f524484`）。發佈時：`release-plugin.mjs` ok、235 檔、掃描無發現；`claude plugin validate . --strict` 通過；發佈樹 `node --test`（Windows）279 項：271 過、6 失敗、2 略過，失敗的 6 項（匯出路徑的分隔符、symlink 權限、本機預覽頁 harness 與 runtime 尋找）在升版前的 `main` 同樣失敗，是 Windows 環境的問題，與這一版內容無關，待另外處理；`npm ci` 因沒有 lockfile 相依而報錯（零相依，不影響測試）。尚未：從市集更新後的對話實測、HIS 用戶端內的嵌入頁實測。

來源：2026-11-16 以 3.12.0 試做「語音護理交班」嵌入頁 APP（create-form → publish-form → 站台編輯器表單預覽實測）遇到的問題。功能沒有破壞性變動：多一份 reference、一個警告碼，其餘是規則與流程文字。

- **新增 `references/EmbedPageContract.md`**（嵌入頁契約摘要）：訊息形狀（`strucmed.context`、`strucmed.ready`、`strucmed.result` 的欄位值放在 `data`）、iframe 限制、高度與版面、本機開發、上架後實測步驟。原本文件只寫訊息名稱、把形狀留給平台的開發說明，對話中寫嵌入頁時只能猜（試做時把 `data` 寫成 `values`，寫回沒有反應）。平台說明仍是準則，這一份是 plugin 內看得到的摘要。
- **高度怎麼選寫進規則**：iframe 不會隨嵌入頁內容長高；整頁型 APP 用 `"fill"`，小工具才給像素。`FormDesignRules.md` 的 `height` 列、`form_add_area` 的 `height` 參數說明、create-form 需求階段的嵌入頁面題都加上（試做時代選了固定像素，嵌入頁出現雙層捲軸）。
- **`form_validate` 新增 `W_EMBED_LOCALHOST`**：embed 的網址是 `localhost`／`127.0.0.1`／`::1` 時警告「只有執行該服務的電腦開得到」。publish-form 的 G2 列在警告並粗體，資料夾是科部或次專時先問；build-form-app B1 清單直接標 ✗。
- **上架後實測嵌入頁**：harness 不載入外部 iframe，create-form 交付與 publish-form 收尾加一行請使用者在站台編輯器的表單預覽實測（載入、病人情境、寫回、高度），沒實測寫「嵌入頁未驗證」。
- edit-form、build-form-app 的嵌入頁段落加上新 reference 的指引。
- 測試：`test/embed.test.mjs` 加一項（`W_EMBED_LOCALHOST`）。

## 3.12.1（MCP 2.15.1）— 2026-11-16：附件容器預設開啟

發佈（2026-11-16）：strucmed-plugin `e15c7c7`、tag `v3.12.1`、GitHub Release「strucmed 3.12.1（MCP 2.15.1）：附件容器預設開啟」；本 repo tag `v3.12.1-src`（`31838f4`）。發佈時：`release-plugin.mjs` ok、234 檔；發佈樹 `node --test` 283 項（282 過、1 略過）；`claude plugin validate . --strict` 通過。

- **flag `attachBox` 改為預設開**：院內、院外站台都已啟用附件容器，院內已實測可用（2026-11-16，使用者回報）。更新後不必再改 `feature-flags.json`，`form_add_control` 的 datatype 直接有 `attachbox`。要停用時把 `attachBox` 改成 `false`。
- 功能本身沒有變動；錯誤訊息與說明文件裡的「預設關」「院內尚未部署」改為現況。

## 3.12.0（MCP 2.15.0）— 2026-11-15：附件容器（attachbox 控制項、巨集 LLMATTACH），flag `attachBox` 預設關

發佈（2026-11-15）：strucmed-plugin `f416325`、tag `v3.12.0`、GitHub Release「strucmed 3.12.0（MCP 2.15.0）」；本 repo tag `v3.12.0-src`（`8dc3b78`）。發佈時：`release-plugin.mjs` ok、234 檔、掃描無發現；發佈樹測試 278 個（277 通過、1 略過）；`claude plugin validate . --strict` 通過。同日在本機從市集更新驗證：3.11.2 → 3.12.0，快取內容與發佈樹相同，MCP 啟動回 2.15.0；flag 關時 `form_add_control` 的 datatype 沒有 `attachbox`，開啟後有。

平台已有附件容器（kunjulin/strucmed #242～#254：影像、PDF、Excel／CSV、文字、音檔轉逐字稿；院外站台已部署並實測，院內尚未部署）。這一版讓 plugin 能產生、檢查、預覽用到它的表單。

**MCP 2.15.0**
- **flag `attachBox`（預設關）**：開啟後 `form_add_control` 的 datatype 多一個 `attachbox`（工具清單依 flag 列出，skill 以此判斷可不可用）。關閉時新增回 `E_FEATURE_DISABLED`；改版表單裡既有的容器與巨集原樣保留，問題以 warning（原表單既有）列出。
- **控制項**：`datavalue` 是容器上的提示文字；`attach_kinds`（image／pdf／sheet／text／audio，預設全部）、`attach_max`（1–30，預設 8）、`attach_pages`（1–100，預設 20），`form_update_control` 可改。產生的欄位與站台編輯器存下的相同（`tocalc` false、`attachkinds`、`attachmax`、`attachpages`）。不能綁字典、必填、To SAS、參與計算，也不能放動態表格（`E_ATTACH_IN_TABLE`、`E_ATTACH_TOCALC`、`E_ATTACH_REQUIRED`、`E_ATTACH_DICT`、`E_ATTACH_KINDS`、`E_ATTACH_LIMIT`）。
- **巨集步驟 `LLMATTACH(回覆id, 提示詞, "模型", "容器id")`、`ATTACHTRANSCRIBE(容器id)`**：檢查括號與多餘文字、回覆目標型別、容器 id（必須直接寫 itemid 數字並指到附件容器，`E_ATTACH_SOURCE`；省略＝表單上所有容器；容器晚於按鈕建立時延後到 `form_validate`）。
- **`LLMATTACH` 的模型**：內建代號與 LLMvision 相同；不在代號表的名稱不是錯誤（`W_LLM_MODEL_PASSTHROUGH`）——平台經 LlmGateway 時原樣當模型 id 送出，所以新模型可以直接寫 `llmgateway_models` 的 id。有白名單快取時檢查存在（大小寫要完全相同）、狀態與視覺能力：容器會送影像而模型沒有視覺能力是 `E_LLM_MODEL_NO_VISION`，只收文字類附件時只提醒。
- **函數**：`ATTACHCOUNT(容器id)` 計算式與巨集都可用；`ATTACHTEXT(容器id, 篩選字, 字數上限)` 只能用在巨集或 LLM 按鈕的 prompt。
- **AI 資料流**：`LLMATTACH`、`ATTACHTRANSCRIBE` 各列一步，寫明送出哪些容器、可放入的類型、模型或語音服務；prompt 裡的 `ATTACHTEXT` 列為來源。`form_fields` 的容器欄位標示「內容不存檔」與哪個按鈕會送出它；manifest 的 AI 資料流表同步。
- **預覽頁**（`tools/v0-harness/preview-shim.js`）：容器可以實際放入檔案（解碼與文字抽取在瀏覽器內完成）；`LLMATTACH` 與 `ATTACHTRANSCRIBE` 不呼叫任何服務，只在目標欄位顯示將送出的容器、影像張數、文件字數。審閱模式不對容器顯示必填與回填。
- 新增 `test/attachbox.test.mjs`（9 項）、`test/make-harness-fixture-attachbox.mjs`（產生 `tools/v0-harness/fixtures/generated-attachbox.json`）。
- 預覽頁實測（2026-11-15，平台 main `f1a42ce` 的本機副本）：容器放入 PNG、CSV、PDF 都成功（預覽伺服器的 CSP 不允許 worker，PDF.js 退回主執行緒解析，文字照常抽出）；按「產生草稿」在結果欄顯示「容器 #2：影像 1 張、文件文字 2 份共 70 字」，按「轉逐字稿」只記錄不呼叫；存檔值裡沒有容器。

**規則文件與 skill**
- `FormDesignRules.md`〈附件容器〉、`MacroRecipes.md` R11、`PromptPatterns.md` D2、`FormulaMacroRules.md`、`ModelWhitelist.md`、`SecurityInvariants.md` 第 12 條（附件不落地、一律揭露）、`Gates.md`（草案的 AI 資料流要寫容器）。
- `form-planner` 7d、`form-builder`、`form-reviewer` 6c；`create-form` 需求表多一列「附件交給 LLM」，小表單捷徑排除附件容器；`edit-form`、`strucmed-form` 補說明。

**編輯器往返實測（2026-11-15）**
- **院外站台**：以這一版 MCP 建測試表單「P4 附件容器往返測試」新建到個人資料夾（不上架），取回後容器的 `attachkinds`／`attachmax`／`attachpages`／`tocalc`、`LLMATTACH`、`ATTACHTRANSCRIBE`、`ATTACHCOUNT` 都與送出的相同。
- **真實編輯器程式（harness，平台 main 的本機副本）**：`generated-attachbox`（文字區塊、固定表格、頁籤內共四個容器）載入→存檔 F→G1 只有環境欄位不同、G1→G2 沒有差異、沒有錯誤。
- **「重新編號」**：容器本身的 itemid 會改，但巨集裡的容器 id（`LLMATTACH(…,"12,13")`、`ATTACHTRANSCRIBE(12)`）與計算式裡的 `ATTACHCOUNT(12)` 不會跟著改（編輯器只更新計算式的 `A<n>`）。`W_RENUMBER_MACRO` 的說明補上附件容器 id，只有計算式用到 `ATTACHCOUNT`／`ATTACHTEXT` 時也會提醒。平台已在同日修正（編輯器的「重新編號」與「加載表單」會跟著更新容器 id 與 `LLMATTACH` 的回覆目標；院外站台已部署，院內尚未）；其他巨集步驟的目標 id 與巨集裡的 `A<n>` 仍不會跟著改，所以提醒保留。

**尚未驗證**
- 在站台編輯器的畫面上實際操作（開啟、存檔、重開）；上面兩項分別驗了伺服器存下的內容與編輯器的載入／存檔程式，沒有經過畫面操作。
- flag 維持預設關：院內站台還沒有部署附件容器。

## 3.11.2（MCP 2.14.0）— 2026-11-14：提示詞稽核與少問幾輪——觸發不重疊、寫入說法一致、確認頁合併成一頁

**MCP 2.14.0：同一個 draft 的線上寫入合併在一頁確認**
- `approve.mjs`：`offer` 多帶 `group`（draft_id）。第一次開確認頁時，同 group、還沒開過頁的計畫（字典新建、補述、範本）列在同一頁，按一次「確認寫入」涵蓋頁上全部，其餘幾項的第二次呼叫直接寫入；按取消則頁上全部不寫。開頁後才取得的計畫不加進已開的頁，另開一頁。每份計畫仍綁自己的 payload 雜湊與 `confirm_token`，確認只能用一次。`pending` 回傳多一個 `bundled`（頁上項數）。
- 已確認、還沒寫入的計畫以同一份內容（同雜湊）重新取得計畫時沿用確認並延長效期；確認後效期從按下確認起算。token 過期重取計畫不必再按一次。
- 效果：沒有待新建字典時確認頁從最多 2 頁（補述、範本）變 1 頁；有待新建字典時從最多 3 頁變 2 頁（範本的 plan 要等字典有 id 才拿得到）。
- `online_dictionary_memo_batch` 的 handler 讀 `draft_id`（schema 本來就有）當 group。新增 `test/approve-bundle.test.mjs`。`SecurityInvariants.md` 第 2 條、MCP README 同步。

**少問幾輪（skill）**
- `create-form` 需求階段寫明 `AskUserQuestion` 一次最多 4 題、每題 4 個選項：超過時取優先的 4 題，其餘採建議值標「（預設，使用者未作答）」，不拆第二輪。
- 他科候選字典不再在建 draft 前停下來問：先列待新建建好，第一輪審閱時與其他問題一起問，採用就 `form_update_control` 改綁。
- reviewer 的建議項（版面類、`W_PROMPT_*`）併進審閱迴圈那一輪的提問，不在定稿前另問一輪；沒問過的才保留原本的定稿前一問。
- `publish-form`：寫入前先說會跳幾頁確認；第一次呼叫超過 8 分鐘就先重取 plan（同內容不必重核准、不再開頁）；回 `pending` 時先直接再呼叫一次（再等約 2 分鐘），仍未確認才請使用者回對話說一聲。

**提示詞稽核**

- **入口 `strucmed-form` 不再搶具體動作的觸發**：描述原本含「幫我做一張 XX 表單」「上架／發佈」「做成 app」「以既有表單為範本改版」，與 `create-form`、`publish-form`、`build-form-app`、`edit-form` 重複，模型可能任選一個，且經入口時多載入一次。改為只在意圖不明或問規則時觸發，並寫明意圖明確時直接用流程 skill。
- **「唯一寫入線上的流程」改成與實際一致**：`dictionary-assist` 的既有字典補述本來就能以 `memo-plan.md`（或單本 plan＋瀏覽器確認頁）在 G2 之外寫入（`hooks/gate-check.js` 的 `DRAFT_OPTIONAL`）。`publish-form`、`strucmed-form`、`AGENTS.md` 第 3 條、README 改寫為「範本與新字典只由 publish-form 寫入」並註明補述例外。
- **`dictionary-assist` 模式 1 單本補述**：寫明仍要先給使用者看 plan、核准後才帶 `confirm_token`（不帶 `draft_id` 時 hooks 不檢查計畫檔）；在 create-form／edit-form 流程中改走 G2 前的 CSV 補述，不單本寫入。描述註明建 draft 前的字典綁定由 `form-planner` 負責，不另外載入本 skill。
- **`create-form`、`edit-form`、`publish-form` 的 `allowed-tools` 補上直接呼叫的 MCP tool**（本機 draft 操作與唯讀查詢；線上寫入 tool 與 `form_delete` 不列入，仍照常確認），審閱迴圈不再每次跳權限確認。
- **`create-form` 小表單捷徑**：存檔欄位 ≤ 12、區塊 ≤ 3，且沒有計算式、巨集、LLM 按鈕、表格、頁籤、表單 JS、嵌入頁面、不找他科字典時，本 skill 自己寫草案、依 `form-builder` 的規則建置、以 `form_validate`＋`form_preview(tree)` 驗證，不啟動 `form-planner`／`form-builder`／第一輪 `form-reviewer`。G2 前最後一輪仍是 `form-reviewer`；審閱中加了不符條件的東西時，那次新增回到子代理流程。
- **審閱迴圈的三類處理表與〈重建流程〉移到 `references/ReviewLoop.md`**：`create-form` §4 只留步驟與指標（主 skill 少約 4KB，審閱迴圈第一次進入時才讀）；`edit-form` 的兩處引用改指向新檔。
- **agent 描述**：`form-builder` 的描述只寫用途，「每輪一個呼叫」「不跑 verify-plan」留在內文；`form-reviewer` 補「不直接給使用者用」；`AGENTS.md` 第 2 條的 headless 子代理補上 `dictionary-annotator`。

## 3.11.1（MCP 2.13.1）— 2026-11-08：manifest 不再提醒避開「加載表單」；README 補嵌入頁面使用須知

- 站台編輯器平台 PR 188（2026-11-08 起部署的院內站台已含）已修正加載表單的欄位編號位移，實測含嵌入頁面的表單附加後 `inputs`／`outputs` 與計算式都正確。移除 `export.mjs` 的 `EMBED_APPEND_WARNING`：manifest「嵌入頁面資料流」不再附這句提醒；README、`FormDesignRules.md` 註明更早的站台才需避開。`test/embed.test.mjs` 改為斷言 manifest 不含「加載表單」。

## 3.11.0（MCP 2.13.0）— 2026-11-08：嵌入頁面（embed 區塊、OPENPANEL），flag `embedArea` 預設開

平台 PLAN-STRUCFORM-1.10.9 §1.5（站台端 §1.1～§1.3 在 `kunjulin/strucmed` 的 embed 區塊 PR：runtime、編輯器、共用規則 `web/js/embed-block.js`，commit 26984f3）。契約是平台的 B1 嵌入頁 APP 開發說明 §4。

**flag `embedArea`（2026-11-08 起預設 `true`）**
- 關閉時 `form_add_area` 不接受 `type: "embed"`（`E_FEATURE_DISABLED`）、巨集 `OPENPANEL` 與其他開網址函數一樣 `E_FORBIDDEN_FUNCTION`；flag 事後關閉時，本工具新增的 embed 讓 `form_validate` 回 `E_FEATURE_DISABLED`（`form_remove_area` 仍可刪）。
- 原本預設關，理由是站台編輯器的 `SetData` 遇到不認識的 itemtype 會弄壞範本，存檔後 embed 消失。2026-11-08 在院外站台編輯器實測後改為預設開（`feature-flags.json` 與 `src/flags.mjs` 的預設都是 `true`）：plugin 產生的 embed 區塊與編輯器存出的區塊鍵、順序、型別、值相同；兩張測試表單（`inputs`／`outputs` 空；非空且欄位留空號）匯入→存檔→重開，讀回與匯出檔逐鍵相同；「重新編號」後送出與寫回欄位仍指向同名欄位。不需要時把 `embedArea` 改成 `false`。
- 已知問題（平台編輯器，與 embed 無關的既有問題）：「加載表單」附加含 embed 且 `inputs`／`outputs` 非空的表單時，編輯器位移 embed 的對應卻不位移文字區塊的欄位編號，對應會指到錯的欄位；存檔前檢查只攔得住指到不存在的欄位。平台編輯器 2026-11-08 已修正（文字區塊欄位編號、計算式與參照跟著位移），院外站台已部署並重測通過；院內站台更新前仍有此問題。`FormDesignRules.md`〈嵌入頁面〉、README 與 manifest「嵌入頁面資料流」（有送出或寫回欄位時）都寫明不要這樣用，要合併表單用 edit-form。
- 匯入／改版既有含 embed 的表單時，不論 flag 一律原樣保留（含未知欄位）並檢查；原表單的錯誤是 warning（原表單既有），本次修改了它的 `inputs`／`outputs` 指到的欄位時是 error。

**MCP**
- `src/embed.mjs`（新）：平台 `embed-block.js` 逐行移植成 ESM，規則、錯誤碼、訊息、檢查順序相同：`E_EMBED_URL`、`E_EMBED_SCHEME`、`E_EMBED_HOST`、`E_EMBED_PII`、`E_EMBED_HEIGHT`、`E_EMBED_FILL`、`E_EMBED_INPUT`、`E_EMBED_OUTPUT_MISSING`、`E_EMBED_OUTPUT_EMBED`、`E_EMBED_OUTPUT_GROUP`、`E_EMBED_OUTPUT_DUP`、`E_EMBED_MAP`。網址只接受 https＋院內主機（`*.cgmh.org.tw`、`*.cgmf.org.tw`、`*.cgmh.me`、10/8、172.16/12、192.168/16、localhost；IP 以解析後的數字判斷網段）。
- `form_add_area` 新增 `type: "embed"` 與 `url`、`params`、`height`、`inputs`、`outputs`（key 順序同編輯器 `EmbedGetAreaData`；`inputs`／`outputs` 可寫 `12`、`"12"`、`"A12"`，存成數字）。`E_EMBED_OUTPUT_MISSING`／`E_EMBED_INPUT` 延後（回 `pending`），其他當下拒絕、draft 不變。`form_update_area` 可整項改這五項與 `title`；`form_remove_area` 直接刪 embed；被 `inputs`／`outputs` 參照的欄位 `form_remove_control` 拒絕（`embedInput`／`embedOutput`）。
- `form_validate`：整張表單的 embed 檢查（與平台 `validateForm` 同一套）、每個 embed 與 OPENPANEL 列 `W_EMBED_DATAFLOW`（目標主機、網址參數、送出與寫回欄位；embed 另註明 `strucmed.context` 會送病歷號、科別、使用者、門診序號），回傳 `embeds` 清單與 `stats.embeds`／`stats.openpanels`。
- `calx-catalog.mjs` 登記 `OPENPANEL`（新類別 `panel`）：flag 開時只能用在巨集，網址必須是字串字面值且通過與 embed `url` 相同的檢查（`E_EMBED_*`）；計算式 `E_FORMULA_MACRO_ONLY`。`formula_check` 走同一組規則。`OPENURL` 維持禁用。
- `form_preview`（tree／markdown）顯示 embed 摘要：主機、路徑、高度、網址參數（占位符標中文）、送出與寫回欄位；manifest 新增「嵌入頁面資料流」表，有送出或寫回欄位時加一句不要用編輯器「加載表單」附加（`EMBED_APPEND_WARNING`）。
- flag 被關閉時的錯誤訊息（`form_add_area`、`OPENPANEL`、`form_validate`）拿掉「實測前」的理由，改為說明 3.11.0 起預設開、目前被關掉。
- `schemas/strucmed-template-v2.schema.json`：`$defs/embedArea`。

**文件與 agent**
- `FormDesignRules.md`〈嵌入頁面〉、`MacroRecipes.md` R10（OPENPANEL）、`FormulaMacroRules.md`、`SecurityInvariants.md` 第 7 條補揭露、新增第 11 條（embed 只宣告不寫 JS、網址規則、不帶個資；javascript 區塊照舊只放標記，原表單的自訂 JS 照標 `W_CUSTOM_JS`）、`Gates.md` 計畫格式加「### 嵌入頁面」、`form-reviewer` 的 review.md 新增「## 嵌入頁面資料流（實際）」（目標主機、帶出的參數、寫回欄位）。README（本 repo 與公開版）、MCP README。

**skill 與 agent（2026-11-08 補，院內平台與院外站台已部署站台端 embed）**
- `form_add_area` 的說明與 `type` 清單在列出工具時依 flag 決定：flag 關時清單沒有 `embed`、說明寫明需開 flag。skill 以「`form_add_area` 的 type 有 `embed`」判斷能不能用（同 `form_set_script` 之於 `formScript`）。
- `form-planner` 7c（何時用 embed、何時用 OPENPANEL；網址只寫使用者給的、不猜；範圍外主機或要帶個資 → Blocked）、`form-builder`（embed 建置順序：寫回欄位建好後 `form_update_area` 補 `outputs`）、`Gates.md`「### 嵌入頁面」改成 builder 可照抄的表。
- `create-form` 需求訪談加「嵌入院內頁面」、`edit-form` 的工具說明、`strucmed-form` 分流、`publish-form` 與交付格式必列 `W_EMBED_DATAFLOW`。
- `build-form-app` B1 執行清單加「嵌入頁主機在 StrucForm 導向白名單」與「嵌入頁面資料流」兩列：1.10.9 DLL 起預設放行院內範圍、iframe 與 OPENPANEL 子面板走同一份白名單；被擋下時平台管理者可在管理頁依主機彙總 `NAV-DENIED`。
- OPENPANEL 的說明對齊 1.10.9：開在右側子面板（與表單並存），子面板內的頁面收不到 `strucmed.context`；更早的 DLL 開浮動面板。

測試：`test/embed.test.mjs`（19 項）：平台 `tests/web-js/embed-block.test.mjs` 的案例逐條搬來，並在 `STRUCMED_RUNTIME_WEB` 有平台 `js/embed-block.js` 時直接載入比對訊息與結果；平台與 1.10.9 DLL 共用的主機案例 `tests/fixtures/internal-hosts.json`（commit 44dac17）逐條抄來，平台倉儲在旁邊時直接讀那份 JSON 比對；flag 開關（含工具清單的 `type`）、tools、validate 嚴重度、匯入保留、OPENPANEL。院內 IP 在執行時組字串（發佈掃描）。

文件（2026-11-08 補）：MCP README 的 `online_login`、`online_folder_list` 兩列補上 3.10.1（2.12.0）的 `login_flow`／`dept_source`／`logged_in_at` 與預設每頁 10 筆、精簡欄位、`more`（3.10.1 發佈時漏改）；`plugin.json` userConfig、README（本 repo 與公開版）的 `runtime_web` 說明改為實際搜尋順序 `<workspace>/strucmed/web`、`<workspace>/repo/strucmed/web`、`<workspace>/../strucmed/web`（3.10.2 待辦 F-06）。

實測（2026-11-08，院外站台編輯器）：匯入、存檔重開、「重新編號」通過；「加載表單」第一次不通過（平台編輯器問題，見上），平台修正部署後重測通過：附加的欄位改為 3、5、6，embed 的送出與寫回對應指向同名欄位，存檔成功。尚未實測：HIS 端 iframe 載入與 `strucmed.context`／`result`（要 1.10.9 DLL 或院內白名單放行）；院內站台的編輯器。

**3.10.2 待辦（3.10.1 驗收的小修）**

3.10.1 市集版完整實跑（2026-11-06，9／10）發現的七項低／資訊級問題，使用者決定併進 3.11.0 一起發，版本號不動（本 repo 開發文件 18 §1 的 F-01、F-02、F-03、F-05、F-07、F-08、F-09；F-06 已在上面「文件」補，F-04 是環境問題與可選項，沒做）。
- F-01（`form-reviewer`）：結構對照的選項改為**逐字比對**：草案「選項／範圍」的每個選項與 `form_preview(tree)` 的 options 順序與字都一字不差，不只比個數；轉寫失誤、錯字、全半形都列入「必須修正」，修法寫 `form_update_control` 的 `changes.options`。
- F-02（`form-builder`、`Gates.md` §2）：回填「### 建置對照表」時一併把草案裡寫成 Calx 欄位參照 `A<itemid>` 的預測值（公式、依賴順序、嵌入頁面、表單 JS）改成實際 itemid；`Gates.md` §2 註明「計算式依賴以建置對照表為準」。
- F-03（`create-form` §5）：最後一輪前，把審閱迴圈最近一次 review 的建議項列成選項（多選）問使用者一次「要不要採納」；採納的轉成必須修正交 builder，沒選的留在 G2「### 警告」；建議仍不自動改。
- F-05（MCP `dictionary_plan_import`、`create-form` §5）：既有字典（`action=bind`、沒改補述）缺補述時，`W_MEMO_INCOMPLETE`／`W_MEMO_NO_MEANING` 只在第一次匯回提醒；同一本字典再匯回時從 `checks` 拿掉這兩個警告，併成 `warnings` 的一條 `W_MEMO_EXISTING_REPEAT`（「既有字典 N 本沒補述，上次已提醒」）。「已提醒」記在 `.strucmed/plans/<draft_id>/memo-nag.json`（不進 draft、不影響 draft 雜湊）；待新建字典（`action=new`）與改了補述的 `action=memo` 照常警告。`create-form` §5 寫明既有字典補述缺漏不擋定稿。
- F-07（MCP `online_template_get`）：summary 的 `js_chars` 只算程式碼：javascript 區塊只有產生器標記註解（`// generated-by: strucmed-skill …`）時回 `js_chars: 0`、另給 `js_marker: true`；有程式碼時 `js_chars` 仍是整個區塊長度，`js_marker` 標有沒有標記行。`W_SCRIPT_MODIFIED` 的雜湊比對另走 `verifyScriptBlock`，不受影響。
- F-08（MCP `online_login`、`connect-strucmed`）：`online_login` 描述補「上一次 browser 登入的回傳弄丟（例如呼叫被中斷）時，下一次也會回 `reused`」；`connect-strucmed` 登入步驟補「回 `login_flow: reused` 時以 `online_me` 確認身分與科部」。
- F-09（`create-form` §3）：問題沒有答案（被別的訊息取代、略過）時採建議值，並在草案與定稿檔標「（預設，使用者未作答）」。

測試：`test/review.test.mjs` 加「既有字典 bind 的補述缺漏只提醒一次」（第一次照常、第二次併成一條、`action=new` 與 `action=memo` 不受影響）、`test/online.test.mjs` 加「summary：只有標記註解的 javascript 區塊」（標記行、標記＋程式碼、無標記、空區塊；標記行沒有 `W_SCRIPT_MODIFIED`）。

發佈（2026-11-08）：strucmed-plugin `6819005`、tag `v3.11.0`、GitHub Release「strucmed 3.11.0（MCP 2.13.0）」；本 repo tag `v3.11.0-src`（`583c764`）。發佈時：`release-plugin.mjs` ok、229 檔、掃描無發現；發佈樹測試 265 個（264 通過、1 略過）；`claude plugin validate --strict` 以 Claude Code 2.1.317 執行，通過。發佈在全新 clone 上做。發佈後本機已從市集更新 3.10.1→3.11.0：MCP 啟動回 2.13.0、42 個 tool，`form_add_area` 的 `type` 有 `embed`（flag 預設開）。尚未：HIS 端 iframe 與 `strucmed.context`／`result`、院內站台編輯器。

---

## 3.10.1（MCP 2.12.0）— 2026-11-06：3.9.3 驗收的小修（作業別不再偷帶、登入回傳講清楚來源、資料夾清單精簡）

3.9.3 以市集版完整實跑一張頁籤表單（2026-11-04，8.5／10，重建 0 次）後的收尾，發現編號對應驗收紀錄 `integration-3.9.3.md` 的 F-01～F-11。`online_login` 回傳多了欄位、`online_folder_list` 的預設筆數與回傳形狀改了，所以 MCP 升 2.12.0。

**作業別（F-02）**
- 測試表單草案「### 上架設定」寫「—」，builder 卻從 `Inputs` 行的 `groups=住` 帶進 `form_create`，驗收者在審閱時手動清掉才沒上架成帶作業別的範本。改法從源頭到檢查：`create-form` 不上架時交給 planner 的作業別寫「不設」；planner 的 `Inputs` 行 `groups=` 要與上架設定一致（`Gates.md` §2 的範例也改成留空並加說明）；builder 的捷徑與作業別**只看「### 上架設定」**，寫「—」就不帶參數；reviewer 新增第 10 項「上架設定與 draft meta 一致」，不一致列入「必須修正」。`form_validate` 的 `W_NO_SHORTCUT` 加一句「測試表單或不上架時請 `form_update_meta(groups: [])`」。

**定稿前的最後一輪（F-05、F-07）**
- `create-form` §5 第 1 步寫明字典 CSV 匯回（`dictionary_plan_import`）也算改 draft，最後一輪 reviewer 要排在匯回之後；G2「要求修改」只改補述時以 `dictionary_plan_import` 回傳的 `checks` 無 error 代替整輪，記進定稿檔。`edit-form` 同步。

**線上工具**
- F-01：`online_login` 回傳 `login_flow`（`browser`＝這次經瀏覽器登入頁；`reused`＝沿用本行程既有登入，沒開登入頁，另附 `note`）、`dept_source`（`login_page`／`session`／`none`）、`logged_in_at`。驗收時沿用舊登入直接成功、看不出登入頁有沒有出現，現在回傳會說。
- F-09：`online_folder_list` 預設每頁 10 筆（原本沿用伺服器的 50 筆，一次約 30 KB），只回 `template_id`、`name`、`shortcut`、`groups`、`modify_date`、`creator`（不回 `description`），`total` 超過時附 `more` 說明還剩幾筆與下一頁；要找特定範本請帶 `q`。`page_size` 仍可指定。

**文件**
- F-03：`FormulaMacroRules.md` 補 `ROUND` 在 .x5 邊界以 runtime 浮點結果為準（BMI 160 cm／80 kg 顯示 31.2 不是 31.3），試算例與範例值避開邊界；planner 的 `formula_check` 試算也照做。
- F-08：`plugin.json` 的四個 `userConfig` 明標 `required: false`；README（本 repo 與公開版）與 `connect-strucmed` 寫明四項都是選填，`plugin configure` 列在 unconfigured 不是待辦，留空時預覽用 `repo/strucmed/web`、線上用內建院外站台。

不處理：F-04（參數名猜錯時的 `E_INVALID_INPUT` 已附 `allowed` 清單）、F-06（字典確認頁行為，下次驗收請使用者逐頁回報）、F-10（機器上的舊版 MCP 行程，環境問題）、F-11（`online_template_get` 的 `rev` 已有 notes 說明）。

測試：`test/online.test.mjs` 加 F-01 的 `login_flow`／`dept_source`／`none` 與 F-09 的預設 10 筆、精簡欄位、`more`、最後一頁；假站台加 76 筆的資料夾情境。

實測（2026-11-06）：市集版完整實跑一張頁籤表單「疼痛評估測試 3101」（`integration-3.10.1.md`，9／10，重建 0 次，builder 24 次呼叫 0 次被拒）。F-01、F-02、F-03、F-05／F-07、F-08、F-09 都通過；`login_flow: reused` 在真站台驗到（第一次 `online_login` 被中斷、使用者已在登入頁完成登入，再呼叫回 `reused`＋`note`）；登入頁科部留空被平台擋，`W_NO_DEPT` 與 `next` 驗不到；字典與範本確認頁逐頁回報沒做到（第二段呼叫在呼叫內等到使用者按確認就回成功，沒有回 `pending`）。驗收發現九項（低／資訊）整理成 3.10.2 待辦（本 repo 開發文件 18）。

發佈（2026-11-06）：strucmed-plugin `ff788c2`、tag `v3.10.1`、GitHub Release「strucmed 3.10.1（MCP 2.12.0）」；本 repo tag `v3.10.1-src`（`acd08a2`）。發佈樹測試 243 個（242 通過、1 略過），`claude plugin validate --strict` 通過。

## 3.10.0（MCP 2.11.0）— 2026-11-06：表單 JS 白名單片段 D1～D4（七種樣板，flag 預設關）

情境 5「JS 增益集」的第一期。使用者決定以白名單片段開放，不接受自由 JS；設計文件在 strucmed-skill 的 docs 13（2026-11-06 修訂：S1 改 stylesheet＋主題、禁止類別分成維持禁止與以樣板在審閱下開放）。新工具與 flag，所以 MCP 升 2.11.0。

發佈（2026-11-06）：strucmed-plugin `3e70dd9`（tag `v3.10.0`，由 strucmed-skill tag `v3.10.0-src`＝`3caddaa` 產生）。發佈時：`release-plugin.mjs` ok、227 檔、掃描無發現；`npm test` 240 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.317 執行，通過。發佈在全新 clone 上做（本機舊 clone 未動）。發佈後本機已從市集更新 3.9.3→3.10.0：快取版 `npm test` 同樣通過，MCP 啟動回 2.11.0，flag 關時 25 個離線 tool、以 `STRUCMED_FLAGS` 開兩個 flag 時 27 個（`form_set_script`／`form_script_preview` 出現）。尚未：真實編輯器 round-trip、HIS 端實際開文件、create-form 完整流程實測。

**flag `formScript`（預設關）**：關閉時 `form_set_script`／`form_script_preview` 不列出、呼叫回 `E_FEATURE_DISABLED`；draft 已有片段而 flag 事後關閉時 `form_validate` 回 `E_FEATURE_DISABLED`、`form_export` 與上架都拒絕。

**`form_set_script(draft_id, snippets)`**：整份取代（空陣列＝清除）。draft 只存 `{ id, template, params }`，JS 在匯出或上架時由固定樣板渲染；參數有錯什麼都不改，回 `errors` 清單。
- `style`：`theme`（clean／compact／zebra-table／highlight-required，CSS 固定在 MCP 內）與 `rules`（`scope` 是受限的 form／area:N／area:N table／control:N，`css` 的屬性與值都走白名單：顏色 #hex／rgb()／色名、長度、`Npx solid 顏色`；拒絕 `url(`、`expression(`、`@import`、`;`、`}`）。渲染成注入一個 `<style>`，動態表格新列也套得到；`control:N` 的 color／font-size／background 自動加 `!important`（runtime 是 inline）。
- `guard`：`sources` 改值後以 Calx `evaluate` 算 `condition`（經 `formula_check` 同一套 lint：巨集專用與禁用函數都擋），成立時 `errormessage` 提示並以 `.sm-guard` 標示 `highlight` 欄位；文件載入後（`ck_getDocDone`）也跑一次。`message` 不接受可組成程式碼的字元與 `ck_`、`window`、`eval` 等字。
- 渲染後的 JS 以前綴 `sm_` 命名、每個片段各自 try/catch，並掃描禁用 token（連外、身分、`ck_*` 賦值、存檔載入、查詢與 AI、整份資料、內部渲染、動態程式、儲存）→ `E_SCRIPT_FORBIDDEN_API`（樣板問題，理論上不會發生）。

**其他**：`form_script_preview` 回渲染後的 JS、片段清單與 findings；`form_validate` 回 `W_FORM_SCRIPT`（片段清單與影響的 itemid）與 `stats.snippets`；`form_remove_control`／`form_remove_area` 擋片段參照（blockers 的 `from` 是 `snippet:<id>`）；`form_export` 的 plan、`.manifest.md` 與 `online_template_create`／`update` 的 plan 原樣列出渲染後的程式碼（`script.rendered`）；JS 區塊第二行是 `// strucmed-skill snippets=[…] sha256=…`。`references/SecurityInvariants.md` 第 5 條改寫；form-reviewer 檢查 8 加 `form_script_preview`。

**S0 控制項樣式欄位（D0.5，不需 flag）**：`form_add_control` 的 `control` 與 `form_update_control` 的 `changes` 加 `font_color`、`font_size`（10–24 px）、`back_color`，對應平台控制項既有的 `efontcolor`／`efontsize`／`ebackcolor`（編輯器屬性面板的色票、runtime 的 inline style）；顏色走片段同一套白名單，`""` 或 0 清回預設；`form_fields` 回 `style`、`form_preview(tree)` 顯示「樣式 字…/…px/底…」；`form_import` 的既有值原樣保留。`references/FormDesignRules.md` 加「樣式」小節。

**skill 端接線（D3）**：新 `references/ScriptAddonRules.md`（何時用片段、兩種樣板參數、草案「### 表單 JS」格式、閘門與交付）；`Gates.md` §2 草案與 §3 定稿檔加「### 表單 JS」段；form-planner 依 flag 提案（7b）、form-builder 全部建好後 `form_set_script` 並回 `Script`、form-reviewer 的 review.md 加「## 表單 JS」；create-form 需求多問一句（flag 開時）、審閱表加樣式與片段、G2 前 guard 必跑與 style 截圖、交付加一行；edit-form 修改工具與 G2；verify-runtime 與 `RuntimeVerification.md` 的截圖例外；publish-form 與 `PublishWorkflow.md` 的定稿檔段；strucmed-form 分流表；README 說明怎麼開 flag。

**D2（2026-11-06）**：三種新樣板與 CUSTOMFUNC 受控放行。
- `derive`：`sources` 改值（`when: change`）或開文件（`docload`／`both`）後以 Calx 算 `expr` 寫進 `target`（`SetValueByID`，值沒變不寫）；`target` 不能是 label／按鈕／圖片、不能在動態表格、不能同時在 `sources`，`expr` 不能參照 `target`。
- `lookup`：依 `source` 的值查固定對照表（≤ 200 筆）寫進 `target`，查無時 `miss.message` 提示、`miss.value` 寫入；`trigger: change` 綁事件，`trigger: customfunc` 渲染成函數 `sm_<name>` 由巨集 `CUSTOMFUNC("sm_<name>")` 呼叫。
- `required`：必填欄位（須 `required: true`）失焦仍空白時立即提示並標示 `.sm-guard`，填上再失焦移除。
- `CUSTOMFUNC` 由 forbidden 改為 custom：flag 開啟時只放行第一個參數是字串字面值、且是本 draft `lookup` 片段定義的 `sm_<name>`；名稱未定義回 `E_CUSTOMFUNC_UNDEFINED`（可延後到 `form_validate`，巨集可以先建）；非字面值或 flag 關閉回 `E_FORBIDDEN_FUNCTION`；計算式一律禁止。`formula_check` 帶 `draft_id` 時同一套。
- `W_CUSTOM_JS_FINDINGS`：改版 draft 的原表單 JS 在 flag 開啟時另以片段同一套禁用 token 掃描，命中只告知不擋不改。
- 對照表與預填值放寬到可含括號與等號（仍不接受 `< > { } \ \` $ ;`）。

**D4（2026-11-06）**：進階片段與上架後比對。
- flag `formScriptAdvanced`（預設關；需 `formScript` 也開）：關閉時 `autorun`／`table-rows` 回 `E_FEATURE_DISABLED`，draft 已有而事後關閉時 `form_validate` 回錯誤、匯出與上架拒絕。
- `autorun`：開文件後 `performActionByID` 執行既有巨集按鈕（只限 `action`；`only_if_empty` 指定欄位已有值時不執行）；巨集本身照舊 lint 與 `W_AI_DATAFLOW`，另回 `W_SCRIPT_AUTORUN` 列出會自動送出的 AI／查詢步驟；定稿 plan 的 `script.advanced` 另列進階片段，manifest 與 `W_FORM_SCRIPT` 標「（進階）」。
- `table-rows`：開文件後把 `table1` 動態表格補到 `rows.count`（1–30）或 `rows.source` 欄位的值那麼多列（改值後也補，只補不刪），`prefill` 依列預填表格內欄位（`TableRowAdd` 複製隱藏樣板列，`SetValueByID(id, val, subid)` 寫入）。
- `online_template_get` 比對表單 JS 標記行的 sha256 與實際內容：不符回 `W_SCRIPT_MODIFIED`（上架後被人工改過），`script.matches` 在摘要與整包回傳都有。
- S9 `ui-options` 不做 JS 樣板：`ck_hidePreset`／`ck_hideAssist`／`ck_hideprevicon` 本來就是表單選項，改為 `form_create` 的 `options.hide_prev_icon`（`f_hideprevicon`，原本固定 false）；`ck_showCharCounts` 由 HIS header 決定，不開放。S8 跳轉等平台 `OpenTemplateByID`。
- 開文件類片段（`docload`、`autorun`、`table-rows`、`guard` 初次評估）：沒有病人（`ck_hasPatient` false：預覽頁、無 HIS header）時 runtime 不會 `getDoc`，片段改在 1 秒後執行；有病人時仍等 `ck_getDocDone`，30 秒逾時 `console.warn`。

本機 harness 實跑（2026-11-06）：七種樣板都通過（derive 寫入分類、lookup 改值與巨集按鈕兩種觸發、查無時提示並清空、required 提示一次且填上後移除、autorun 開文件自動送出 LLMQUERY 到模擬端點、table-rows 補 2 列並預填）。

未做：S8 表單間跳轉（等平台）。

尚未實測：真實編輯器 round-trip（匯入含片段或樣式欄位的 .htm 再存檔）；HIS 端 2.0 runtime 實際執行（有病人時 `ck_getDocDone` 的等待）；struNote 頁（HostShim）的開文件類片段；D3 的 skill 流程（create-form 從需求到上架一張含片段的表單）。

---

## 3.9.3（MCP 2.10.0）— 2026-11-04：舊版 harness 不沿用、字典寫入失敗後怎麼續做

3.9.2 以市集版短跑驗收（2026-11-03，8.5／10，`integration-3.9.2.md`）後的收尾。3.9.2 的主要改動都通過、重建 0 次；本版處理驗收看到的小問題。發現編號對應驗收紀錄的 F-01～F-12。字典寫入回傳多了 `next`、`online_folder_list` 的 `type` 改選填、harness 的 `/__health` 與 `server.json` 多了欄位，所以 MCP 升 2.10.0。

發佈（2026-11-04）：strucmed-plugin `943d1d3`（tag `v3.9.3`，由 strucmed-skill tag `v3.9.3-src`＝`959f323` 產生）。發佈時：`release-plugin.mjs` ok、223 檔、掃描無發現（第一次掃描擋下本段對開發文件的連結，已拿掉）；`npm test` 221 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.309 執行，通過。發佈是在全新 clone 上做的：本機的 strucmed-plugin clone 有約 220 個 iCloud 產生的「 2」「 3」重複檔（未追蹤、讀取逾時），沒有動。

尚未實測：本版從市集安裝後的流程；倉儲故障時以 `next` 續做（假站台測過，真站台 3.9.2 驗收時手動這樣做成功）。

**預覽**
- F-02：harness 的 `/__health` 與 `server.json` 加 `version`（plugin 版本）與 `serve`（`serve.mjs` 絕對路徑）。`preview.mjs` 只沿用同一份 plugin 的 harness；埠上是別版 plugin 留下的（例如 3.9.1 快取的 `serve.mjs`）時視同占用、改啟下一個埠，`server` 寫「略過 8766：舊版 harness（3.9.1）」。舊版 harness 沒有 `version`，由監聽該埠的行程的 cwd 或命令列找到它的 plugin 版本（macOS／Linux；查不到寫「版本不明」）。`form_preview` 遇到別份 plugin 寫的 `server.json` 時回 `url: null` 與 `W_PREVIEW_OTHER_HARNESS`。

**上架**
- F-03：`online_dictionary_batch` 第二次呼叫有字典沒建立（`pending_left` 非空，例如倉儲 `E_UPSTREAM`）時回 `next`：重新第一次呼叫取 plan（只列尚未建立的字典），每本內容與定稿相同時不必重核准。`online_dictionary_batch`／`create` 整個請求失敗（`E_UPSTREAM`）時錯誤的 `details` 帶 `next` 與 `pending_left`，502 的訊息不再沿用範本的「請勿重複保存」（字典同名會沿用既有，重做安全）。`PublishWorkflow.md` §4 錯誤表加「字典 `E_UPSTREAM`」一列，`publish-form` 第 6 步指向它。

**字典 CSV**
- F-05：`dictionary_plan_export` 的表頭寫成 `asr（多值以／分隔）`；`dictionary_plan_import` 對 `／`、`;`、`,`、`|`（含全形）都拆，用了 `／` 以外的分隔符回 `W_ASR_DELIMITER`，只有一筆但含「、」時也回。舊表頭 `asr` 照樣認得。`dictionary-assist` 模式 2、`DictionaryMemo.md` §5 同步。

**流程文字**
- F-06：`create-form` §3 第 1 步：planner 的待決列出他科候選字典時，先問使用者是否採用；採用就 `online_dictionary_search(scope:"all", q, update_index:true)` 併入索引、草案改綁後再交 builder。
- F-07：`create-form` §5 第 1 步：最後一輪 reviewer 必須在所有意見套用完之後啟動，不與改 draft 平行。

**小修**
- F-08：`form_update_area(titles)` 改名或刪頁籤後，`W_HIS_TEXT_KEYS` 寫明「頁籤 comment 已改名 note」或「頁籤 tmp 已刪除」，並給 `form_update_meta(his_text_keys: […])` 的完整清單。
- F-12：`online_folder_list` 的 `type` 改為選填、預設 `usr`，描述寫明。

**不處理**
- F-01：屬平台（倉儲容錯另案評估）。F-04：下次驗收請使用者清空科部一次。F-09：不用處理。F-10、F-11：資訊。

## 3.9.2（MCP 2.9.0）— 2026-11-03：頁籤改名不必重建、HIS 文字鍵在需求階段問

3.9.1 以市集版完整實跑一張頁籤表單（2026-11-03，7.5／10）後的調整。主流程 2 次重建都是因為頁籤名稱不能改：使用者在預覽頁要改 HIS 文字鍵，就只能重建。發現編號對應實跑紀錄的 F-01～F-13。MCP 新增工具參數（`form_update_area` 的 `titles`、`dictionary_suggest` 的 `full_memo`），所以升 2.9.0。

發佈（2026-11-03）：strucmed-plugin `af1f95d`（tag `v3.9.2`，由 strucmed-skill tag `v3.9.2-src`＝`331f9df` 產生）。

平台配合（另開）：登入頁的科部欄位改成必填、用 `value` 預填（F-01），瀏覽器已有 SSO 時不要靜默核發沒有科部的 token（F-02）。本版只在 MCP 與 skill 端把狀況講清楚。

尚未實測：本版的完整流程、頁籤改名後的 HIS 文字輸出與上架。

**少重建**
- F-03：`form_update_area` 新增 `titles`，可改頁籤（tab1／tab2）名稱、增減頁籤、調換順序，動態表格的欄或列標題也用同一個參數。`titles` 是改完後的完整清單：名稱相同的保留原頁籤，其餘依序改名，多的新增空白頁籤，少的刪除。要刪的頁籤裡還有控制項就拒絕並列出 itemid，什麼都不改。回傳 `mapping` 列出每個頁籤原本是哪一個；有 `his_text_keys` 而改名後對不上時回 `W_HIS_TEXT_KEYS`。「HIS 文字鍵不對」改成審閱迴圈內直接處理，不再重建。工具描述、`references/TablesTabsRules.md`、`agents/form-builder.md` 第 3 步、`create-form` 審閱表、`edit-form`、`RevisionWorkflow.md` 一併更新。
- F-06：`form_update_area` 依標記（區塊的 visible_title 與標題文字）找可見標題行，不再只看第一行：欄位被 `form_move_control(after_itemid: 0)` 搬到最前面後，改標題仍會改到標題行，`visible_title: false` 也拿得掉。`form_move_control` 放到可見標題行之前時回 `W_BEFORE_TITLE`，並說明怎麼讓標題回到第一行。

**需求與草案**
- F-04：`create-form` 階段 1 的需求加「HIS 文字輸出的鍵名」，有頁籤或要回 HIS 時必問，建議鍵名＝頁籤名稱；`TablesTabsRules.md`、`form-planner` 寫明頁籤之後的區塊文字會併入最後一個鍵，以及怎麼分開。
- F-07：`form-planner` 寫明「可見標題」只標在文字區塊；頁籤、固定表格、動態表格的標題放在前一個文字區塊的最後一行，或第一格控制項的說明文字。`form-builder` 遇到草案這樣寫時改放文字區塊並記到 Issues。
- F-08：`form-builder` 的工具清單加 `form_fields`（`mcp__strucmed__` 與 `mcp__plugin_strucmed_strucmed__` 兩種前綴）。

**閘門**
- F-09：`scripts/verify-plan.mjs prepare` 自己把「## 核准」段填成 `Approved`，寫入 `Approved-Revision`、`Approved-At`（執行當下的時間）與 `Approved-By`，再以填好的內容算雜湊、寫 sidecar。`publish-form`、`dictionary-assist`、`Gates.md`、`PublishWorkflow.md` 改成「使用者核准後只執行 prepare」，不再要求手填核准段。

**字典助手**
- F-11：`dictionary_suggest` 預設回 5 筆（原本 8 筆），候選的 `memo` 只回 `meaning`，引用方式仍在 `cite`；新參數 `full_memo: true` 回完整補述。`dictionary-annotator`、`dictionary-assist` 寫 `interop` 時帶 `full_memo: true`。
- F-10：補述的型別或單位與欄位不一致時，`reasons` 多一條「補述型別（…）與欄位不一致，信心降為 low」，說明同一本字典用說明文字查是 high、用 draft＋itemid 查是 low 的原因。

**登入**
- F-01（配合）：`online_login` 成功但 `dept_no` 空白時，回傳就帶 `W_NO_DEPT` 與 `next`（請 `online_logout` 後重登並在登入頁填科部），已登入時再呼叫也一樣，不必等到 `online_me`。`connect-strucmed` 寫明科部要自己輸入、淡色預填字不會送出。

**不處理**
- F-02：屬平台（授權端）。F-05：預覽頁空送時頁面先攔截，`W_REVIEW_EMPTY` 是後備，不修。F-12、F-13：資訊。

## 3.9.1（MCP 2.8.0）— 2026-11-02：不靜默、少重建、預覽頁是唯一的審閱介面

3.9.0 實跑 BMI 與 MMSE 兩張表單後的調整。實測：BMI 27 分；MMSE 扣除等待 1 小時 17 分、3 次重建、使用者輸入 12 次；兩張都只有 G2 一個閘門。使用者在預覽頁用眼睛發現問題這件事成立，時間主要花在重建、工具靜默與環境陷阱。

需要平台配合：授權登入頁的科部欄位。部署前 `W_NO_DEPT` 會要使用者在登入頁填一個還不存在的欄位，所以**平台要先上線**。

發佈（2026-11-02）：strucmed-plugin `7ea79b5`（tag `v3.9.1`，由 strucmed-skill tag `v3.9.1-src`＝`775d750` 產生；3.9.0 隨本版一起發佈）。發佈時：`release-plugin.mjs` ok、222 檔、掃描無發現；`npm test` 208 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.309 執行，通過。平台兩站（LVAIW `/strucmed`、cgmh.ddns.net）已先部署登入頁科部欄位與頁籤 key-value。發佈前停掉占用 8765、8766 的舊 harness。尚未：從市集更新與 3.9.1 完整流程實跑。

尚未實測：3.9.1 的完整流程、`from_draft_id` 與 CSV 匯回的重建、頁籤欄位實際寫入倉儲、auto mode 下的 allowlist、從市集更新。

**不靜默（MCP）**
- `form_update_control` 的 `changes` 只接受白名單鍵，其餘回 `E_UNKNOWN_KEY` 並提示正確寫法（`caption` → 頂層 `label_text`）；所有工具的 inputSchema 加 `additionalProperties: false`。
- `changes.unit` 可直接設定單位，優先於由說明文字推導，`form_fields` 回 `unit_source`；`unitOf` 不再把括號內的字當單位。
- `form_validate` 新增 `W_DICT_DUP_WRITE`（同字典多欄寫入只留第一個有值的欄位）；`dictionary_plan_import` 等新增 `W_NON_BIG5`；`form_review_read` 對空意見回 `W_REVIEW_EMPTY`；新 draft 帶到舊的 `applied_seq` 時回 `W_APPLIED_SEQ_RESET`。
- `online_dictionary_search(update_index: true)` 不帶 `q` 時只回摘要，不回全文。

**少重建**
- 新工具 `form_move_control`、`form_update_area`、`form_remove_area`，`form_add_area` 加 `after_itemid`。搬欄位、改區塊標題、刪空區塊、插入區塊都不必重建。
- `form_create` 加 `from_draft_id`：重建時把待新建字典的 desc、補述、FHIR 帶過來。
- `create-form` 新增〈重建流程〉：重建前匯出舊 draft 的 CSV，有缺時只匯回 `action=new` 且名稱在新 draft 裡的列（整份匯回會把別本字典改名），`applied_seq` 從 0，`memo-items.json` 複製，並告知使用者重建約幾分鐘。
- 需求與規則衝突在階段 1 擋下：`AskUserQuestion` 的選項說明寫清楚規則，planner 遇到衝突回 `Blocked`。
- `form-builder`：每一輪只送出一個工具呼叫，回覆加 `Calls`；formula 型 label 先建普通 label 再補公式，不放暫時公式；草案格式對齊工具參數（`cell` 從 0 起算、字典 id 寫完整、radiobutton 的 `row` 是數字）。

**預覽頁是唯一的審閱介面**
- 有預覽頁時 `form_preview`、`form_export` 不出 MCP App 卡片；只有沒有預覽頁的 host 才用卡片。
- 新字典的補述改在階段 2 由 AI 起草（builder 建完、reviewer 之前），預覽卡片打開就有內容；`form-builder` 工具清單加 `dictionary_memo_check`。
- `form_preview` 新參數 `formulas_from_review`，自動讀 review.md 的試算；預覽網址取實際的埠，`scripts/preview.mjs` 只回一個 `link`，8765 被舊版占用時自動改下一個埠；`--workspace` 固定工作區。
- 卡片用語改中文，字典段落標題「字典補述（可在此修改）」；沒有修改時提示直接定稿。

**環境與用語**
- 科部在登入頁填，不在對話中問；`online_login` 的 `dept_no` 只是預填值，`create-form` 階段 1 取自 `online_me`，離線才問。
- 不要 `cd`：所有 skill 加上工作區提醒，bash 範例改絕對路徑，agents 讀 `${CLAUDE_PLUGIN_ROOT}/references/`。`check-env` 的 runtime 結論改寫：這個 shell 看不到 plugin 設定，以 MCP `form_preview` 的 `runtime_available` 為準。`runtime_web` 預設路徑依序找三個位置，不再疊成雙 `repo`。
- 說明文字用頂層 `label_text`、單位用 `changes.unit`，寫進 `create-form`、`form-builder`、`form-reviewer`。reviewer 的計數以工具回傳為準。
- G2 的「資料夾」改為 個人（usr／OL5）、次專（sub／代碼）、科部（dpt／代碼），選項描述加「有疑問請先在對話問，不要在這裡選」。
- auto mode 可能擋下只取計畫的呼叫：`publish-form` 先提醒，README 給 allowlist 範例。`PublishWorkflow.md` 補確認頁被關掉的處理。`DictionaryMemo.md` 加 Big5 替代字表。

**頁籤與字典（PR #87）**

- 頁籤欄位可以綁字典：平台 #150（2026-11-02 部署到 `/strucmed`）讓頁籤欄位依字典角色寫入 key-value。`form_add_control`、`form_validate` 的 `E_CELL_DICT` 改成只擋動態表格，`references/TablesTabsRules.md`、`LayoutPatterns.md`（含 L6）、`form-builder`、`form-reviewer` 同步修改。新增 `W_TAB_DICT_BY_NAME`：頁籤內只以名稱綁定時，匯入編輯器後角色維持 nohis、不會寫入，線上上架不受影響。舊站 `/go/` 要另外套用平台的 `deploy/go-tabkv`。以真實編輯器與 runtime 離線實測：角色存兩次都保留，沒切換到的分頁會寫入、被進一步選項隱藏的欄位不寫入；尚未實際寫入倉儲。
- `dictionary_suggest`：比對範圍內還有名稱相近的其他字典時不判 high，改為 medium，`reasons` 列出相近的字典。回放評估中，`dose`、`indication` 這類通用說明的誤判多半是這種情況。

## 3.9.0（MCP 2.7.0）— 2026-11-02（隨 3.9.1 一起發佈，未單獨發佈）：先建再看的預覽審閱流程，閘門只剩 G2 定稿

MMSE 表單實跑時對話太長，編一張表單花了半天：使用者要在看不到表單時對著超長的計畫做決定，看到表單後的意見又要回頭改計畫、重新核准。draft 是本機檔，建錯重建只要一兩分鐘，所以改成先建 draft 再看預覽、在預覽頁討論，寫入線上或輸出前核准一次。平台不用改。

尚未實測：BMI 與 MMSE 兩個情境的完整流程（對話行數與總時間）、預覽頁審閱模式、字典 CSV 在 Excel 與 Numbers 的往返、有待新建字典時的定稿與上架順序、離線 G2、Codex 與 Antigravity 走新流程、從市集更新、MaiAgent 平台。

- **流程**：需求一次問完 → 草案直接建成 draft（不停下來核准）→ 預覽頁審閱迴圈 → 定稿閘門 G2（驗證、HIS 文字輸出、字典、上架一次核准）→ 上架或輸出 → 交付。沒有預覽頁時審閱迴圈退回對話，階段與 G2 不變。
- **閘門**：閘門表只剩 G2「## 定稿」與 G4，G1、G3 編號停用、不重新編號。`publish-plan.md` 檔名與位置不變，前面加「### 驗證結果」「### HIS 文字輸出」「### 字典」三段。草案檔沿用 `strucmed-form-plan.md`，沒有「## 核准」段、不跑 `verify-plan.mjs`。hooks 的檢查邏輯、sidecar、瀏覽器確認頁、兩段式寫入都不動，只改訊息文字。`SecurityInvariants.md` 第 8 條隨 G1 停用移除「G1 前不建 draft」，「核准前不得寫入線上」不變。
- **對話長度**：草案摘要 ≤ 15 行、審閱每輪 ≤ 5 行、G2 一次呈現＋一次提問、交付 ≤ 15 行；`review.md`、結構 tree、對照表、截圖、字典補述全文都不貼回對話。
- **審閱迴圈**：`form_review_read` 的意見分三類：可直接套用的照 `suggested_calls`；能一對一轉工具呼叫的直接做，移除欄位仍等使用者同意；大改結構回草案、重建成新 draft，舊 draft 保留。每輪修改追加到草案的「### 審閱修改紀錄」，既有字典的補述修改存在 `memo-items.json`，G2 一起寫入。
- **子代理**：`form-planner` 改產草案，不寫試算例、字典補述與 FHIR，新增「### 上架設定」；`form-builder` 不跑 `verify-plan.mjs`；`form-reviewer` 自己出試算例，結果與體系升級建議寫在 review.md，不貼回對話；`dictionary-annotator` 可起草待新建字典。
- **`verify-runtime`**：預設只給連結與文字輸出（`GetJsonText()`），不截圖、不逐格設值；截圖只在使用者要求或開不了預覽頁時做，巨集實跑一次。
- **`dictionary-assist` 模式 2**：改為 G2 前以 CSV 補述（`dictionary_plan_export` → 使用者編輯 → `dictionary_plan_import`）。新字典的補述由 AI 先起草。`DictionaryMemo.md` 加 CSV 欄位說明。
- **修正**：有待新建字典時，`online_template_create` 第一次呼叫回 `E_DICT_PENDING`，取不到範本 plan，3.8.0 的 `publish-form` 只寫「回第 2 步」。改為定稿檔先列已知值，字典建好後再取範本 plan，比對相同才繼續。
- **MCP 2.7.0**：新工具 `form_review_read`（讀預覽頁送出的意見，回 `suggested_calls`、`comments`、`memo_items`）、`dictionary_plan_export`／`dictionary_plan_import`（字典 CSV 往返）。`form_preview` 多寫 `<draft_id>.meta.json`，新參數 `applied_seq`、`formulas`。`form_create`／`form_update_meta` 新參數 `his_text_keys`，`form_validate` 新 warning `W_HIS_TEXT_KEYS`。`online_template_create`／`update`、`online_dictionary_*`、hooks 不變。

## 3.8.0（MCP 2.6.0）— 2026-10-31：字典流程：先找再建、補述不綁上架、計算式參考補述

建表與改表時自動比對既有字典，補述可以不上架就寫入，計算式會對照字典補述檢查。平台不用改。

發佈（2026-10-31）：strucmed-plugin `52a43da`（tag `v3.8.0`，由 strucmed-skill tag `v3.8.0-src`＝`c0faf73` 產生）。發佈時：`release-plugin.mjs` ok、掃描無發現；`npm test` 160 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.309 執行，通過。發佈後自 tag 重新 clone，以 HTTP 模式實跑 BMI 情境：`dictionary_suggest` 判 high、`W_DICT_CANDIDATE_EXISTS`、`W_REF_UNIT_MISMATCH`、`W_SAMPLE_OUT_OF_RANGE` 都正常。尚未實測：AI 實際走新的建表流程、非建立者線上補述、從市集更新、MaiAgent 平台。

- 先找再建：create-form 自動建立字典索引；form-planner 每個存檔欄位都跑 `dictionary_suggest`，範圍內沒有候選才找他科；edit-form 加入同一套比對，小改動也要做。G1「待新建字典」新增「已查候選與不採用理由」。
- `dictionary_suggest` 每筆回 `confidence`（high／medium／low），欄位說明去掉括號內單位後與字典同名也算同名。`form_validate` 新增 `W_DICT_CANDIDATE_EXISTS`：待新建字典已有高信心候選。
- 補述：create-form、edit-form 交付前提議走 `dictionary-assist` 模式 3，不用上架，非建立者也能補；補述計畫顯示目前作者 `memo_by`。寫入仍要核准與瀏覽器確認。
- `formula_check` 帶 `draft_id` 且有字典索引時回 `ref_dictionary`，並新增 `W_REF_NO_MEMO`、`W_REF_UNIT_MISMATCH`、`W_REF_TYPE_MISMATCH`、`W_SAMPLE_OUT_OF_RANGE`。
- 單位比對：新增 `units.mjs`，kg 與公斤算相同（代碼用 UCUM）。`formula_check` 分成可換算（附倍率）、不同量、無法判定（`W_REF_UNIT_UNKNOWN`）；`unitOf` 先查對照表，抓得到 `次/分`、`℃`、`分鐘` 與結尾單獨寫的單位；`dictionary_suggest` 與 `dictionary_memo_check` 共用同一套比對，可換算的單位仍算衝突。
- 同義詞：欄位說明與補述別名 `asr` 完全相同時視同名稱相同；`dictionary_suggest` 新增 `aliases`，命中時加分，最高 medium。

## 3.7.3（MCP 2.5.3）— 2026-10-31：HTTP 模式的檔案路徑限制

有部署 HTTP 模式的環境請更新。

發佈（2026-10-31）：strucmed-plugin `96c04f7`（tag `v3.7.3`，由 strucmed-skill tag `v3.7.3-src`＝`4ec7c1c` 產生）。發佈時：`release-plugin.mjs` ok、掃描無發現；`npm test` 153 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.308 執行，通過。發佈後自 tag 重新 clone，以 HTTP 模式啟動為 MCP 2.5.3，路徑檢查實測正常。尚未在 MaiAgent 平台實測，也未實測從市集更新。

- 安全：HTTP 模式下，`dictionary_load` 的 `csv_path` 限制在工作目錄內。stdio 模式仍可用工作目錄外的路徑。
- 安全：修正 `form_export` 的 `out_dir` 工作目錄檢查。
- `form_import` 的 `source_path` 與 `form_export` 的 `out_dir` 改為解開 symlink 後檢查，指向工作目錄外的 symlink 會被拒絕（stdio 模式也一樣）。如果 `output` 是指向外部的 symlink，請改用工作目錄內的資料夾。
- `dictionary_load` 的路徑不是一般檔案時回 `E_INVALID_INPUT`。

## 3.7.2（MCP 2.5.2）— 2026-10-31：MaiAgent 平台觀察的三點

MaiAgent 在平台上觀察到平行呼叫、同參數去重與捷徑小寫化。stdio 用法不受影響。

發佈（2026-10-31）：strucmed-plugin `a91c8b8`（tag `v3.7.2`，由 strucmed-skill tag `v3.7.2-src`＝`bdfa07d` 產生）。發佈時：`release-plugin.mjs` ok、掃描無發現；`npm test` 151 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.304 執行，通過。發佈後自 tag 重新 clone，以 HTTP 模式啟動為 MCP 2.5.2，離線 19 個 tool，`after_itemid`、`updated_at`、`shortcut_note` 實測正常。尚未在 MaiAgent 平台實測，也未實測從市集更新。

- `form_add_control` 新增選填的 `after_itemid`，插在同一區塊或同一格的指定控制項之後。
- `form_validate` 回傳 `updated_at`（draft 最後修改時間），並接受同名選填參數，讓平台不會把重新驗證當成重複呼叫。
- 捷徑維持存成小寫：編輯器與平台寫入時都會轉，MCP 保留大小寫也存不下來。改為在 `form_create`、`form_import`、`form_update_meta` 有轉換時回 `shortcut_note`，參數說明也寫明。

## 3.7.1（MCP 2.5.1）— 2026-10-31：HTTP 模式可直接傳字典與表單內容

修正 MaiAgent 相容性檢查發現的最大缺口：字典索引載不進去時，表單欄位全部變成待新建字典。stdio 用法不受影響。

發佈（2026-10-31）：strucmed-plugin `2daee47`（tag `v3.7.1`，由 strucmed-skill tag `v3.7.1-src`＝`5c8c46e` 產生）。發佈時：`release-plugin.mjs` ok、掃描無發現；`npm test` 148 過、1 略過；`claude plugin validate --strict` 以 Claude Code 2.1.304 執行，通過。發佈後自 tag 重新 clone，以 HTTP 模式啟動為 MCP 2.5.1，離線 19 個 tool，`csv_text` 載入字典成功。尚未在 MaiAgent 平台實測，也未實測從市集更新。

- `dictionary_load` 新增 `csv_text`（＋選填 `csv_name`）、`form_import` 新增 `source_text`（＋選填 `source_name`），與原本的路徑參數擇一：HTTP 模式（MaiAgent 等伺服器端 agent 平台）的呼叫端讀不到伺服器的檔案，原本無法載入字典或既有表單。`csv_path`、`source_path` 改為選填，既有呼叫不受影響。
- HTTP 模式：本文超過 1 MiB 時回 413，不再直接斷線（原本先關閉連線，回應送不出去，呼叫端只看到連線失敗）。

## 3.7.0（MCP 2.5.0）— 2026-10-27：字典助手（找字典引用、AI 完整補述、既有表單補述）

需要平台端（`kunjulin/strucmed`：補述三個新欄位、`scope=all`、`memo/batch`、使用索引開放給 MCP）先上線；舊站台時 MCP 會略過新欄位、補述批次改逐本，不會出錯。發佈（2026-10-30）：strucmed-plugin `aaf9e8e`（tag `v3.7.0`，由 strucmed-skill tag `v3.7.0-src`＝`4349a87` 產生；main 已含 3.6.1 的 forward-port，所以這一版也包含 HTTP 模式與 MCP App 卡片）。發佈前確認院外站台 `cgmh.ddns.net` 已部署平台端：`PUT api/v2/dictionaries/memo/batch` 與 `GET api/v2/dictionaries/usage` 端點存在（不帶憑證回 401，不存在的路徑回 404），線上 `js/v2-editor.js`、`js/v2-dictionary.js` 與平台 repo main 逐位元相同（含 10-28 的編輯器修正）；院內站台 `lvaiw.cgmf.org.tw/strucmed` 同日由使用者在院內探測，結果相同：health ok，五個狀態碼一致；兩個 JS 檔只差 CRLF 換行（Windows 工作目錄 autocrlf），轉 LF 後 sha256 與 main 相同。`V2:ScanEnabled` 無法從外部確認（院內伺服器 `appsettings.Production.json` 已設 `true`，需應用程式集區重啟後生效），使用索引若回 `W_SERVER_OLD` 請檢查該設定。發佈時：`release-plugin.mjs` ok、掃描無發現；`npm test` 146 過、1 略過；`claude plugin validate --strict` 於發佈後在 Mac mini 以 Claude Code 2.1.308 執行，通過（strucmed-plugin `aaf9e8e`）；同機自 GitHub 市集安裝 `strucmed@strucmed-marketplace`（user 範圍）為 3.7.0，MCP 2.5.0 以 stdio 啟動，離線 19 個 tool、自動站台（院外）36 個 tool，新工具都在。

- **補述新增 3 個欄位**：`func`（表單功能）、`usecase`（使用情境）、`interop`（交換引用），正規順序插在 `range` 之後（與平台相同；既有補述的鍵順序與 etag 不變）。站台是否支援以 `GET dictionaries` 回的 `memoKeys` 判斷；不支援時寫入前移除並回 `W_SERVER_OLD_MEMO_KEYS`（`online_dictionary_create`／`batch`／`memo_set`／`memo_batch`）。
- **新 skill `dictionary-assist`**：模式 1 找字典引用（候選、理由、綁定與引用片段）、模式 2 新字典完整補述（寫進 G1）、模式 3 既有表單補述（補述計畫 `memo-plan.md` → 核准 → 批次寫入）。新 agent `dictionary-annotator`（headless 起草補述）、新 reference `DictionaryMemo.md`（11 個欄位與三個角度的寫法）。
- **新離線工具**：`form_fields`（逐欄事實：說明文字、型別、選項、範圍、單位、字典與補述、誰參照誰、AI 資料流，`derived` 推得 func／type／range／unit）、`dictionary_suggest`（計分排序候選字典，附 `reasons` 與 `cite`）、`dictionary_memo_check`（補述草稿檢查：鍵、長度、Big5、FHIR、疑似個資、與控制項是否一致、缺哪個角度）。
- **新線上工具**：`online_dictionary_usage`（字典使用索引：哪些範本與欄位在用；不帶 id 時把使用表單數寫進索引供排序）、`online_dictionary_memo_batch`（一次 ≤ 100 本、逐本 If-Match；取得計畫後被改的字典在開確認頁前擋下；舊站台退回逐本 ≤ 15 本）。
- **`online_dictionary_search`**：`scope: "all"`（全院含他體系，`level=other`；必須帶 `q` 或 `page`）、`page`／`page_size`；`update_index` 搭配 `scope: "all"` 時合併進索引（不取代），他科字典可以 id 綁定與被推薦；每筆帶 `memo_by`／`memo_at`，回應帶 `memo_keys`。單本與批次補述在登入科部範圍外的字典以名稱查 `scope=all` 取得目前內容。
- **G3 hook**：涵蓋 `online_dictionary_memo_batch`；補述工具帶 `draft_id` 時，有 `memo-plan.md` 就檢查它的核准，否則檢查上架計畫。
- **skill 與 agent**：`strucmed-form` 分流表加字典助手；create-form、edit-form、tune-prompt 引用；form-planner 用 `dictionary_suggest` 與 `dictionary_memo_check`、補述寫三個角度；form-reviewer 以 `dictionary_memo_check` 檢查補述與控制項一致；`Gates.md`「### 字典補述」加三欄；`FormDesignRules.md`、`PublishWorkflow.md`（多本補述用批次）、`SecurityInvariants.md`（補述不放病人資料、使用索引不含病歷）。
- **測試**：新增 `dictionary-assist.test.mjs`（新欄位順序與舊站台、form_fields、suggest、memo_check）；`online.test.mjs` 假伺服器加 `scope=all`、分頁、`memoKeys`、usage、`memo/batch`（全院合併、舊站台略過新欄位、批次的過期檢查與逐本退回、使用索引）；`gate.test.mjs`（`memo_batch` 與 `memo-plan.md`）。

## 3.6.1（MCP 2.4.1）— 2026-10-30：伺服器端 agent 平台（MaiAgent）：Streamable HTTP 模式與 MCP App 卡片

來源：MaiAgent（GitHub `playma`）對 strucmed-plugin 的 PR #1（Streamable HTTP）與 PR #2（MCP App 卡片），以 3.6.0 為基底 cherry-pick 到 `release/3.6.1`，加上維護者修正；字典助手（main 的 3.7.0）不在此版，等平台上線再發。發佈：strucmed-plugin `2f117d7`（tag `v3.6.1`，由 strucmed-skill tag `v3.6.1-src`＝`5e0429c` 產生，分支 `release/3.6.1` 未併回）。發佈時：`release-plugin.mjs` ok、掃描無發現；`npm test` 137 過、1 略過；`claude plugin validate --strict` 未執行（發佈機器沒有 `claude` 指令）。stdio 模式、既有 16 個離線 tool 的文字結果、線上 tool、hooks、skill 都不變；Claude Code 等不畫卡片的 host 看到的結果與 3.6.0 相同。

- **Streamable HTTP 模式**（`src/http.mjs`）：設 `STRUCMED_HTTP_PORT` 後以 HTTP 提供同一組離線 tool（`POST <path>` 一則 JSON-RPC 回一則 JSON；只有通知回 202；無 session；GET／DELETE 回 405），給跑在伺服器上、只能連 HTTP MCP 的 agent 平台（MaiAgent 等）。`STRUCMED_HTTP_TOKEN` 設了就要求 `Authorization: Bearer`（定長比較）；`STRUCMED_HTTP_HOST` 綁非本機位址時沒設 token 拒絕啟動；帶 `Origin` 的請求一律 403；本文上限 1 MiB。HTTP 模式下 `STRUCMED_SITE` 未設視為 `offline`（線上登入與寫入確認頁開在執行 MCP 那台機器的 127.0.0.1，遠端使用者到不了）。`server.mjs` 的分派改為回傳回應物件的 `respond()`，stdio 與 HTTP 共用。
- **MCP App 卡片**（`src/cards.mjs`、`ui/form-card.html`）：支援 MCP Apps（SEP-1865）的 host 把 `form_preview` 與 `form_export` 畫成互動卡片（`tools/list` 的 `_meta.ui.resourceUri` 指到 `ui://strucmed/form-card.html`，結果多 `structuredContent`；`initialize` 宣告 `resources`，`resources/list`／`read` 回卡片 HTML）。卡片上可「產生匯出計畫 → 確認匯出 → 下載 .htm」，「請 AI 修改」以 `ui/message` 把指示送回對話。單檔、不載入外部資源、明暗主題跟 host；卡片發起的匯出帶 `overwrite:true`。
- **簽章下載連結**（`src/files.mjs`、HTTP 模式）：`GET <path>/files/<draft_id>/<kind>?t=<token>`，HMAC 綁 draft 與 kind、24 小時、本行程金鑰；主機名取 `STRUCMED_PUBLIC_URL` 或請求的 `X-Forwarded-*`／`Host`。
- **匯出紀錄寫回 draft**（維護者修正）：`form_export` 第二段把輸出檔路徑記在 `draft.exported`（不更新 `updated`、不算表單內容，兩邊的 draftHash 都排除），下載連結、`resources/read` 與 `include_content` 都從這裡取檔：表單改名、自訂 `out_dir` 不影響，同名表單拿不到彼此的檔案，連結指向該 draft 最新一次匯出。
- **輸出檔資源**：`form_export` 回應多 `resources` 欄位（`strucmed://export/<draft_id>/<htm|json|manifest>`），host 可用 `resources/read` 取檔、不經模型；`resources/templates/list` 列有樣板。`include_content:true` 改以 `content` 的 `resource` 區塊回傳 .htm，不再放進文字 JSON（整份 .htm 仍會進對話，只在平台既沒有下載入口也不能讀資源時使用）。
- **文件**：README 安裝表加「伺服器端 agent 平台」一列與一節；`mcp/strucmed-mcp/README.md` 加〈HTTP 模式〉與〈MCP App 卡片〉。
- **已知限制**（HTTP 模式）：`.strucmed/`、`output/` 整個行程共用，多人同時透過平台操作會看到彼此的 draft（多租戶隔離是後續工作）；沒有 skill、hooks、subagent，閘門 G3 不存在，`confirm_token` 在結果中可見，agent 可能不經使用者完成 `form_export` 第二段（離線、只寫 output/）；線上寫入 tool 不在 HTTP 模式提供。
- **測試**：`test/http.test.mjs`（設定驗證、離線全流程、通知／批次／parse error、401／403／404／405／415）、`test/cards.test.mjs`（`_meta`、資源、`structuredContent`、兩段式、下載 200／404／405、`STRUCMED_PUBLIC_URL`、改名與自訂 `out_dir`、`resources/read`）。

## 3.6.0（MCP 2.4.0）— 2026-10-26：字典 JSON 說明、補述、FHIR 對應與體系升級

strucmed-skill#63、#64、#65；發佈：strucmed-plugin `88c73dd`（由 main `5939f8d` 產生）。平台端（`strucmed` 的 `DictComment`、comment／memo／promote／demote／alias 端點、`dictSystem` 權限、字典頁與編輯器 UI）已上線（使用者確認）。步驟 0（`tools/v0-harness/dict-json-test.mjs`）已於 2026-10-26 在正式倉儲完成。發佈時：`release-plugin.mjs` ok、200 個檔案、掃描無發現；`npm test` 128 過、1 略過；`claude plugin validate --strict` 通過；自 GitHub `git clone` 確認版本 3.6.0／MCP 2.4.0 與根目錄的 `plugin.json`、`mcp_config.json`、`hooks.json`、`rules/AGENTS.md`。GitHub Release `v3.6.0`（tag 指向 `88c73dd`）。

- **字典說明是 JSON 容器**：新增 `dictcomment.mjs`，與平台同一份規格（`{"v":1,"desc":…,"sys":…,"memo":…,"fhir":[…],"alias_of":…}`，壓縮、`v`／`desc` 在最前面、鍵順序固定、空段省略、整段 ≤ 1800 字）。舊純文字字典整段視為 desc；只有 desc 時維持純文字。
- **新建字典一次寫好說明與補述**：`form_add_control`／`form_update_control` 的 `dictionary.comment`／`dictionary.memo`、`dictionary_create` 的 `comment`／`memo`；`online_dictionary_create`／`batch` 與 `form_export` 的套件用同一個 builder 組 dicComment。沒有說明時回 `W_DICT_NO_DESC`。
- **綁定優先體系字典**：`resolve` 依層級 體系 → 本科 → 次專 → 科部；不同層級同名時綁體系那本（`W_DICT_PREFER_SYSTEM`），只有同一層級同名才 `E_DICT_AMBIGUOUS`；`alias_of` 自動改綁目標（`W_DICT_ALIAS`）。綁到沒有 memo 或科部層級的字典時回 `W_DICT_NO_MEMO`／`W_DICT_DEPT_LEVEL`。
- **搜尋**：`online_dictionary_search`、`dictionary_search` 每筆帶 `level`、`desc`、`sys`、`memo`、`fhir`、`alias_of`、`etag`，體系優先排序，fuzzy 也搜 desc 與 memo。站台未升級時回 `W_SERVER_OLD`，由本機解析。離線 CSV 中 JSON 被逗號斷欄時回 `W_DICT_CSV_JSON_BROKEN`。
- **新工具**：`online_dictionary_memo_set`（補述與 FHIR 對應，If-Match，兩段式＋瀏覽器確認；memo 補充合併；本機先做 FHIR 格式檢查 `E_INVALID_FHIR`／`W_FHIR_TYPE_MISMATCH`；線上已被修改回 `E_CONFLICT` 附目前內容）。
- **體系標記 `sys: { code, by, at }`，升級不改 id**：體系字典管理者在字典頁一鍵升級（寫入標記）或降回科部（移除標記），id 與 dicType 都不變。`level(dicType, deptNo, sysCode)`：帶標記且 `code` 等於登入者體系代碼（deptNo 第 2–3 碼）時是 sys；比對範圍與綁定（`resolve`、`search`）納入同體系他科帶標記的字典，並優先綁定。`memo_set` 寫入時保留標記。**MCP 沒有升級工具**：AI 只在 G1「### 體系升級建議」提出，交付時轉給管理者。開發中曾有的 `online_dictionary_promote_request`、`online_dictionary_promotions` 已移除；舊的 `promote` 段落讀取時保留。
- **依正式倉儲實測（步驟 0）**：倉儲不允許同 id 改 dicType，所以升級改為在說明寫入體系標記（見上）；體系內已有同名字典時由管理者設為別名（`alias_of`）；倉儲是 Oracle Big5／CP950：emoji 被存成「？」，上標「²」被換掉還吃掉後面的字元讓整段 JSON 損毀。新增 `cp950.mjs`（與平台 `DictComment.IsStorable` 同一條規則，共 13,622 字），`dictcomment.checkStorable` 在字典名稱、說明、補述、FHIR 只允許這些字，訊息指出字元、碼位與位置；平台另做寫入後讀回比對。中文 1800 字完整保留，上限維持 1800。
- **flag `dictionaryWrite` 預設改為開**。
- **G3 hook**：涵蓋補述；帶 `draft_id` 時檢查該 draft 的上架計畫核准，單獨使用時交給瀏覽器確認頁。
- **form_validate.stats**：新增 `dict_missing_memo`、`dict_dept_level`。
- **skill 與 agent**：`FormDesignRules.md` 新增〈字典說明、補述與層級〉；`Gates.md` §2 結構表加層級、「待新建字典」加說明與補述欄、新增「### 字典補述」（含 FHIR 與驗證狀態）與「### 體系升級建議」；form-planner／builder／reviewer、publish-form（寫入順序：字典 → 補述 → 範本；體系升級建議交給管理者）、create-form（字典來源以線上為主）、edit-form（建議改綁體系字典、同步 memo）、tune-prompt（欄位描述以 memo 為依據）。
- **測試**：`unit.test.mjs`（JSON 格式、舊文字相容、FHIR 檢查、層級、體系標記與綁定、alias、CSV 斷欄、套件說明）、`online.test.mjs`（假伺服器加字典 JSON、memo 端點與帶標記的他科字典；flag 預設開；沒有升級工具）、`gate.test.mjs`（補述的閘門）。

### 試用回饋修正（M9R，3.5.0 試用 2026-10-26）

- **update 不再改名或下架**（高）：`online_template_update` 的名稱、捷徑、作業別、Info 預設沿用線上值，只有 draft 明確修改過的欄位（`form_import` 參數、`form_update_meta`）才覆寫；plan 新增 `meta`（線上／draft／寫入值並列），`W_META_RENAME`、`W_UNPUBLISH`（會從 HIS 清單消失）、`W_META_CHANGED`、`W_META_KEPT_ONLINE`。第二次呼叫重讀線上：ETag 不同 → `E_CONFLICT`（不開確認頁）；名稱等在取得計畫後被改 → `E_CONFIRM_MISMATCH`。
- **`form_import(for_update:true)`**（高，#7）：要更新同一張範本時名稱可省略或與原表單相同，捷徑／作業別／Info 沿用來源；來源沒有 templateID 時拒絕。
- **update 的差異看得到內容**（高）：新增 `formdiff.mjs`，plan.diff 逐項比對控制項、區塊版面與說明文字、表單 JS、iot（排除編輯器與伺服器每次改寫的欄位），回 `changed_itemids`、`changed_areas`、`js_changed`、`iot_changed`、`summary`；來源是線上套件時另比對 `online_since_source`，線上自來源後被改過回 `W_ONLINE_CHANGED_SINCE_SOURCE`（更新會蓋掉）；完全沒變回 `W_NO_CHANGE`。寫入確認頁把警告、meta、diff 排在前面。
- **update 保留 iot ID**（#9）：PUT 本文的 iot `templateID`／`sheetid` 帶線上 ID、`d_url` 沿用來源，不依賴伺服器補回。
- **區塊標題不顯示**（中，#3）：`form_add_area` 說明寫明 title 不會出現在 HIS 表單；新增 `visible_title`（在文字區塊第一行插入可見標題）；`form_validate` 新增 `W_AREA_NO_VISIBLE_HEADING`；form-planner、form-builder、`LayoutPatterns.md` 同步。
- **`online_template_get(save:true)` 只回摘要**（中，#5）：名稱、捷徑、作業別、rev、區塊與控制項數、JS 字數、存檔路徑；`include_package:true` 才回整包；不存檔且超過 5 萬字元時回 `W_LARGE_RESPONSE`。
- **runtime 預覽**（中，#4）：實查編輯器匯出的 `.htm` 只是 `TempHtml.html` 外殼加 `<base href=站台>`，引擎（`js/TempHtml.js`）與函式庫都向站台載入，離線預覽會封鎖，不能代替平台 `web/` 副本；README、verify-runtime、`form_preview` 訊息寫明。
- **巨集腳本可先留空**（低，#6）：`form_add_control` 的 action／action2 可不帶 `action_script`，`form_validate` 回 `E_ACTION_EMPTY` 直到補上；form-builder 不再放佔位 `1`。
- **文件與實作一致**（低，#8）：update 允許的來源寫明為「derivedFrom.templateID＝線上 ID」，包含 iot 帶線上 ID 的外部 `.htm`；edit-form、publish-form、`PublishWorkflow.md` 同步。
- **`formula_check` 種類提示**（低，#10）：`kind=prompt` 的內容以 `LLMQUERY(` 開頭時回 `W_KIND_MISMATCH`（請用 `kind=macro`），不再報 `W_LLM_NOT_AWAITED`。
- **`online_me` 科部空白**（低，#11）：回 `W_NO_DEPT`，說明科部取自登入時填的科部代碼（不是由 HIS 帳號推得）與處理方式。
- **小地方**（低，#12）：院外站台的 `W_LLM_WHITELIST_STALE` 標成「院外預期」（`expected: true`）；`report-issue.mjs` 在非 git 目錄不再印 `fatal: not a git repository`；G3 hook 的未核准訊息補「用 AskUserQuestion 取得核准，不要自己標 Approved」。
- **測試**：新增 `trial-feedback.test.mjs`（for_update、formdiff、可見標題、空白巨集、kind 提示）；`online.test.mjs` 加 update 的 meta 沿用／`W_UNPUBLISH`／`W_META_RENAME`／重讀線上、`W_ONLINE_CHANGED_SINCE_SOURCE`、template_get 摘要、`W_NO_DEPT`。

## 3.5.0（MCP 2.3.0）— 2026-10-26：Antigravity plugin

strucmed-skill#55；發佈：strucmed-plugin `ee5bed5`（由 main `19dc40f` 產生）。發佈時：`release-plugin.mjs` ok、196 個檔案、掃描無發現；`npm test` 104 過、1 略過；`claude plugin validate --strict` 未執行（發佈機器沒有 `claude` 指令）；自 GitHub `git clone` 確認根目錄有 `plugin.json`、`mcp_config.json`、`hooks.json`、`rules/AGENTS.md`。MCP 程式不變。

文件更新（版本不變）：strucmed-skill#57 的 README 安裝說明（依工具分節，每個工具都有「用 prompt 安裝」與「自己用指令安裝」）與案例文件的登入說法，另於 strucmed-plugin `f83e0ab`（由 main `5c87f2f` 產生）發佈；`release-plugin.mjs` ok、3 個檔案有變動、掃描無發現；`npm test` 104 過、1 略過。

文件更新（版本不變）：strucmed-skill#59 在 README「第一次使用」加入〈範例：一段 prompt 做出 MMSE／CDR 語音訪談表單〉，另於 strucmed-plugin `baaaceb`（由 main `077f72f` 產生）發佈；`release-plugin.mjs` ok、2 個檔案有變動、掃描無發現；`npm test` 104 過、1 略過。

文件更新（版本不變）：strucmed-skill#61 在 README「安裝」新增〈更新（已經裝過的人）〉（各工具的更新 prompt、指令與確認方式；Antigravity 以前用複製方式安裝時的處理），另於 strucmed-plugin `ce9a2fd`（由 main `f4b6989` 產生）發佈；`release-plugin.mjs` ok、2 個檔案有變動、掃描無發現；`npm test` 104 過、1 略過。

- **Antigravity plugin**：本 repo 根目錄新增 `plugin.json`、`mcp_config.json`、`hooks.json`（Antigravity 格式）、`rules/AGENTS.md`，整個 repo 同時是 Antigravity plugin。安裝：`git clone https://github.com/kunjulin/strucmed-plugin.git ~/.gemini/config/plugins/strucmed`；更新：`git pull`。skills、MCP 與 G3 hook 一起載入。
- **不需要另外安裝 Node.js**：MCP 以 Antigravity 內建的 `agy-node`（Node 24）執行，cwd 是 plugin 資料夾、路徑用相對路徑；hook 以 sh 依序找 `agy-node`、`~/Library/Application Support/Antigravity/bin/agy-node`、`node`，都找不到就阻擋（只支援 macOS／Linux）。
- **規則**：`rules/AGENTS.md` 告訴 Antigravity 的 agent：不得替使用者操作寫入確認頁、`${CLAUDE_PLUGIN_ROOT}` 是 plugin 根目錄、沒有 AskUserQuestion／Task 時改在對話中詢問並依序執行、伺服器名稱是 `strucmed_strucmed`。
- **Antigravity 版 G3 hook**：找不到設定的工作目錄時，改用 MCP 的預設 `~/Documents/StrucMed`（存在才用）；plugin 的 MCP 沒有 `STRUCMED_WORKSPACE`，用的就是這裡。
- **README**：Antigravity 一節改以 plugin 安裝為主，原本的全域 `mcp_config.json` 做法改為「手動設定」；網頁預覽在 plugin 安裝時把平台 `web/` 副本放在 `~/Documents/StrucMed/repo/strucmed/web`。
- **實測**（Antigravity 2.0 app 2.26.0，發佈版內容複製到 `~/.gemini/config/plugins/strucmed`）：Plugins 列出 StrucMed（Skills 9、MCP、Hooks）；MCP 以 `agy-node` 從 plugin 資料夾啟動；`form_search` 成功；未核准的上架計畫下，`online_template_create` 第二次呼叫被 hook 擋下。發現：對話開始時才啟動 MCP，第一次呼叫可能回「not enabled」；伺服器名稱帶 plugin 前綴。
- **測試**：`test/host.test.mjs` 新增 Antigravity manifest 一項（版本同步、相對路徑存在、hook 指令）；`test/gate.test.mjs` 新增預設工作目錄一項。

## 3.4.0（MCP 2.3.0）— 2026-10-26：線上寫入改由瀏覽器確認頁把關

strucmed-skill#53；發佈：strucmed-plugin `4bccc33`（由 main `804d11f` 產生）。發佈時：`release-plugin.mjs` ok、192 個檔案、掃描無發現；`npm test` 102 過、1 略過；`claude plugin validate --strict` 未執行（發佈機器沒有 `claude` 指令）。

原本「核准」靠 AI 遵守流程：對話中問使用者，再由 AI 自己執行 `verify-plan.mjs prepare` 寫核准紀錄，MCP 的 `confirm_token` 也是 AI 第一次呼叫拿到、第二次帶回。Claude Code 有 skill、結構化提問與 hooks 把關；Antigravity 不載入 skill、Turbo 模式下 tool 不跳核准框，Codex 的 hooks 要先信任，都沒有辦法確保「是人按的同意」。

- **瀏覽器寫入確認頁**（新增 `src/approve.mjs`）：`online_template_create`／`update`、`online_dictionary_create`／`batch`、`online_me_notes_set` 的第二次呼叫，在 127.0.0.1 開一頁列出第一次呼叫時的 plan，使用者按「確認寫入」才寫入。做法同 `online_login`：還沒按時回 `pending`（附 `approve_url`），帶同一個 `confirm_token` 再呼叫一次接著等；按取消回 `E_REJECTED`；10 分鐘內未確認、MCP 重啟或確認已用過，都要重新取得計畫。沒有任何略過確認的開關。
- **確認頁的防護**：只聽 127.0.0.1；網址含一次性 nonce；POST 檢查 Host（防 DNS rebinding）與 Origin（防跨站送出）；plan 內容一律跳脫，回應帶 `Content-Security-Policy: default-src 'none'` 與 `X-Frame-Options: DENY`；不載入外部資源。
- **Antigravity 版 G3 hook**：沒有上架計畫檔（或找不到工作目錄）時改回 `ask`，交給確認頁把關；有計畫檔但未核准、核准後被改過或檢查出錯，仍然阻擋。Claude Code／Copilot／Codex 的 hook 不變：skill 流程照舊寫計畫與 sidecar，再加上確認頁。
- **文件**：publish-form、build-form-app、`PublishWorkflow.md`、`SecurityInvariants.md`、MCP README 與 README 的 Antigravity 一節說明確認頁；agent 不得替使用者確認或操作確認頁。
- **測試**：`test/online.test.mjs` 既有寫入測試改為經確認頁；新增確認頁流程（pending、同頁續等、錯 nonce、Host、Origin、確認一次、取消）；新增 `test/approve.test.mjs`（跳脫與 CSP、計畫須先記下且綁動作）；`test/gate.test.mjs` 更新 Antigravity hook 行為。
- **實測（Antigravity 2.0 app 2.26.0，院外站台）**：Turbo 模式下，以 BMI 測試表單（無捷徑、保存不上架）新建到個人資料夾 `usr`。第一次呼叫取得 plan、未寫入；第二次呼叫開出確認頁，使用者按「確認寫入」後同一次呼叫完成（約 25 秒），回 `template_id`、rev 1；`online_template_get` 取回名稱與 3 個控制項（含 BMI 公式）與 draft 一致。Antigravity 版 G3 hook 在沒有計畫檔時回 ask、交給確認頁，未擋下。取回時套件的 `template.rev` 是 0、新建回應是 1，兩者差異未查證。
- **未實測**：Claude Code、Codex 在真實站台經確認頁上架。

## 3.3.2（MCP 2.2.1）— 2026-10-26：formula_check 試算與 HIS runtime 一致

strucmed-skill#51（README 的 Antigravity 2.0 與網頁預覽：#50）；發佈：strucmed-plugin `c42120d`（由 main `d584712` 產生）。發佈時：`release-plugin.mjs` ok、190 個檔案、掃描無發現；`npm test` 99 過、1 略過；`claude plugin validate --strict` 未執行（發佈機器沒有 `claude` 指令）。

Antigravity 2.0 app 實測 BMI 時發現：`formula_check` 試算身高 160、體重 80 得到 31.3（判定符合），HIS runtime 預覽實際顯示 31.2。原因是離線試算的進位先補了浮點誤差（`+1e-9`），Calx 沒有；80 ÷ 1.6² 在瀏覽器裡是 31.249999…。

- **進位函數照 Calx 2.2.8**：`ROUND`＝`Math.round(x×10^n)/10^n`；`ROUNDUP`／`ROUNDDOWN`／`TRUNC` 以絕對值 ceil／floor 再乘回正負號；都不補浮點誤差。因此 `ROUND(-2.5, 0)` 是 -2（原本照 Excel 算 -3）、`ROUND(1.005, 2)` 是 1。
- **`MOD` 照 Calx**：`|a % b|`，正負號跟除數（`MOD(-7, 3)` 是 1，原本照 Excel 算 2）。
- **少了位數**：`ROUND`／`ROUNDUP`／`ROUNDDOWN` 沒寫第二個參數時，Calx 會算出 NaN；試算改回報「少了小數位數參數」，不再當成 0 位。`TRUNC` 仍預設 0 位（Calx 相同）。
- **錯誤訊息**：`E_FORMULA_SAMPLE_MISMATCH` 只差最後一位時，說明是 runtime 的浮點進位、表單會顯示試算值，而不是叫人檢查參照。`Gates.md` 補上同樣的處理方式。
- **驗證**：以 `jquery-calx-2.2.8 min.js` 的函數原文對照 17 組（含負數、.5 邊界、MOD 正負組合）全數相同；BMI 160／80 在 runtime 預覽實測顯示 31.2，與試算一致。`test/formula-explain.test.mjs` 新增 1 項並修正原本照 Excel 寫的 `ROUND(-2.5, 0)`。

## 3.3.1（MCP 2.2.0）— 2026-10-26：Antigravity 版閘門 G3

strucmed-skill#48；發佈：strucmed-plugin `c57cdb3`（由 main `1a8fd0c` 產生）。發佈時：`release-plugin.mjs` ok、190 個檔案、掃描無發現；`npm test` 98 過、1 略過；`claude plugin validate --strict` 未執行（發佈機器沒有 `claude` 指令）。MCP 程式不變。

- **Antigravity 版 G3 hook**：新增 `hooks/antigravity/validate-gate.js`（PreToolUse，matcher `call_mcp_tool`）。從 `toolCall.args.ToolName`／`Arguments` 判斷上架類 tool 的第二段呼叫，沒有核准過的上架計畫就在 stdout 回 `{"decision":"deny"}`；其餘回 `ask`，照 Antigravity 原本的核准流程，不替使用者核准。hook 的 cwd 是 `hooks.json` 所在目錄，工作目錄改從 `STRUCMED_WORKSPACE` 環境變數或 `mcp_config.json` 裡 strucmed 伺服器的 `STRUCMED_WORKSPACE` 取得，都找不到就阻擋。輸入無法解析或檢查出錯一律阻擋。
- **共用檢查**：G3 的核准檢查抽到 `hooks/gate-check.js`，`hooks/validate-gate.js`（Claude Code、Copilot CLI、Codex）與 Antigravity 版共用；Claude 版的行為與輸出不變。
- **實測**：Antigravity IDE 2.5.5，站台指向本機不存在的位址：沒有計畫的 draft 帶 `confirm_token` 呼叫 `online_template_create` 被擋下（「Tool call denied by pre-tool hook」）；已核准的計畫回 `ask`，Antigravity 照常跳出核准框。
- **文件**：README 的 Antigravity 一節加上安裝 hook 的步驟 4；`Gates.md` 的雜湊說明改指 `gate-check.js`。發佈用的 `tools/release/overrides/README.md` 補上 Antigravity 的支援表列與整節（strucmed-skill#47 只改了開發用 README，發佈版沒有）。
- **測試**：新增 `test/gate.test.mjs`（5 項，含與 Antigravity 實際送出內容同形的輸入）。

## 3.3.0（MCP 2.2.0）— 2026-10-26：計算式試算、閘門註解不再顯示

strucmed-skill#45；發佈：strucmed-plugin `27ada5d`（由 main `7302d92` 產生）。發佈時：`release-plugin.mjs` ok、187 個檔案、掃描無發現；`npm test` 93 過、1 略過；`claude plugin validate --strict` 通過。

Codex app 實測（BMI 測試表單）的兩個問題：BMI 公式的身高、體重參照對調，`formula_check` 只檢查語法沒有抓到；閘門的 `<!-- gate: … -->` 在 Codex 顯示成文字。

- **`formula_check` 標籤化公式**：帶 `draft_id` 時多回傳 `labeled`（`A<itemid>` 換成欄位名稱，例如 `ROUND([體重(kg)] / (([身高(cm)] / 100) * ([身高(cm)] / 100)), 1)`）與 `ref_labels`。欄位名稱取控制項前最近的說明文字（固定表格的說明格、動態表格的欄標題；沒有時用字典名稱）。
- **`formula_check` 試算**：`kind: formula` 可帶 `samples: [{ values, expect }]` 實際計算；結果與 `expect` 不符回 `E_FORMULA_SAMPLE_MISMATCH`（error）。新模組 `src/formula-explain.mjs` 以既有的 Calx 詞法分析加上計算，運算子優先順序依 Calx 2.2.8 文法；支援四則、`^`、`%`、比較、`IF`／`AND`／`OR`／`NOT`、`ROUND`／`ROUNDUP`／`ROUNDDOWN`／`TRUNC`／`INT`／`ABS`／`SQRT`／`POWER`／`MOD`、`SUM`／`AVERAGE`／`MIN`／`MAX`（含同欄範圍）、`CONCATENATE`。不支援的函數或寫法回 `reason`（無法離線試算），不猜；不需要 runtime 副本。
- **計畫與審查**：`Gates.md` §2 的「計算式與巨集」表新增「白話（欄位名稱）」與「試算例」欄（planner 依臨床定義手算，有 IF 時每個分支一例）；form-reviewer 以 `samples` 實際計算並對照 `labeled` 與白話，不符列入必須修正；G2 列出每條計算式的欄位名稱版與試算結果；沒有 runtime 時以離線試算為準。
- **閘門註解**：`<!-- gate: … -->` 只寫在計畫檔，對話中不再輸出（`Gates.md` §1、create-form 呈現 G1 時略去該行）。沒有程式讀取這個註解，Claude Code 的行為不變。
- **測試**：新增 `test/formula-explain.test.mjs`（5 項）。

## 3.2.1（MCP 2.1.1）— 2026-10-26：Codex app 工作目錄

strucmed-skill#43；發佈：strucmed-plugin `0911993`（由 main `538dc48` 產生）。發佈時：`release-plugin.mjs` ok、185 個檔案、掃描無發現；`npm test` 88 過、1 略過；`claude plugin validate --strict` 通過。

- **工作目錄不再落在 plugin 快取**：Codex app 實測（Windows）時，草稿與匯出檔寫進了 Codex 的 plugin 快取資料夾，使用者找不到，且更新 plugin 時會被清掉。`store.mjs` 在 cwd 是 plugin 目錄、又沒有可用的 `PWD`（未設定、不存在、就是 plugin 目錄，或是磁碟根目錄）時，改用 `~/Documents/StrucMed`（沒有 Documents 時用 `~/StrucMed`）。`STRUCMED_WORKSPACE` 仍最優先；Claude Code 不受影響。Copilot CLI 在 Windows 也一樣受惠。
- **`form_export` 回傳 `workspace`**：計畫與結果都帶工作目錄的完整路徑，agent 可以直接告訴使用者檔案在哪。
- **文件**：README「支援的工具」改為 Codex（CLI、app），記錄 app 實測結果（安裝、瀏覽器登入、建表單與匯出可用；hooks 需核准；runtime 預覽需 `STRUCMED_RUNTIME_WEB`）。
- **測試**：`host.test.mjs` 的工作目錄測試改為「永遠不是 plugin 目錄」，涵蓋沒有 PWD、PWD 不存在、PWD 是 plugin 目錄、PWD 是磁碟根目錄。

## 3.2.0（MCP 2.1.0）— 2026-10-26：Codex 一行安裝

strucmed-skill#41；發佈：strucmed-plugin `2b1c88a`（由 main `afefc70` 產生）。發佈時：`release-plugin.mjs` ok、185 個檔案、掃描無發現；`npm test` 88 過、1 略過；`claude plugin validate --strict` 通過。

- **Codex manifest**：新增 `.codex-plugin/plugin.json`（skills、hooks、MCP）。Codex CLI 直接讀既有的 `.claude-plugin/marketplace.json`，所以 `codex plugin marketplace add kunjulin/strucmed-plugin` → `codex plugin add strucmed@strucmed-marketplace` 即可安裝，不必再手動連結 skills 與編輯 `config.toml`。
  - Codex 不展開 `${CLAUDE_PLUGIN_ROOT}`：MCP 以 `cwd: "."`（plugin 根目錄）與相對路徑啟動；工作目錄沿用 Copilot 的 `PWD` 機制，Windows PowerShell 需先設 `STRUCMED_WORKSPACE`。
  - `tool_timeout_sec` 180 秒：Codex 預設 60 秒，短於 `online_login` 的 120 秒等待。
  - 只轉傳環境變數名稱（`env_vars`），token 不寫進設定檔。
  - hooks 與 Claude Code 共用 `hooks/hooks.json`（Codex 會設定 `PLUGIN_ROOT`／`CLAUDE_PLUGIN_ROOT`）；需使用者在 `/hooks` 信任後才執行。G3 在 Codex 的阻擋行為尚未實測，上架仍建議回 Claude Code。
- **skills**：用到 `${CLAUDE_PLUGIN_ROOT}` 的 6 個 skill 加註：不展開這個變數的工具改用 `skills/` 的上一層。
- **文件**：README 與公開版 README 的 Codex 段落改為市集安裝；「支援的工具」表更新；docs/13 G3 移進 MCP 的說明同步。
- **測試**：`host.test.mjs` 新增 Codex manifest 檢查（版本與 `.claude-plugin` 一致、路徑在 plugin 根目錄內、不含 `${…}`、逾時大於登入等待）。共 89 項：88 過、1 略過。
- 實測：Codex CLI 0.164.0 以本機資料夾市集安裝成功（`codex plugin list` 3.2.0、`codex mcp get strucmed` 設定正確、`codex debug prompt-input` 列出 9 個 `strucmed:*` skill）；以 Codex 的環境變數啟動 MCP，工作目錄取自 `PWD`。對話中的登入與 hooks 待實機驗收。

## 3.1.0（MCP 2.1.0）— 2026-10-25：院外站台內建

strucmed-skill#37；發佈：strucmed-plugin `b0d54db`（由 main `ff2c0ee` 產生）。發佈時：`release-plugin.mjs` ok、184 個檔案、掃描無發現；`npm test` 87 過、1 略過；`claude plugin validate --strict` 通過。發佈前確認 LVAIW 與 cgmh.ddns.net 兩站的 `api/v2/auth/authorize` 皆存在。

- **院外站台不再需要設定**：`src/site.mjs` 內建 `DEFAULT_EXTERNAL_URL = https://cgmh.ddns.net`（已公開的院外入口；登入仍需 HIS 帳密）。院內連不到時自動改用院外站台，`/plugin configure` 的「院外站台網址」改為覆寫用：留空＝預設、填網址＝覆寫（必須 https）、`none`／`off`／`0`／`false`＝不探測院外。
- **訊息**：`E_ONLINE_DISABLED` 的原因與 `check-env.mjs` 的站台檢查不再說「未設定院外站台網址」，改說「院外站台已停用或網址無效」。
- **發佈掃描**：`tools/release/release.config.json` 移除 `ddns` 禁用字樣；公開版 README（`tools/release/overrides/README.md`）同步寫入預設網址。
- **文件**：README、MCP README、docs/10 §十二、docs/11、connect-strucmed skill。
- **測試**：`site.test.mjs` 改為以 `STRUCMED_EXTERNAL_URL=none` 驗證停用，新增預設值／覆寫／停用的單元測試。
- 與 3.0.0 相同，需先部署含 `api/v2/auth/authorize` 的平台（院內與院外兩站）才能登入。

## 3.0.0（MCP 2.0.0）— 2026-10-25：瀏覽器登入

strucmed-skill#36；發佈：strucmed-plugin `0ebbf6d`（由 main `0b25c26` 產生）。發佈時：`release-plugin.mjs` ok、184 個檔案、掃描無發現；`npm test` 86 過、1 略過；`claude plugin validate --strict` 通過。平台 kunjulin/strucmed#127 已於同日部署 LVAIW 與院外站。

docs/13 第 2 期的 MCP 端。HIS 密碼改在 strucmed 站台的登入頁輸入，plugin 與 AI 工具都拿不到。

- **`online_login` 改走瀏覽器**：OAuth 2.0 授權碼 + PKCE（S256），在 `127.0.0.1` 隨機 port 等待回呼，以系統瀏覽器開啟站台登入頁（不經 shell）。
  - 最多等約 2 分鐘。還沒完成時回 `pending` 與 `authorize_url`，再呼叫一次會接著等同一個登入。
  - 已登入時直接回目前狀態。
  - `state` 不符的回呼一律忽略；使用者在登入頁按「拒絕」時回 `E_AUTH`。
- **token**：只存在 MCP 記憶體。access token 30 分鐘，過期時以 refresh token 換新，站台每次都會輪替 refresh token；同一次登入最長 8 小時。`online_logout` 與 MCP 結束時呼叫 `auth/revoke` 作廢登入。
- **移除帳密**：`/plugin configure` 的「院內 HIS 帳號／密碼」欄位，以及環境變數 `STRUCMED_USER`、`STRUCMED_PASS` 都已移除。密碼錯誤後要重新設定的流程不再需要；HIS 密碼變更後，直接在登入頁輸入新密碼。
- **站台偵測**：不再以「有沒有帳密」決定是否連線；啟動時一律探測 `api/health`（不帶憑證），`STRUCMED_SITE=offline` 可完全不連線。
- **多工具**：Copilot CLI 與 Codex 不需要 `userConfig` 也能登入線上（未實測）。Codex 沒有 hooks，上架仍建議回 Claude Code，直到 G3 關卡移進 MCP。
- **hooks**：`auth-reminder` 改為在登入未完成時提示使用者到瀏覽器完成，不再提示重新設定密碼；`prompt-reminder` 同步修改。
- **新增環境變數**：`STRUCMED_NO_BROWSER=1`（不自動開啟瀏覽器）、`STRUCMED_LOGIN_WAIT_MS`。
- **文件**：README 與公開版 README、MCP README、docs/11、docs/13、SecurityInvariants 第 1 條、connect-strucmed skill。
- **測試**：新增 `test/fake-login.mjs`（假登入頁立即導回）。`online.test.mjs` 與 `site.test.mjs` 改為瀏覽器登入，涵蓋：
  - 授權請求參數（S256、本機回呼）
  - 授權碼兌換的請求內容
  - 偽造的 `state` 會被忽略
  - 在登入頁按「拒絕」
  - 登出時 revoke
  - 不需帳密也能偵測站台

  共 87 項：86 過、1 略過。

## 2.6.0（MCP 1.10.0）— 2026-10-25：移除病人紀錄 tool

strucmed-skill#35；發佈：strucmed-plugin `e4ea991`。

- 平台權限白名單（kunjulin/strucmed#124）上線後，`strucmed-mcp` 的 token 呼叫病人紀錄 API 一律 403，所以移除 `online_records_query`、`online_records_save`。伺服器指示改為「沒有查詢或存檔病人紀錄的 tool，請在編輯器或 HIS 操作」。
- hooks：`log-write` 的 matcher 去掉 `records_save`；`prompt-reminder` 改為說明 plugin 不提供病人資料。
- 文件：docs/11、MCP README、README、SecurityInvariants 第 2、3 條、docs/13。
- 發佈時：掃描無發現；`npm test` 87 過、1 略過；`claude plugin validate --strict` 通過。

## 2.5.0（MCP 1.9.0）— 2026-10-25：多工具支援、`online_login` 帶 `clientId`

strucmed-skill#32；發佈：strucmed-plugin `84a457b`。

- **權限白名單**：`online_login` 一律帶 `clientId: "strucmed-mcp"`。配合平台 kunjulin/strucmed#124，token 只能使用範本、字典與自己的 struNote 清單。
- **多工具**：README 新增「支援的工具」表（Claude Code 完整；Copilot CLI、Codex 實驗性；其他 MCP client 只有 tool；ChatGPT 不支援），並附各工具的安裝步驟。
- **Copilot CLI 相容**：
  - hooks 以 `PLUGIN_ROOT`／`CLAUDE_PLUGIN_ROOT` 定位腳本，matcher 涵蓋兩邊的 tool 命名，也支援 Copilot 的回應格式。
  - MCP 的 cwd 是 plugin 根目錄時，改用 `PWD` 當工作區；未展開的 `${…}` 視為未設定。
- **docs/13**：MCP 瀏覽器登入與院外 MFA 設計（草案）。
- 發佈時：掃描無發現；`npm test` 89 過、1 略過；`claude plugin validate --strict` 通過。

## 更早的版本

| 版本 | 日期 | 內容 |
|---|---|---|
| 2.4.0 | 2026-10-23 | 發佈流程 `tools/release/`，第一次發佈到 strucmed-plugin（#34，strucmed-plugin `6703dc6`） |
| 2.3.0（MCP 1.8.0） | 2026-10-23 | 站台自動判斷院內／院外；plugin 設定只需 HIS 帳密；密碼錯誤時提示重新設定（#31） |
| 2.2.1（MCP 1.7.1） | 2026-10-23 | 版面樣板 LayoutPatterns、reviewer L1～L10 版面檢查（#29） |
| 2.2.0（MCP 1.7.0） | 2026-10-23 | 提示詞樣板、巨集工作流配方、prompt lint 與 tune-prompt skill（#28） |
| 2.1.0（MCP 1.6.0） | 2026-10-22 | 憑證改由 `/plugin configure` 填寫（`userConfig`）（#23） |
| 2.0.0（MCP 1.6.0） | 2026-10-22 | plugin 化完成：Phase 1～5（skills、agents、閘門 G1～G4、經 API 上架、LlmGateway、表單 APP 產生器、安全提醒 hook）（#21） |

2.0.0 之前是 plugin 化以前的開發階段（v0.1→v1、P0～P3e），不另列。
