# 巨集工作流配方（批次多函數、生成式 AI、語音、倉儲帶入）

> 由 `form-planner`、`form-reviewer`、`create-form`、`edit-form`、`tune-prompt` 載入。依據：GitBook「巨集按鈕控制項」「函數(巨集專用)」「倉儲巨集函數」「語音轉錄函數」與平台 runtime 實測。語法陷阱在 `FormulaMacroRules.md`，prompt 寫法在 `PromptPatterns.md`。
> GitBook 原「批次多函數指令執行」頁已搬走，規則以「巨集按鈕控制項」頁與 `TempHtml.js` 實測為準。

## 1. 執行模型（設計前先記住）

| 規則 | 內容 |
|---|---|
| 步驟 | `action_script` 以**最外層逗號**分隔，依序執行；引號（`"` 或 `'`）內的逗號與括號不算（平台 20261124b 起；HIS 端還是舊版時 `W_MACRO_SPLIT_NEEDS_DEPLOY`）；字串內的 `\"` 不算跳脫（`E_MACRO_SPLIT`） |
| 等待 | `LLMQUERY`、`LLMvision`、`LLMATTACH`、`ATTACHTRANSCRIBE`、`VOICETOTEXT` 是非同步步驟，**大小寫完全相同且在步驟開頭**時 runtime 才會等它完成再做下一步 |
| 中止 | 任一步驟出錯就中止整個序列並顯示錯誤；之前已寫入的欄位不會回復 |
| 結果 | 最後一個一般運算式的結果寫入 `action_id`（0 或空白＝不回傳）；要寫多個欄位用 `MACRO(id, 運算式)` 或 `SETVALUEBYID(id, 值)` |
| 觸發 | 點按鈕；`textbox` 的 `fur_action_id`（輸入後觸發）；`action_name` 留空＝隱藏按鈕，只能被前者觸發 |
| 條件 | 外層 `IF` 擋不住 LLMQUERY（每次都執行、不等待）；條件寫進 prompt |
| 讀取 | 步驟內用 `A<itemid>` 讀欄位，被讀的欄位要勾「參與計算」；`MACRO` 會把換行與連續空白壓成一個空白 |
| 寫入目標 | `LLMQUERY`、`LLMvision`、`LLMATTACH`、`VOICETOTEXT`、`MACRO`、`SETVALUEBYID` 的第一個參數寫 **itemid 數字**（`LLMQUERY(10, …)`），不是 `A10`：runtime 會先求值，`A10` 得到欄位 #10 的內容，回覆寫不到（`E_MACRO_TARGET_REF`）。`form_build` 的 `{C3}` 在這個位置自動換成數字 |
| 按鈕互叫 | 沒有讓一顆按鈕執行另一顆按鈕的函數（`fur_action_id` 只在使用者輸入 textbox 時觸發）；兩顆按鈕要共用步驟只能各寫一份，3 步以上相同時 `W_MACRO_DUPLICATE_STEPS` 提醒兩邊同步 |
| 不能寫入 | 動態表格（`table1`／`table2`）內的欄位：每列共用 itemid，會一次改到所有列（`E_MACRO_TARGET_TABLE`） |
| 禁用 | `OPENURL`、`SAVEDOC`、`SETIOTHEADER`、`S_USERID`、`S_DEPTNO`（`E_FORBIDDEN_FUNCTION`）；需要時匯入後由人工在編輯器加並審查。`CUSTOMFUNC` 只放行本 draft `lookup` 片段定義的 `sm_<name>`（flag `formScript`；`ScriptAddonRules.md`）。`OPENPANEL` 只在 flag `embedArea` 開啟時放行（R10），關閉時同樣 `E_FORBIDDEN_FUNCTION` |

## 2. 規劃時要問使用者的三件事

1. **觸發**：按鈕點一下？輸入某欄位後自動？開表單時就帶入（那是 HIS 參照 label，不是巨集）？
2. **輸入來源**：哪些欄位、HIS 哪些資料（天數）、要不要影像或錄音。
3. **輸出**：寫到哪個欄位、一個還是多個、是否要帶回 HIS 文字（textarea 綁字典 `tohis`）。

