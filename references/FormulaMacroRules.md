# 計算式、HIS 參照、巨集與 LLM 按鈕

> 規則依據平台 runtime 實測。寫之前先用 `formula_check` 試。模型名稱以 `llmgateway_models` 取得的白名單快取為準（`references/ModelWhitelist.md`；`formula_check`／`form_validate` 會自動對照，回 `E_LLM_MODEL_NOT_ON_GATEWAY`／`E_LLM_MODEL_DEPRECATED`／`W_LLM_MODEL_MAINTENANCE`／`E_LLM_MODEL_NO_VISION`）；沒有快取時才以本文清單為準並標 `W_LLM_WHITELIST_STALE`。

> **prompt 怎麼寫**（防呆、限定來源、格式、模型選擇、影像與口述樣板）：`references/PromptPatterns.md`。**多步驟工作流**（摘要接力、影像→文字、錄音→紀錄、輸入後自動觸發、回填多欄位、倉儲帶入）：`references/MacroRecipes.md`。本檔只管語法與陷阱。

## 計算式、HIS 參照、巨集、LLM 按鈕（v0.2）

規則依平台 runtime 實際行為，**不是一般 Excel**。寫之前先用 `formula_check` 試，錯誤會附修正提示。

| 需求 | 控制項 | 寫法 |
|---|---|---|
| 由其他欄位算出（BMI、分數加總） | `label` format=formula | `formula`，以 `A<itemid>` 參照；被參照的欄位要勾「參與計算」（預設 true） |
| 開表單時從 HIS 帶入 | `label` format=hisquery | `hisquery`，例：`Procedure.InName(pkg.proc).GetValueByName(X)`、`LABDATA.InDays(30).InName(HbA1c).GetLatestString` |
| 按鈕執行多個步驟 | `action` | `action_script`：最外層逗號分隔的步驟；`action_id`：最後結果寫入的欄位 |
| 按鈕問 LLM | `action2`（固定用預設模型 `gemma4_31b`）或 `action` 內 `LLMQUERY(id, prompt, "模型")` | `action_id` 必填（回覆寫入的 textarea／textbox） |
| 輸入後自動執行巨集 | `textbox` | `fur_action_id` = 巨集按鈕 itemid |

**HIS 參照的函數與條件**（`<函數>.<搜尋條件>….<取值條件>`，以 GitBook「計算式 HIS 參照」各頁為準；`formula_check` kind=`hisquery` 與 `form_validate` 用同一份清單）：

| 函數 | 搜尋條件 | 取值條件 |
|---|---|---|
| `LABDATA`（檢驗） | `InDays(n≤180)`、`InDr`、`InName`、`InItem`、`InAbnormal(H\|L)` | `GetValueByName`、`GetDateByName`、`GetAllString`、`GetLatestString`、`GetAllJson` |
| `OPDDATA`（門診 SOAP）／`ERDDATA`（急診 SOAP） | `InDays(n≤180)`；`InDr` 文件標「規劃中」（`W_HISQUERY_PLANNED`） | `GetAllString`、`GetLatestString` |
| `IPDDATA`（住院會診） | **`InName(consultation)` 必填**、`InDays(n)` | `GetAllString`、`GetLatestString`、`GetAllJson` |
| `OPDATA`（手術紀錄） | `InDays(n)`、`InDuration(yyyyMMdd-yyyyMMdd)`、`InADM()`、`InSource(O\|I)`、`InDr` | `GetAllString`、`GetLatestString`、`GetAllJson`、`GetValueByName(PreOpAssessment\|PostOpAssessment\|Explanation\|finding)`、`GetDateByName` |
| `EXAMDATA`（檢查報告） | `InDays(n)`、`InADM()`、`InItem(收費代碼)` | `GetAllString`、`GetLatestString`、`GetAllJson`、`GetValueByName(Date\|Department\|DepartmentName\|Item\|ItemName\|Abstract\|Report)`、`GetDateByName`、`GetValueByItem(收費代碼)`（該代碼最新一筆） |
| `Procedure`（HIS 繫結函數） | **`InName(<套件.程序>)` 必填**、`AddParameter(K=V)` | `GetValueByName(<輸出名稱>)` |

