# LLM 提示詞樣板（LLMQUERY／LLMvision／LLMATTACH／LLM 控制項）

> 由 `form-planner`、`form-reviewer`、`create-form`、`edit-form`、`tune-prompt` 載入。依據：GitBook「LLM 控制項 › Prompt 文字指令」「函數(巨集專用) › 生成式 AI 巨集函數」與平台 runtime 實測。模型名稱以 `references/ModelWhitelist.md`（`llmgateway_models` 快取）為準。
> 工作流（多步驟巨集、語音、HIS 帶入）見 `references/MacroRecipes.md`；語法陷阱見 `references/FormulaMacroRules.md`。

## 1. 原則（每一條 prompt 都要過一遍）

| # | 原則 | 寫法 | 沒做會怎樣 |
|---|---|---|---|
| P1 | **防呆**：資料太少就不要讓模型硬生 | 最外層 `IF(LEN(A16) < 10, "not available", CONCATENATE(...))` | 模型憑空編出病史；lint `W_PROMPT_NO_GUARD` |
| P2 | **限定來源**：只依本次給的內容 | 「只根據下列紀錄」「Only based on the records below」 | 混入訓練知識或上一位病人；lint `W_PROMPT_NO_SCOPE` |
| P3 | **無資料的回覆**：指定固定字串 | 「若無相關資料，回答 not available」 | 回覆一段道歉或猜測 |
| P4 | **只給答案** | 「只提供答案，不要開場白與額外說明」 | 回覆帶「好的，以下是…」，寫進病歷欄位 |
| P5 | **限制輸出**：字數、段落、格式 | 「50 字以內」「分三段：所見、印象、鑑別診斷」 | 太長、格式每次不同 |
| P6 | **說明資料格式** | 「檢驗資料每列為 YYYYMMDD 日期＋項目＋數值，多次檢驗取最近一次」 | 模型讀錯日期或單位 |
| P7 | **條件寫在 prompt 內** | `LLMQUERY(id, IF(A3 = "是", "…", "do not respond"), "模型")` | 外層 `IF` 不會擋 LLMQUERY，每次都執行（`W_LLM_NOT_AWAITED`） |
| P8 | **語言** | 要中文就寫「以繁體中文回答」並指定模型（`nemotron35`；只經院內 LlmGateway） | 沒寫模型時用預設 `gemma4_31b`，不寫語言可能跟著輸入的英文病歷用英文回答 |
| P9 | **不帶識別資料** | prompt 不放 `G_CHTNO()`、`G_USERNM()`、姓名、身分證 | lint `W_AI_IDENTIFIER`；資料流外洩風險 |
| P10 | **臨床建議必附查核句** | 輸出格式最後一行固定「※ AI 產生，需由醫師查核」 | 建議被當成醫囑 |

Calx 字串規則（寫錯會整段失效）：文字一律加雙引號；串接只能 `CONCATENATE`，不能 `&`；巨集步驟的字串裡可以放半形逗號與括號（平台 20261124b 起引號內不切分；HIS 端部署前 `W_MACRO_SPLIT_NEEDS_DEPLOY`，要在舊版運作時改用全形或 `CHAR(44)`／`CHAR(40)`／`CHAR(41)`）；字串內要放雙引號時改用單引號包住整段（不支援 `""` 跳脫）；模型名稱加引號。寫完先 `formula_check`（`kind: macro` 或 `prompt`）。

## 2. 模型怎麼選

以 `ModelWhitelist.md` §3 為準，這裡只補 GitBook 公布的上下文長度，用來估計能塞多少病歷：