答案決定配方，再把每一步寫進計畫的「### 計算式與巨集」表（`Gates.md` §2）：一列一個步驟，`類型` 寫 `action 步驟 n：LLMQUERY`，`寫入` 寫目標 `C*`。

## 3. 配方

模型：配方一律用 `nemotron35`（整理、摘要、擷取、長文件）與 `tnemotron35`（推理；固定格式 `tnemotron35-low`）。**前提是站台經院內 LlmGateway**（`W_LLM_MODEL_GATEWAY_ONLY`；沒有 Gateway 時不送出），計畫的 AI 資料流要寫明。沒寫模型時用預設 `gemma4_31b`（同樣只經 Gateway）。停用模型：Qwen 系列、`llama3.1:8b`、`gemma3`、`gemma3_12b`，醫科 2026-12-27 停止服務，不得寫進新的或改到的巨集（`E_LLM_MODEL_SUNSET`，`ModelWhitelist.md` §5）。院外站台忽略模型代號，改用使用者選的院外模型（`ModelWhitelist.md` §6）。

每個配方：觸發 → 步驟 → 需要的控制項 → 注意。`<id>` 一律以計畫的 `C*` 表示，建置後由 builder 換成 itemid：步驟第一個參數的 `<C_out>` 是**寫入目標，換成數字**（`form_build` 寫 `{C_out}` 會自動換成數字）；`A<C_src>` 是讀取欄位內容，換成 `A<itemid>`（`form_build` 寫 `{C_src}`）。

### R1 一鍵病歷摘要（HIS 資料 → LLM）
- 觸發：按鈕「整理病歷」。
- 控制項：`C_src` label `format=hisquery`（例 `OPDDATA.InDays(180).GetLatestString()`，開表單時帶入，勾參與計算）；`C_out` textarea。
- 步驟：
  ```
  LLMQUERY(<C_out>, IF(LEN(A<C_src>) < 10, "not available", CONCATENATE("…摘要 prompt…", A<C_src>)), "nemotron35")
  ```
- 注意：HIS 參照用 label 在開表單時帶入最穩；`HISQUERY("id,查詢")` 當巨集步驟後接 LLMQUERY 是否等待**未經實測**，不要依賴。`W_PATIENT_DATA_READ` 與 `W_AI_DATAFLOW` 必列。

### R2 摘要 → 臨床問題（兩段 LLM 接力）
- 觸發：同一顆按鈕。
- 控制項：`C_src`（同 R1）、`C_sum` textarea、`C_q` textarea。
- 步驟：
  ```
  LLMQUERY(<C_sum>, IF(LEN(A<C_src>) < 10, "not available", CONCATENATE("…摘要…", A<C_src>)), "nemotron35"),
  LLMQUERY(<C_q>, IF(LEN(A<C_sum>) < 10, "not available", CONCATENATE("…依摘要列問題與鑑別…", A<C_sum>)), "tnemotron35")
  ```
- 注意：第二步讀第一步的欄位，所以 `C_sum` 要勾參與計算；兩步都要防呆。第二步要每次輸出一致（固定格式）改 `"tnemotron35-low"`。

### R3 影像／圖表 → 文字（LLMvision → LLMQUERY）
- 觸發：按鈕「讀取報告影像」；影像由使用者在 HIS 端選取。
- 控制項：`C_desc` textarea（LLMvision 目標**必須是 textarea**）、`C_out` textarea。
- 步驟：
  ```
  LLMvision(<C_desc>, "只描述影像內容，表格逐列轉錄，看不清用 ? 代替，不要推測，不要下診斷", "gemma4_31b"),
  LLMQUERY(<C_out>, IF(LEN(A<C_desc>) < 10, "not available", CONCATENATE("…整理成格式…", A<C_desc>)), "nemotron35")
  ```