- **`OPDATA`（手術）與 `OPDDATA`（門診）只差一個字母**：函數名稱拼錯時 `E_HISQUERY_SYNTAX` 會提示最接近的名稱；在 `OPDDATA` 用了 `OPDATA` 才有的條件（`InADM`、`GetAllJson`…）時 `W_HISQUERY_METHOD` 會提醒是否寫錯。
- 只有 `LABDATA`、`OPDDATA`、`ERDDATA` 的文件寫明「最多 180 天」（超過 `E_HISQUERY_INDAYS`）；其他函數文件沒寫上限，`InDays` 只檢查是正整數，資料量仍要顧到 prompt 的上下文。
- **一次帶出多種檢查的最新報告用 `EXAMDATA.<相同搜尋條件>.GetValueByItem(代碼)`**：`InItem` 是搜尋條件，同一個 `HISQUERY` 裡每行 `EXAMDATA…InItem(…)` 各呼叫一次檢查報告 package；`GetValueByItem` 是取值條件，搜尋條件相同時只呼叫一次，各行從第一次抓出的資料取該代碼**最新一筆**。要歷次報告才用 `InItem(…).GetAllString()`。同一個 `HISQUERY` 有兩行以上相同搜尋條件的 `EXAMDATA…InItem` 時 `W_HISQUERY_PREFER_BYITEM`；`GetValueByItem` 沒寫代碼或不像收費代碼 `W_HISQUERY_VALUE`，又加 `InItem` 時 `W_HISQUERY_METHOD`。寫法：
  ```
  HISQUERY("40,EXAMDATA.InDays(1080).GetValueByItem(N73-060);41,EXAMDATA.InDays(1080).GetValueByItem(N73-016);42,EXAMDATA.InDays(1080).GetValueByItem(N73-052)")
  ```
- `InDuration` 要兩個存在的日期且起日不晚於訖日（`E_HISQUERY_DURATION`）；`InSource` 只接受 `O`／`I`、`InADM()` 不帶參數（`E_HISQUERY_SYNTAX`）；`GetValueByName` 的名稱不在上表時 `W_HISQUERY_VALUE`。

**引用欄位先看字典補述**：寫計算式、巨集、LLM prompt 前，用 `dictionary_suggest` 的 `cite` 或 `formula_check`（帶 `draft_id`）的 `ref_dictionary` 讀被引用欄位的 `unit`、`range`、`type`、`calx`、`llm`。單位換算、試算例範圍、計算式白話、prompt 欄位描述都以補述為準，與需求衝突時列入「待決」，不要默默改。`formula_check` 會以補述提醒 `W_REF_NO_MEMO`、`W_REF_UNIT_MISMATCH`（可換算時附倍率）、`W_REF_UNIT_UNKNOWN`、`W_REF_TYPE_MISMATCH`、`W_SAMPLE_OUT_OF_RANGE`。