| 別名 | 閘道模型 | 上下文 | 適合 |
|---|---|---|---|
| `gemma4_31b`（空字串、沒寫模型＝預設）／`tgemma4_31b(-low/-medium/-high)` | Gemma 4 31B（多模態） | 65,536 token | **只經院內 LlmGateway**。短句翻譯、簡單整理、影像（LLMvision／LLMATTACH 預設，一次請求 8 MiB）；LLM 控制項（`action2`）固定用 `gemma4_31b`，不能改 |
| `nemotron35` | Nemotron 3.5 Super VL（多模態） | 約 262K | **只經院內 LlmGateway**。直接回答、不思考：整理、摘要、擷取欄位、長篇病歷與長文件大多用這個；一次看多張影像、讀影像上的文字（LLMvision／LLMATTACH，一次請求 8 MB） |
| `tnemotron35`／`tnemotron35-low`／`-medium`／`-high` | 同上（先思考再回答） | 約 262K | **只經院內 LlmGateway**。推理：鑑別診斷、依準則判斷、多條件比對。後綴同時調回答的變化程度與思考長短：`-low` 每次最一致、思考最短（擷取、固定格式），`-medium` 居中，`-high` 與不加後綴相同（思考最長）。思考過程顯示在欄位旁的思考框，欄位只寫入最後的回答。LLMvision 沒有思考版 |
| `medgemma` | medgemma:4b | 16K（含影像） | 醫療影像；站台沒有 Gateway 時唯一能讀影像的模型 |
| `tw`、`math` | gemma2 | 8K | 短句翻譯、簡單整理；閘道標 deprecated 時會被擋（以快取為準），新案優先 `gemma4_31b` |
| `phi4` | Phi-4 14b | 16K | 視金鑰權限 |

要點：
- 拼錯或停用的名稱**不報錯**，靜默改用預設模型；LLMvision 用非視覺模型也不報錯，而是**編造影像內容**（GitBook 實測把紅藍測試圖說成含「陽光黃」）。`formula_check` 會攔（`E_LLM_MODEL_UNKNOWN`、`E_LLM_MODEL_NO_VISION`）。
- 思考模式（`tnemotron35`）回覆慢、token 多；只在鑑別診斷、依準則判斷、多條件比對用，整理、摘要、擷取用 `nemotron35`。要每次輸出一致（固定格式）用 `tnemotron35-low`。
- 回答每次差異太大時：先確認用的是不是思考版（`tnemotron35`），整理、摘要、擷取改用 `nemotron35`；再把輸出格式、字數、「無法判斷時寫 not available」寫進提示詞。平台 20261209 起這兩個系列的預設 temperature 已調低（不思考 0.1，思考 0.2、`-low` 0.1）；還要更固定時才用 `LLMQUERY` 的第 4 個參數 `temp`（`FormulaMacroRules.md`，`W_LLM_TEMP_PLATFORM`），思考模式不要寫 0。
- `gemma4_31b`／`tgemma4_31b(-low/-medium/-high)`（Gemma 4 31B，上下文 65,536 token）是預設模型，也是推理的替代選擇；後綴只調回答的變化程度，**不能調思考長短**（要調思考長短用 `tnemotron35` 系列）；長篇病歷仍用 `nemotron35`（`ModelWhitelist.md` §1、§3）。
- `nemotron35`、`gemma4_31b` 系列**只經院內 LlmGateway**（`W_LLM_MODEL_GATEWAY_ONLY`）：站台沒啟用 Gateway 時不送出；院外站台忽略巨集的模型代號，改用使用者選的院外模型（`ModelWhitelist.md` §6）。計畫與交付說明都要寫這個前提。
- **停用模型不得使用**：Qwen 系列、`llama3.1:8b`、`gemma3`、`gemma3_12b` 於 2026-12-27 停止服務（`ModelWhitelist.md` §5）；新寫或改到的巨集 `E_LLM_MODEL_SUNSET`（當天起 `E_LLM_MODEL_DEPRECATED`），既有的只提醒並附替代寫法。
- 一次送入的資料量要在上下文內：`GETTEXT()` 會送整份報告全文，`LABDATA.InDays(180)`、`OPDATA.InDays(90).GetAllJson()` 可能很長；超過就截斷或改天數。prompt 帶入 3 個以上 HIS 參照的整段資料（`GetAllString`／`GetAllJson`）、單一來源超過 180 天、或合計超過 360 天時 lint 回 `W_PROMPT_INPUT_LARGE`：縮短天數、只要最新一筆的改 `GetLatestString`，或拆成數步（每步只帶相關的來源）。

## 3. 骨架