- 注意：LLMvision 只能用 `gemma4_31b`（預設）、`nemotron35`、`medgemma`，其餘名稱會改用預設；一次請求上限 8 MiB 而且不縮圖，原始檔約 6 MB 以上的影像會被拒絕；一次看多張影像、讀影像上的文字建議 `nemotron35`（`gemma4_31b`、`nemotron35` 都只經 Gateway，沒有 Gateway 時不送出，只剩 `medgemma` 能用）；沒有第二步時 lint 出 `W_VISION_NO_FOLLOWUP`（只要描述可忽略）。

### R4 口述 → 紀錄（VOICETOTEXT → LLMQUERY）
- 觸發：按鈕「口述」；按下即錄音，結束後寫入逐字稿欄位再接 LLM。
- 控制項：`C_raw` textarea（逐字稿）、`C_note` textarea（整理後，綁字典 `tohis` 才回 HIS）。
- 步驟：
  ```
  VOICETOTEXT(<C_raw>, 'ASUS'),
  LLMQUERY(<C_note>, IF(LEN(A<C_raw>) < 10, "not available", CONCATENATE("…整理口述…", A<C_raw>)), "nemotron35")
  ```
- 注意：服務只能 `'ASUS'`（其餘 `E_ASR_PROVIDER`；院內 QWEN 語音服務已於 2026-10 底下架，`'QWEN'` 不再接受）；院外站台改走使用者選的院外語音服務（OpenAI、Groq）；同時只能開一個錄音視窗；音量太小會被判為結束；逐字稿欄位保留給使用者核對。

### R5 輸入後自動判讀（fur_action_id → 隱藏按鈕）
- 觸發：使用者在 `C_in` textbox 輸入完成。
- 控制項：`C_in` textbox，`fur_action_id` 指向 `C_btn`；`C_btn` action，`action_name` 留空（隱藏）、`action_id` = `C_res`；`C_res` label 或 textbox。
- 步驟：
  ```
  IF(VALUE(A<C_in>) >= 4, "高風險", "低風險")
  ```
- 注意：只有一般運算式，結果走 `action_id`；要寫多欄改 R6。不要在這裡放 LLMQUERY，每次輸入都會呼叫一次。

### R6 一鍵回填多欄位（MACRO／SETVALUEBYID）
- 觸發：按鈕「套用判讀」。
- 控制項：來源 `C_a`、`C_b`；目標 `C_x`、`C_y`、`C_z`。
- 步驟：
  ```
  MACRO(<C_x>, IF(A<C_a> > 25, "過重", "正常")),
  MACRO(<C_y>, ROUND(A<C_a> / 2, 1)),
  SETVALUEBYID(<C_z>, "已判讀")
  ```
- 注意：`action_id` 填 0；`MACRO` 第一個參數不能含逗號；目標型別要能接受字串或數字。

### R7 倉儲資料帶入（LOOKUPDW）
- 觸發：按鈕「帶入上次評估」。
- 步驟：
  ```
  LOOKUPDW("FALL_SCORE:<C_prev>; FALL_NOTE:<C_note>", null, 30)
  ```
- 注意：`req` 為「字典名:欄位 id」以分號分隔；`condition` 不用時**明寫 `null`**；`duration` 預設 7 天、上限 30；開表單時就要帶入改用 `LOOKUPDEFAULTSETTING`（同參數，寫在巨集但開表單執行）。屬 lookup 類，`W_PATIENT_DATA_READ`。

### R8 條件式 LLM（條件寫進 prompt）
- 觸發：按鈕。
- 步驟：
  ```
  LLMQUERY(<C_out>, IF(A<C_flag> = "是", CONCATENATE("…", A<C_src>), "do not respond, answer: not applicable"), "nemotron35")
  ```
- 注意：不要寫 `IF(A<C_flag> = "是", LLMQUERY(...), "")`，那樣 LLMQUERY 仍會執行且不等待。

### R9 套用表單預設（APPLYPRESETBYNAME）
- 步驟：`APPLYPRESETBYNAME("一般門診")`；預設由使用者在 HIS 端「管理表單預設」建立，名稱要一致。