**一定要避開的陷阱**：
- 比較運算子兩側**加空白**：`A5 > 3`，不要寫 `A5>3`（會語法錯誤）。
- 不能用 `&`，改用 `CONCATENATE`；小數寫 `0.5`；文字一律加引號。
- `ROUND`／`ROUNDUP`／`ROUNDDOWN` 一定要寫位數（`ROUND(x, 0)`），少了位數 runtime 會算出 NaN。
- `ROUND` 剛好落在 5 的邊界時以 runtime（Calx）的浮點結果為準，可能和手算差最後一位：BMI 160 cm／80 kg 數學上是 31.25，runtime 顯示 31.2 不是 31.3。`formula_check` 的試算例與需求裡的範例值都避開 .x5 邊界；臨床切點剛好落在邊界時在白話註明「以 runtime 顯示值為準」。
- 巨集步驟與參數以**引號外**的最外層逗號切分：平台 `TempHtml.js` 20261124b（kunjulin/strucmed#264）起，引號（`"` 或 `'`，以同一種引號結束）內的半形逗號與括號不算分隔與深度，提示詞可以寫 `"1) 列出, 2) 摘要"`。HIS 端部署新版前，舊版 runtime 仍會切開（`W_MACRO_SPLIT_NEEDS_DEPLOY`），需要在舊版運作時改用全形標點或 `CHAR(44)`／`CHAR(40)`／`CHAR(41)`。
- 字串裡要放同一種引號時改用另一種引號包住（`"patient's note"`、`'他說"好"'`），或用 `CHAR(34)`／`CHAR(39)`：Calx 不支援 `""` 跳脫（`E_FORMULA_SYNTAX`），runtime 切分也不認 `\"`（`E_MACRO_SPLIT`）。整段以引號包住的舊式步驟（`"LLMQUERY(6, 'x, y', A2)"`）裡，字串要用另一種引號。
- 巨集的**寫入目標**（`LLMQUERY`／`LLMvision`／`LLMATTACH`／`VOICETOTEXT`／`MACRO`／`SETVALUEBYID`／`TEXTPREVIEW`／`AIRESULT` 的第一個參數）寫 itemid 數字：`LLMQUERY(10, …)`。runtime 會先以 Calx 求值，寫成 `A10` 得到的是欄位 #10 的**內容**，回覆寫不到 #10（`E_MACRO_TARGET_REF`）。`form_build` 的 `{C3}` 在這個位置自動換成 `3`。
- 步驟指令大小寫固定：`LLMQUERY`、`LLMvision`、`LLMATTACH`、`ATTACHTRANSCRIBE`、`MACRO`、`VOICETOTEXT`、`TEXTPREVIEW`、`AIRESULT`，而且要放在步驟開頭；不要把 LLMQUERY 放進 IF。
- 模型名稱要加引號並在清單內（`nemotron35`、`tnemotron35`、`tnemotron35-low`、`gemma4_31b`、`medgemma`…；選法見 `ModelWhitelist.md` §3）。沒寫或拼錯時平台用預設模型 `gemma4_31b`（沒寫 `W_LLM_MODEL_DEFAULT`、拼錯 `E_LLM_MODEL_UNKNOWN`）。停用模型：Qwen 系列、`llama3.1:8b`、`gemma3`、`gemma3_12b`，醫科 2026-12-27 停止服務：新寫或改到的巨集 `E_LLM_MODEL_SUNSET`（當天起 `E_LLM_MODEL_DEPRECATED`），原表單既有、沒動到的 `W_LLM_MODEL_SUNSET`，都附替代寫法（`ModelWhitelist.md` §5）。`nemotron35`、`gemma4_31b` 系列只經院內 LlmGateway（`W_LLM_MODEL_GATEWAY_ONLY`）：沒有 Gateway 的站台不送出，見 `ModelWhitelist.md` §1。
- `LLMQUERY` 的第 4 個參數 `temp`（選填）：`LLMQUERY(id, prompt, model, temp)`，0～1 的 temperature（回答的變化程度），有寫時蓋過模型代號的預設值。**預設不要寫**：平台 20261209 起 `nemotron35`、`gemma4_31b` 系列的預設值已經調低（不思考 0.1，思考 0.2、`-low` 0.1），一般表單用代號就夠；只有使用者明確要求更固定（寫 `0`～`0.1`）或更有變化時才寫。思考模式不要寫 `0`（極低溫比較容易重複輸出）。有寫就回 `W_LLM_TEMP_PLATFORM`：需要平台 `TempHtml.js` 20261209 以上、舊站 `/go/` 已同步，更舊的 runtime 遇到 4 個參數會把模型當成空的、默默改用預設模型；院外站台不看這個參數。超出 0～1、不是數字、空字串回 `W_LLM_TEMP_RANGE`；超過 4 個參數回 `E_MACRO_SYNTAX`。`LLMvision`、`LLMATTACH` 沒有這個參數（`LLMATTACH` 的第 4 個參數是容器 id）。temperature 低不保證逐字相同，要固定格式仍然靠提示詞（`PromptPatterns.md`）。
- 計算式不能用巨集專用函數（HISQUERY、SETVALUEBYID、LLMQUERY…）。
- **禁止產生**：OPENURL、SAVEDOC、SETIOTHEADER、S_USERID、S_DEPTNO。使用者需要時，請其匯入後在編輯器由人工加入並審查。`CUSTOMFUNC("sm_<name>")` 只在 flag `formScript` 開啟、且本 draft 有同名的 `lookup` 片段（`trigger: customfunc`）時放行（`ScriptAddonRules.md` §2）；其他一律 `E_FORBIDDEN_FUNCTION`／`E_CUSTOMFUNC_UNDEFINED`。
- `OPENPANEL(url, title)`（按鈕開院內頁面：StrucForm 1.10.9 起開在右側子面板，更早的版本開浮動面板）只在 flag `embedArea` 開啟時放行，只能用在巨集；`url` 必須是字串字面值，且通過與 embed 區塊 `url` 相同的檢查（`E_EMBED_URL`、`E_EMBED_SCHEME`、`E_EMBED_HOST`、`E_EMBED_PII`）。flag 關閉時 `E_FORBIDDEN_FUNCTION`。食譜見 `MacroRecipes.md` R10。`formula_check`（kind `macro`）與 `form_validate` 用同一組規則。
- 附件容器的函數（flag `attachBox`，關閉時 `E_FEATURE_DISABLED`）：巨集步驟 `LLMATTACH(回覆id, 提示詞, "模型", "容器id")` 與 `ATTACHTRANSCRIBE(容器id)`；`ATTACHTEXT(容器id, 篩選字, 字數上限)` 只能用在巨集步驟或 LLM 按鈕的 prompt（計算式用 `E_FORMULA_MACRO_ONLY`）；`ATTACHCOUNT(容器id)` 計算式與巨集都可用。容器 id 一律**直接寫 itemid 數字**（`2`、`"2,5"`），不是 `A2`——`LLMATTACH`／`ATTACHTRANSCRIBE` 的容器位置不經計算（`E_ATTACH_SOURCE`）。寫法與模型規則見 `MacroRecipes.md` R11。
- 文字預覽 `TEXTPREVIEW(id)`／`TEXTPREVIEW(id, "auto")`（平台 `TempHtml.js` 20261212 起）：把目前的報告文字寫進段落輸入框 `id`；加 `"auto"` 時欄位一變動就自動更新，而且開啟表單時就生效、不必先按按鈕。
  - 只能是巨集步驟、放在步驟開頭（計算式用 `E_MACRO_STEP_POSITION`）；參數只有一或兩個（`E_MACRO_SYNTAX`）。
  - `id` 要**直接寫 itemid 數字**（runtime 在開表單時掃描巨集文字找目標，不經 Calx 求值）：寫 `A12` 是 `E_MACRO_TARGET_REF`，寫運算式或 0 是 `E_TEXTPREVIEW_TARGET`；`form_build` 的 `{PV}` 在這個位置自動換成數字。
  - 目標必須是**段落輸入框 `textarea`**（`E_MACRO_TARGET_TYPE`；不存在 `E_REF_BROKEN`），而且不能在動態表格內。
  - 第二個參數只能是字面值 `"auto"`（其他字串 `E_TEXTPREVIEW_MODE`；寫成欄位或運算式時 runtime 掃描不到，`W_TEXTPREVIEW_MODE`）。
  - 目標欄位本身不進報告文字。它不該綁字典（`W_TEXTPREVIEW_DICT`），所在區塊建議 `return_text: false`（`W_TEXTPREVIEW_AREA`：同區塊的標題與按鈕說明會進報告）。不送任何資料到 LLM，不列入 AI 資料流。
  - 編輯器「重新編號」會跟著改 `TEXTPREVIEW` 的目標 id（其他巨集的 id 不會），仍列入 `W_RENUMBER_MACRO` 的提醒範圍。配方見 `MacroRecipes.md` R13。