```
IF(LEN(A16) < 10,
   "not available",
   CONCATENATE(
     "你是<科別>醫師的病歷助理。只根據下列紀錄，<任務>。",
     "輸出：<格式與字數>。若紀錄中沒有相關資料，回答 not available。只提供答案，不要開場白。",
     "紀錄：", A16))
```

`A16` 換成實際欄位；多個來源就多個 `CONCATENATE` 參數，每段前加標籤（「主訴：」「檢驗：」）讓模型知道邊界。

## 4. 樣板

### A. 病歷摘要（summarize）
- 模型：`nemotron35`；寫入：textarea。
- prompt：「只根據下列紀錄，以醫療專業語氣整理現在病史、過去病史、目前問題三項，各 50 字以內，沒有資料的項目省略。若全無相關資料回答 not available。只提供答案。紀錄：」＋欄位。
- 來源欄位常用：HIS 參照 label（`OPDDATA.InDays(180).GetLatestString()`）、使用者填的主訴 textarea。

### B. 結構化擷取（指定欄位）
- 模型：`nemotron35`（要用思考模式時 `tnemotron35-low`，輸出最一致）；每個目標欄位一個 `LLMQUERY`，或一次輸出「鍵: 值」多行再由使用者核對。
- prompt：「從下列紀錄擷取：<欄位 1>、<欄位 2>、<欄位 3>。每項一行，格式『欄位名: 值』，找不到寫『欄位名: not available』。不要加入紀錄以外的推論。只提供答案。紀錄：」＋欄位。
- 數值要帶單位時明寫「數值後加單位，單位沿用原文」。

### C. 臨床問題與鑑別診斷（接力）
- 兩步：步驟 1 用 A 樣板產生摘要寫入 `A<摘要>`；步驟 2 以摘要為輸入。
- 步驟 2 模型：`tnemotron35`（思考；要固定格式用 `tnemotron35-low`）；prompt：「只根據以下摘要，列出最多三個主要臨床問題，每個附一到二個鑑別診斷與建議的下一步檢查，各 30 字以內。無法判斷時寫 not available。最後一行固定『※ AI 產生，需由醫師查核』。只提供答案。摘要：」＋`A<摘要>`。
- 步驟 2 一樣要 `IF(LEN(A<摘要>) < 10, …)` 防呆，因為步驟 1 可能回 not available。

### C2. 整理後再推理（GitBook 官方範例 5）
- 步驟 1 不思考整理、步驟 2 思考且固定輸出：
  ```
  LLMQUERY(39, CONCATENATE("請整理以下病歷…", A16), "nemotron35"),
  LLMQUERY(32, CONCATENATE(A39, " 依上述病歷，建議最適合的影像檢查並說明理由。"), "tnemotron35-low")
  ```
- 實際使用時兩步都照 P1～P4 加防呆、限定來源與「只提供答案」，臨床建議加 P10 查核句。

### D. 影像與圖表 OCR（LLMvision → LLMQUERY）
- 步驟 1 `LLMvision(A<描述>, prompt, "gemma4_31b")`：prompt 只要求**描述所見、逐字轉錄**：「只描述影像中看到的內容。若是表格或報表，逐列轉錄文字與數值，保留原順序與單位，看不清的字用 ? 代替，不要推測或補足。不要下診斷。」醫療影像改 `medgemma`；一次看多張影像、讀影像上的文字改 `nemotron35`（只經 Gateway）。
- 步驟 2 `LLMQUERY(A<整理>, …, "nemotron35")`：把步驟 1 的文字整理成需要的格式（B 樣板），或給出印象（C 樣板）。
- 不要在一個 prompt 同時要求「看圖＋推論」，視覺模型推理弱、文字模型看不到圖。
- 影像由使用者在 HIS 端選取並以 base64 送出；目標欄位必須是 textarea（`E_MACRO_TARGET_TYPE`）。