### R10 按鈕開院內頁面（OPENPANEL，flag `embedArea`）
- 觸發：按鈕「開啟指引」（只在需要時才開；表單一載入就要顯示、或要把結果寫回欄位時改用 embed 區塊，`FormDesignRules.md`〈嵌入頁面〉）。
- 控制項：`C_btn` action，`action_id` 留空（OPENPANEL 回傳 `ok`／`error`，不需要寫入欄位）。
- 步驟：
  ```
  OPENPANEL("https://assistantai.cgmh.org.tw/guideline/", "治療指引")
  ```
- 規則：網址必須是**字串字面值**（不能用欄位或 `CONCATENATE` 組網址，`E_EMBED_URL`），並通過與 embed `url` 相同的檢查：https（`E_EMBED_SCHEME`）、院內主機 `*.cgmh.org.tw`、`*.cgmf.org.tw`、`*.cgmh.me`、10/8、172.16/12、192.168/16、localhost（`E_EMBED_HOST`）、網址不含 `{…}` 與身分證號、姓名類參數（`E_EMBED_PII`）。只能用在巨集（計算式 `E_FORMULA_MACRO_ONLY`）。
- 行為：StrucForm 1.10.9 起開在右側**子面板**（與表單並存，上方「返回小助手」切回；走 DLL 同一份導向白名單）；子面板是獨立瀏覽器，頁面拿不到 HIS 橋接物件，也收不到 `strucmed.context`。主機被白名單擋下時提示「此主機未在 StrucForm 導向白名單」，DLL 另送 errorlog `NAV-DENIED`。1.10.9 以前的 DLL 改畫右側浮動面板（不取代表單、可關閉）；非 HIS 環境退回 `window.open`，verify-runtime 的 guard 照常擋。OPENPANEL 沒有 `params`、`inputs`、`outputs`，**不送 `strucmed.context`、不寫回欄位**；回傳 `ok`（已開啟或交給子面板）或 `error`（網址不合）。
- 揭露：`W_EMBED_DATAFLOW`（目標主機）列進 manifest「嵌入頁面資料流」與 review.md。
- `OPENURL` 維持禁用：它交給系統 Edge 開，離開表單視窗，也沒有主機檢查。
- flag 關閉時：OPENPANEL 回 `E_FORBIDDEN_FUNCTION`；改版既有表單裡的 OPENPANEL 原封保留，以 warning（原表單既有）列出。

### R11 附件送給 LLM（LLMATTACH，flag `attachBox`）
- 觸發：按鈕「產生草稿」。使用者先把影像、PDF、Excel／CSV、文字或音檔放進附件容器（`FormDesignRules.md`〈附件容器〉）。
- 控制項：`C_box` attachbox、`C_out` textarea（回覆寫入，可綁字典）、`C_btn` action（`action_id` 留空）。
- 腳本：
  ```
  LLMATTACH(<C_out>, "只根據附件內容整理成報告草稿，附件沒有的資訊寫 not available，不要開場白", "", "<C_box>")
  ```
- 參數：`LLMATTACH(回覆寫入的 id, 提示詞, "模型", "容器id")`。
  - 回覆寫入：`textarea`／`textbox`／`label`，回覆串流寫入。
  - 提示詞：Calx 運算式，可以用 `CONCAT` 接欄位（`A<n>`）；容器內文件的文字與逐字稿會自動附在提示詞後面，不必自己接 `ATTACHTEXT`。
  - 模型：`""`＝預設 `gemma4_31b`；內建代號 `gemma4_31b`、`nemotron35`、`medgemma` 與 LLMvision 相同，另有 `tnemotron35`、`tgemma4_31b`（思考）；`nemotron35`／`tnemotron35`、`gemma4_31b`／`tgemma4_31b` 只經 Gateway（`W_LLM_MODEL_GATEWAY_ONLY`），一次請求上限 8 MiB，影像多或 PDF 頁面影像多時調低 `attachmax`／`attachpages`。停用的名稱（`gemma3`、`gemma3_12b`、qwen…）不可新用。**其他名稱不會被改成預設**：經 LlmGateway 時原樣當模型 id 送出，所以新模型直接寫 `llmgateway_models` 查到的 id（大小寫要完全相同；`W_LLM_MODEL_PASSTHROUGH`，白名單裡沒有時 `E_LLM_MODEL_NOT_ON_GATEWAY`）。院外站台不看這個參數，用使用者在「LLM 服務設定」選的模型。
  - 容器 id：直接寫 itemid 數字，多個寫 `"2,5"`；省略＝表單上所有容器。不能寫 `A2`（`E_ATTACH_SOURCE`）。