- 病人最近一次 AI 推論結果 `AIRESULT(id)`／`AIRESULT("")`（平台 `TempHtml.js` 20261216c 起，kunjulin/strucmed#344）：以網址上的病歷號、登入者與科部，經 strucmed 伺服器（`api/v2/runtime/query/ai-result`）向醫科 LatestAIResult 取回一段文字寫進 `id`，後續步驟以 `A<id>` 讀取（例如接 `LLMQUERY` 摘要）。`AIRESULT("")` 只查詢、不寫欄位，後續步驟讀不到結果（`W_AIRESULT_NO_TARGET`），一般不要用。
  - 只能是巨集步驟、放在步驟開頭（計算式用 `E_MACRO_STEP_POSITION`；大小寫不對 `E_MACRO_STEP_CASE`）；參數只有一個，**不能指定病歷號**（`E_MACRO_SYNTAX`）。
  - `id` **直接寫 itemid 數字**：寫 `A12` 是 `E_MACRO_TARGET_REF`；目標建議段落輸入框，可用 `textarea`／`textbox`／`label`（其他 `E_MACRO_TARGET_TYPE`；不存在 `E_REF_BROKEN`）。`form_build` 的 `{AR}` 在這個位置自動換成數字。目標欄位不要綁字典：結果是 AI 產生的參考資訊，不是醫師判讀。
  - 非病人表單不查詢（`E_NOPATIENT_AIRESULT`）。查無資料時欄位寫空字串；站台未設定或查詢失敗時跳出提示、**中止後續步驟**。
  - 接 `LLMQUERY` 時，`AIRESULT` 的結果會送進 LLM：同時列入 AI 資料流（`W_AI_DATAFLOW`）。配方見 `MacroRecipes.md` R14。