### D2. 附件容器（LLMATTACH，flag `attachBox`）
- 一個步驟就把影像、文件文字、逐字稿一起送出：`LLMATTACH(A<結果>, prompt, "", "<容器id>")`（`MacroRecipes.md` R11）。文件的文字會自動附在 prompt 後面的「【附件內容】」，影像的說明附在「【影像說明】」，prompt 不必自己接。
- prompt 照 P1～P5 寫，並說明每種附件要做什麼：「影像只描述與轉錄看到的數值；報告與指引以文字為準；附件沒有的資訊寫 not available」。
- 視覺模型推理弱：要從截圖取數值再推論時，仍建議分兩步：`LLMATTACH` 只轉錄，接著 `LLMQUERY` 整理（同 D 樣板）。模型夠強（能讀影像又能推理）時可以一步完成。
- 大型對照表（例 ICD-10 的 Excel）不要整份送：用 `ATTACHTEXT(容器id, 關鍵字, 字數上限)` 只取含關鍵字的列。

### E. 臨床建議（衛教、處置提醒）
- 模型：`nemotron35`（需要依準則推理時 `tnemotron35-low`）；prompt 除 P1～P5 外加：「依據請標示來自紀錄的哪一句」「不要開立藥物劑量」「最後一行固定『※ AI 產生，需由醫師查核』」。
- 定稿檔的 AI 資料流要寫明這是「建議」而非判讀；表單的說明文字也放同一句查核提醒。

### F. 口述整理（VOICETOTEXT → LLMQUERY）
- 步驟 1 `VOICETOTEXT(A<逐字稿>, 'ASUS')`；步驟 2 LLMQUERY：「下列是口述逐字稿，整理成<紀錄格式：主訴／處置／衛教>，去掉口語贅字，不新增逐字稿沒有的內容，無法歸類的放『其他』。只提供答案。逐字稿：」＋`A<逐字稿>`。
- 步驟 2 模型：`nemotron35`。完整步驟與觸發方式見 `MacroRecipes.md` R4。

### G. LLM 控制項（`action2`）
- 整段 `action_script` 經 Calx 求值後就是 prompt，模型固定用預設 `gemma4_31b`（不思考，只經院內 LlmGateway；平台 20261225 起），不能指定（`W_LLM_MODEL_DEFAULT`）。
- 只用在簡短任務；內容很長、要思考或要選模型一律改用 `action` ＋ `LLMQUERY`。

## 5. lint 對照

| 代碼 | 觸發 | 處理 |
|---|---|---|
| `W_PROMPT_NO_GUARD` | prompt 引用欄位或 `GETTEXT()`／`GETVALUE()`，但沒有 `IF(LEN(...)` 防呆 | 套 §3 骨架 |
| `W_PROMPT_NO_SCOPE` | prompt 字串裡沒有「只根據／only based on」「not available／無資料」「只提供答案／answer only」任一句 | 補 P2～P4 |
| `W_PROMPT_INPUT_LARGE` | prompt 帶入 3 個以上 HIS 參照的整段資料、單一來源超過 180 天或合計超過 360 天 | 縮短天數、改 `GetLatestString` 或拆步驟（§2） |
| `W_VISION_NO_FOLLOWUP` | 巨集有 LLMvision 但之後沒有 LLMQUERY | 依 D 樣板接力，或確認只要描述 |
| `W_AI_IDENTIFIER` | prompt 帶入 `G_CHTNO()`、`G_USERNM()` 等 | 移除 |
| `W_LLM_NOT_AWAITED` | LLMQUERY 寫在 IF 內或大小寫不對 | 條件改寫進 prompt（P7） |
| `E_LLM_MODEL_*` | 模型不在白名單、deprecated、無視覺 | 改用 §2 的模型 |

三個 `W_PROMPT_*` 都是警告：reviewer 要在 `review.md` 列出，由使用者決定；沒有欄位參照的 prompt（純問答）不會觸發。

## 6. 試跑與調校

`/strucmed:tune-prompt <draft_id> <itemid>`：針對單一按鈕反覆改寫並用 `llmgateway_chat_test` 試跑（flag `llmChatTest`，預設關；只用去識別化樣本；計入金鑰配額）。真正的表單回覆仍以編輯器預覽與 HIS 端為準，因為 runtime 另有 system prompt 與路由。