- 容器會送影像而模型沒有視覺能力時 `E_LLM_MODEL_NO_VISION`；容器只收 Excel／CSV、文字、音檔時文字模型也能用（只提醒）。
- 音檔：`LLMATTACH` 送出前會自動把還沒轉寫的音檔轉成逐字稿。要讓使用者先看、先改逐字稿，就另放一顆按鈕 `ATTACHTRANSCRIBE(<C_box>)`（使用者也可以按卡片上的「轉逐字稿」）。
- 只要文字、不送影像時：`LLMQUERY(<C_out>, CONCAT("只根據下列內容回答，無資料時回答 not available：", ATTACHTEXT(<C_box>, "", 8000)), "nemotron35")`。`ATTACHTEXT(容器id, 篩選字, 字數上限)` 的篩選字只留含該字的列（查 ICD-10 對照表這類大表時用），字數上限 0 或省略＝不限。
- 計算式可用 `ATTACHCOUNT(<C_box>)`（項目數）做提示，例 `IF(ATTACHCOUNT(<C_box>) > 0, "", "尚未放入附件")`。
- 揭露：`W_AI_DATAFLOW` 列出每一步送出的容器、可放入的類型與模型；`ATTACHTRANSCRIBE` 列為送語音服務。
- 限制：附件與逐字稿不存檔；一次送出的請求上限約 19 MB（影像多時減少張數或 PDF 頁面影像）；flag 關閉時 `LLMATTACH`、`ATTACHTRANSCRIBE`、`ATTACHTEXT`、`ATTACHCOUNT` 回 `E_FEATURE_DISABLED`，改版表單裡既有的原封保留、以 warning 列出。

### R12 一次口述、擷取多個欄位（生命徵象等）
- 觸發：同 R4；逐字稿寫入 `C_raw` 後，每個目標欄位一個 `LLMQUERY`：
  ```
  VOICETOTEXT(<C_raw>, 'ASUS'),
  LLMQUERY(<C_sbp>, IF(LEN(A<C_raw>) < 5, "not available", CONCATENATE("只根據下列逐字稿，擷取收縮壓（mmHg）。只回答數字；沒有提到回答 not available。只提供答案。逐字稿：", A<C_raw>)), "nemotron35"),
  LLMQUERY(<C_hr>, …同上，改擷取心跳…, "nemotron35")
  ```
- 注意：目前**沒有**「一次 LLM 回覆拆進多個欄位」的做法（計算式沒有可靠的字串切分可用），每欄一步、依序等待，欄位多時整串要等比較久；要快就改成一個 `LLMQUERY` 輸出「欄位名: 值」多行到一個 textarea（`PromptPatterns.md` 樣板 B），由使用者核對後自行填入結構化欄位。
- 另放一顆「依逐字稿重新擷取」按鈕（同樣步驟、不含 `VOICETOTEXT`），讓使用者改過逐字稿後不必重錄；兩顆按鈕的步驟相同，會有 `W_MACRO_DUPLICATE_STEPS`，修改時兩顆都要改。