**交付時必須告知**：
- `W_AI_DATAFLOW`：哪些欄位會送到 LLM／語音服務（manifest「AI 資料流」）。模型白名單與上架審查待院方決議。
- `W_EMBED_DATAFLOW`：embed 區塊與 OPENPANEL 會開哪個院內主機、帶出哪些參數、送出與寫回哪些欄位（manifest「嵌入頁面資料流」）。
- `W_RENUMBER_MACRO`：匯入後**不要按「重新編號」**。
- `W_LAYOUT_RUNTIME`：表單用了區塊排版屬性 `mount`／`layout`，需要平台 `TempHtml.js` 20261212 以上；IE11 的 `temp.html` 與尚未同步的舊站 `/go/` 會降級為依範本順序往下排（欄位值、報告文字、存檔不受影響）。
- `W_TEXTPREVIEW_NEEDS_DEPLOY`：`TEXTPREVIEW` 要等平台 20261212 部署到 HIS 端後才有作用；舊 runtime 不認得這個步驟，預覽欄位會是空的，其他步驟不受影響。
- `W_AIRESULT_NEEDS_DEPLOY`：`AIRESULT` 需要平台 `TempHtml.js` 20261216c 以上，**而且站台設定了 `V2:AiResult:Url`**（未設定時跳出「站台未開放」並中止後續步驟）；舊站 `/go/` 不支援，舊 runtime 按鈕會顯示 `#NAME?`。HIS 端部署並設定後可在 `.strucmed/policy.json` 設 `"runtime_ai_result": true` 關閉此警告。
- `W_AIRESULT_DATAFLOW`：`AIRESULT` 會以網址上的病歷號、登入者與科部向醫科 LatestAIResult 取回病人最近一次 AI 推論結果（院內站台、院外不提供）；結果是 AI 產生的參考資訊，交付時要告知使用者並列在 manifest「AI 資料流」；接 `LLMQUERY` 時另有 `W_AI_DATAFLOW`。
- `W_FORMULA_FN_NEEDS_DEPLOY`：TEXT、VALUE、MEDIAN 等函數要等平台 #25 部署後才可用。
- `W_MACRO_SPLIT_NEEDS_DEPLOY`：巨集字串內的半形逗號或括號要等平台 #264（`TempHtml.js` 20261124b）部署到 HIS 端後才能正確切分。
- `W_PATIENT_DATA_READ`：HIS 參照與 lookup 函數會在 HIS 端讀取病人資料。
- `W_NOPATIENT_FORM`（非病人表單，`FormDesignRules.md`〈非病人表單〉）：struNote 不需病歷號、平台以保留代碼開啟；站台是否支援、紀錄只有本人查得到、HIS 內不能存檔與「不要用倉儲以病歷號查詢」。非病人表單不能用 label HIS 參照、`HISQUERY`、`LOOKUPDW`／`LOOKUPDEFAULTSETTING`／`LOOKUPIOT`、`G_CHTNO()`／`GETCHTNO()`、嵌入頁 `{chtno}`／`{opdno}`（`E_NOPATIENT_*`）；`G_OPDNO()`／`GETOPDNO()` 讀到的是紀錄主體代碼 `APP`、不是就醫號（`W_NOPATIENT_OPDNO_FUNC`）；`LOADDOC`／`LOADXML` 只取回這張表單、同一個 `recNo`、自己建立的紀錄（`W_NOPATIENT_LOADDOC`）。