### R13 邊填邊看 HIS 文字（TEXTPREVIEW，平台 20261212 起）
- 觸發：開啟表單就生效（`"auto"`），欄位一變動自動更新；按鈕「更新預覽」留給使用者手動重整。
- 控制項：`C_pv` textarea（**不綁字典**）、`C_btn` action（`action_id` 留空）。兩個都放在一個 `return_text: false` 的文字區塊，通常是並排的右欄（`layout: { row: "r1", span: 4, sticky: true }`，版型見 `LayoutPatterns.md` §4 G）。
- 腳本：
  ```
  TEXTPREVIEW(<C_pv>, "auto")
  ```
- 參數：`TEXTPREVIEW(段落輸入框 id[, "auto"])`。id 直接寫 itemid 數字（`form_build` 寫 `{C_pv}`）；不加 `"auto"` 就只在按按鈕時更新。
- 注意：
  - 預覽欄位不進報告文字；不要綁字典（`W_TEXTPREVIEW_DICT`），區塊不回傳文字（`W_TEXTPREVIEW_AREA`）。
  - 一張表單一個預覽就夠；不要把它當成 LLM 的輸入來源（要送報告文字給 LLM 時，直接引用各欄位）。
  - 可以和其他步驟寫在同一顆按鈕（`MACRO(…), TEXTPREVIEW(<C_pv>, "auto")`），但 `"auto"` 的自動更新與按鈕其他步驟無關。
  - 需要平台 `TempHtml.js` 20261212 以上（`W_TEXTPREVIEW_NEEDS_DEPLOY`）；舊 runtime 預覽欄位是空的。離線預覽頁要本機 runtime 副本也是新版才看得到（`RuntimeVerification.md` §1）。

### R14 帶回病人最近一次 AI 推論結果（AIRESULT，平台 20261216c 起）
- 觸發：使用者按按鈕（`action_id` 留空）。
- 控制項：`C_ai` textarea（**不綁字典**，標題寫清楚「AI 推論結果（參考）」）；要整理成摘要時再加 `C_sum` textarea。
- 腳本：
  ```
  AIRESULT(<C_ai>)
  ```
  帶回後交給 LLM 整理：
  ```
  AIRESULT(<C_ai>), LLMQUERY(<C_sum>, CONCATENATE("請用三行摘要以下 AI 判讀結果，保留日期與檢查名稱：", A<C_ai>), "gemma4_31b")
  ```
  一定要寫目標欄位：下一步只能以 `A<C_ai>` 讀到結果，原文也留給使用者核對（`AIRESULT("")` 不寫欄位，`W_AIRESULT_NO_TARGET`）。
- 參數：只有目標 id（直接寫 itemid 數字，`form_build` 寫 `{C_ai}`）；病歷號、使用者與科部由 runtime 從網址帶，**不能自己指定**。
- 注意：
  - 只能在病人表單用（`E_NOPATIENT_AIRESULT`）；結果是 AI 產生的參考資訊，交付時告知（`W_AIRESULT_DATAFLOW`），接 `LLMQUERY` 時一併列入 AI 資料流（`W_AI_DATAFLOW`）。
  - 查無資料時欄位寫空字串，下一步照常執行；站台未設定或查詢失敗時中止後續步驟。
  - 需要平台 `TempHtml.js` 20261216c 以上且站台設定 `V2:AiResult:Url`（`W_AIRESULT_NEEDS_DEPLOY`）；舊站 `/go/` 不支援。離線預覽頁不會真的查詢。

## 4. 建置與驗證

- 每一步先 `formula_check`（`kind: macro`，帶 `draft_id` 檢查參照與目標型別）；LLM 控制項用 `kind: prompt`。
- builder 的順序：先建所有被讀取與被寫入的欄位，最後才 `form_update_control` 寫 `action_script`、`action_id`、`fur_action_id`。
- `verify-runtime`：按鈕按一次後讀 `window.__simulated`，確認步驟數、每步的 prompt 與模型、目標欄位；LLM／語音不會真的呼叫。
- 交付：`W_AI_DATAFLOW` 列出每一步送出的欄位；提醒匯入後不要按「重新編號」（`W_RENUMBER_MACRO`）。
