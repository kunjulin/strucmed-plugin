---
name: publish-form
description: >
  定稿閘門 G2 的執行段：把驗證結果、HIS 文字輸出、字典與上架 plan 寫成定稿檔一次核准，再經 strucmed API v2 依序寫入：待新建字典（flag dictionaryWrite）→ 補述 → 新建範本（POST folders/{type}/templates）或更新以該範本改版的 draft（PUT templates/{id}，If-Match，flag templateUpdate）；離線時換成 form_export。
  範本與新字典只由本流程寫入線上，全部兩段式並經閘門 G2（既有字典的補述另可由 dictionary-assist 以 memo-plan.md 核准後寫入）。create-form、edit-form 在階段 4 內嵌，也可單獨對既有 draft 使用。USE WHEN 使用者說「上架」「發佈」「定稿」「存到編輯器／範本庫」「更新線上範本」。
  不處理：刪除範本、刪除字典、sys 資料夾、病人紀錄。
user-invocable: true
argument-hint: "<draft_id> [--folder usr|sub|dpt] [--update <templateID>]"
allowed-tools: Read, Write, Edit, AskUserQuestion, Bash(node *), mcp__strucmed__form_validate, mcp__strucmed__formula_check, mcp__strucmed__form_preview, mcp__strucmed__form_review_read, mcp__strucmed__form_import, mcp__strucmed__form_export, mcp__strucmed__dictionary_plan_export, mcp__strucmed__dictionary_plan_import, mcp__strucmed__online_me, mcp__strucmed__online_template_get, mcp__strucmed__online_template_versions, mcp__plugin_strucmed_strucmed__form_validate, mcp__plugin_strucmed_strucmed__formula_check, mcp__plugin_strucmed_strucmed__form_preview, mcp__plugin_strucmed_strucmed__form_review_read, mcp__plugin_strucmed_strucmed__form_import, mcp__plugin_strucmed_strucmed__form_export, mcp__plugin_strucmed_strucmed__dictionary_plan_export, mcp__plugin_strucmed_strucmed__dictionary_plan_import, mcp__plugin_strucmed_strucmed__online_me, mcp__plugin_strucmed_strucmed__online_template_get, mcp__plugin_strucmed_strucmed__online_template_versions, mcp__strucmed__online_subform_check, mcp__plugin_strucmed_strucmed__online_subform_check
---

# publish-form

> `${CLAUDE_PLUGIN_ROOT}`＝plugin 根目錄。Codex 等不展開這個變數的工具：改用本 SKILL.md 所在 `skills/` 目錄的上一層（Codex 的 skill roots 表列出 `skills/` 的絕對路徑）。
> **不要 `cd`**：工作區＝工作目錄，`.strucmed/`、hooks、`preview.mjs` 都靠它找檔案。Bash 一律寫絕對路徑（`<workspace>/.strucmed/…`），`cd` 之後 hook 會找不到定稿檔。

流程細節與錯誤對照：`references/PublishWorkflow.md`；閘門與定稿檔格式：`references/Gates.md`；不變量：`references/SecurityInvariants.md`。

## 單獨使用時：驗證段

create-form、edit-form 內嵌時已跑過 reviewer 與字典補述，跳到「準備定稿」。使用者直接對既有 draft 使用，或改版小改沒有草案檔時，先做：

1. `form_validate`：有 error 就停，請使用者回 `create-form`／`edit-form` 修。
2. `form_preview`（tree）找出 draft 的計算式，逐條 `formula_check`（`kind`、`text`、`draft_id`、`self_itemid`，formula 帶自己出的 `samples`：典型值、每個 IF 分支一例，`expect` 依欄位定義手算，不抄工具結果）。結果進「### 驗證結果」，回 `reason` 的註明需以 runtime 驗證。
3. `dictionary_plan_export`（`draft_id`）出 CSV，把路徑告訴使用者：要改就先改，改完 `dictionary_plan_import`（`draft_id`、`csv_path`；HTTP 模式 `csv_text`），回傳的 `memo_items` 寫進 `<workspace>/.strucmed/plans/<draft_id>/memo-items.json`。使用者不改就往下走，不等。

## 準備定稿

開始取 plan 前（第 2 步之前）對使用者說一句：「接下來的呼叫只產生計畫，不寫入；若被權限擋下請允許。」auto mode 可能擋下這些呼叫（`PublishWorkflow.md` §4）。

1. **前提**：`online_me`（未登入且要上架 → 載入 `connect-strucmed`；離線或不上架 → 第 3 步用 `form_export` 的 plan）。決定資料夾（草案「### 上架設定」，預設 `usr`；使用者要給科部用才 `dpt`／`sub`）與「新建或更新」（更新只在 draft 的來源就是該範本：`online_template_get(save:true)` 的套件或 iot templateID＝線上 ID 的 `.htm` → `form_import(for_update:true)`，且 flag `templateUpdate` 開）。
2. **字典**：依 `PublishWorkflow.md` §2。`dictionary_plan_export` 更新 CSV；待新建字典（JSON 說明一次寫好，但不含 FHIR）先把 FHIR 記到 `pending-fhir.json`（§2），再做 `online_dictionary_batch` 第一次呼叫；`memo-items.json` 有內容時做 `online_dictionary_memo_batch` 第一次呼叫（`items`、`draft_id`）。review.md 的「## 體系升級建議」沒有寫入工具，原樣帶到定稿檔與交付清單。flag `dictionaryWrite` 關閉時告知並改走 `form_export`。
2b. **子表單**（`form_validate` 有 `W_SUBFORM_BINDING` 時）：`online_subform_check`（`draft_id`）。有 error 先停，回 `create-form`／`edit-form`／`compose-form` 處理（`references/SubformRules.md` §3）；結果寫進定稿檔「### 子表單」，warning 進「### 警告」。離線時寫「子表單未經工具檢查，請在編輯器確認範本 ID」。
3. **取得 plan**：`online_template_create`／`online_template_update` 第一次呼叫（不帶 `confirm_token`）。回 `E_DICT_PENDING` 時字典建好才拿得到：「### 上架」先列已知值（`PublishWorkflow.md` §3 第 3 步）。離線時 `form_export` 第一次呼叫。

## G2 定稿

4. **寫定稿檔並呈現**：`<workspace>/.strucmed/plans/<draft_id>/publish-plan.md`（格式見 `Gates.md` §3）：
   - 「### 驗證結果」：**一條計算式一列**（`labeled`、白話、「通過幾／共幾」），試算的每一組值不抄進來，指向 `review.md` 的「## 試算」；只有不符或無法離線試算的樣本才在該列下面逐列展開。error／warning 數、`W_AI_DATAFLOW`、`W_EMBED_DATAFLOW`（有嵌入頁面時）、巨集實跑結果。warning 的本文只寫在「### 警告」，不要兩處都寫。
   - 「### HIS 文字輸出」：`.strucmed/preview/<draft_id>.meta.json` 的 `histext`、`areas`（`gettext`）、`his_text_keys`（沒有這個檔就先 `form_preview`，`format: "html"`），`form_review_read`（`draft_id`）的 `text_output`（沒有 review 就寫「未在預覽頁產生」）。看起來像真實病人資料就不放範例。
   - 「### 字典」：CSV 路徑與各動作本數（以 `dictionary_plan_export` 的 `rows` 與 CSV 為準，不抄 review.md 的數字）；表列新建的 desc、補述修改的改前／改後（plan 原樣）、改綁、CSV 的 `note`、體系升級建議；`pending-fhir.json` 的字典逐本列出 FHIR，註明「字典建好後補寫」；FHIR 標「待人工確認」的特別提醒。
   - 「### 上架」：`PublishWorkflow.md` §3 的表（「資料夾」寫 個人（usr／OL5）這種格式），或 `form_export` 的 plan。
   - 非病人表單：plan 有 `no_patient`（或 `form_validate` 回 `no_patient: true`，例如 `E_DICT_PENDING` 還拿不到範本 plan 時）→「### 上架」加一列「非病人表單：struNote 不需病歷號，平台以保留代碼開啟」，`W_NOPATIENT_FORM` 列進「### 警告」；有登入時以 `online_features` 的 `runtime.no_patient` 確認站台支援（`supported: false` → 定稿檔「### 警告」加一行「這個站台尚不支援非病人表單：<reason>」，由使用者決定是否仍上架）；plan 有 `app_list` 時「### 上架」再加一列「應用紀錄清單：上架後以 `<站台>/note/?app=<範本ID>` 開啟；紀錄鍵 <規則>；刪除無法復原」，新建後把結果的 `app_list_url` 給使用者；交付時照 `PublishWorkflow.md` §5 告知站台是否支援、紀錄只有本人查得到、HIS 內不能存檔與「不要用倉儲以病歷號查詢這類紀錄」。
   - 「### 表單 JS」（plan 有 `script` 時才有）：片段清單、`sha256`、`rendered` 原樣放在 js 程式碼圍欄內，不摘要改寫（`ScriptAddonRules.md` §4）；這一段是使用者核准的對象。
   - **保存後即上架**（有捷徑＋作業別）要用粗體提醒；測試表單不應有捷徑。
   - 更新範本：把 `plan.meta`（名稱／捷徑／作業別／Info 的線上值與寫入值）與 `plan.diff`（`summary`、`changed_itemids`、`changed_areas`、`js_changed`、`iot_changed`、`online_since_source`）並列給使用者。`W_UNPUBLISH`（會從 HIS 清單消失）、`W_META_RENAME`、`W_ONLINE_CHANGED_SINCE_SOURCE`（會蓋掉線上別人的修改）用粗體提醒，使用者明確同意才繼續；`W_NO_CHANGE` 時問使用者是否真的要更新。
   - 有 LLM／語音巨集：W_AI_DATAFLOW 必列（不需另行審查，但不可省略）。
   - 有嵌入頁面（embed 區塊、OPENPANEL）：W_EMBED_DATAFLOW 必列（目標主機、帶出的參數、寫回欄位），同等級揭露。`W_EMBED_LOCALHOST`（網址是 localhost）列在「### 警告」並用粗體：只有那台電腦開得到；資料夾是科部或次專時先問使用者是否真的要上架。embed 的 `height` 也列出（像素或 fill）。flag `embedArea` 關閉時不能上架本工具新增的 embed（`form_validate` 回 `E_FEATURE_DISABLED`）；改版的原表單 embed 原樣上架。 網址是站台的啟動橋接頁（`embeds[].bridge`）時，定稿前先 `online_features` 再 `form_validate`，把 APP 代號、實際主機與站台送給 APP 的欄位寫進定稿；`W_EMBED_BRIDGE_*` 同樣列在「### 警告」。
   - 「### 警告」**同一件事只寫一行**（規則見 `Gates.md` §3）：既有字典沒有補述併成「既有字典 N 本無補述（名稱…）」一行，不要每個欄位一條；`W_REF_NO_MEMO` 去重後也只寫一行；其他同碼的警告併成一行，括號裡列欄位。併行之後的本數要與「### 字典」的 CSV 一致。
   - flag `browserApprove` 關閉時 plan 會帶 `W_NO_BROWSER_APPROVE`：**原樣列進「### 警告」**，並在對話中口頭說一次「這次寫入不會開瀏覽器確認頁」，不要省略或改寫。

   對話中呈現同一份內容（略去 `<!-- gate: … -->` 註解），一次 `AskUserQuestion`：核准（建議）／要求修改／取消，選項描述加「有疑問請先在對話問，不要在這裡選」。使用者在對話提問時回答後再問一次，定稿內容不重貼。
5. **核准**：使用者核准後執行 `node "${CLAUDE_PLUGIN_ROOT}/scripts/verify-plan.mjs" prepare <workspace>/.strucmed/plans/<draft_id>/publish-plan.md --by <user_id>`（離線 `--by local`）。prepare 會自己把「## 核准」段填成 Approved、寫入核准時間與核准者，**不要手填** `Approved-At`／`Approved-By`。沒有這一步，hooks 會阻擋第二次呼叫。使用者沒有核准就不要執行 prepare；核准後不再改定稿檔。

## 執行

6. **先說一句會跳幾頁確認**：沒有待新建字典時「接下來會在瀏覽器開一頁確認，列出這次的全部寫入，按一次即可」；有待新建字典時「會開兩頁：先確認字典（與補述），字典建好後再確認範本」（範本的 plan 要等字典有 id 才拿得到）。離線不用說。
   **token 快過期時先重取**：第二次呼叫前，若該項的第一次呼叫已超過 8 分鐘（`confirm_token` 10 分鐘失效），先重新做第一次呼叫；plan 與定稿檔相同就直接帶新的 `confirm_token` 做第二次呼叫，不必重核准，已在確認頁按過的同一份內容也不會再開頁；不同才 `Revision` +1 重新呈現。
   依序（`PublishWorkflow.md` §4）：字典新建（`online_dictionary_batch`／`create`）→ 補述（`online_dictionary_memo_batch`：同一份 `items`、`draft_id`、plan 的 `etags`）→ 範本（更新帶 `if_match`），各做第二次呼叫。離線只有 `form_export` 第二次呼叫。
   - 有 `pending-fhir.json` 時：字典完成後，把新字典的 `{ dic_id, fhir }` 併進 `memo-items.json`，重新做補述的第一次呼叫，plan 與定稿檔比對後才做第二次呼叫（`PublishWorkflow.md` §4 第 2 步）；`reused` 的字典不併入，列給使用者決定。
   - 有建字典時：字典完成後才做範本的第一次呼叫，plan 與「### 上架」比對。這是 G2 核准後的第一次呼叫，一樣只取計畫：先再說一次「這次只產生計畫，不寫入；若被權限擋下請允許」。相同就原樣列給使用者、接著第二次呼叫；不同就停下來，`Revision` +1 重新呈現。
   - 第二次呼叫會在瀏覽器開啟「寫入確認頁」（MCP 2.3.0 起），呼叫內最多等約 2 分鐘。**同一個 draft 已取得計畫的寫入列在同一頁**（MCP 2.14.0，回傳 `bundled` 是頁上的項數），使用者按一次就涵蓋全部，其餘幾項的第二次呼叫直接寫入、不再開頁。回 `pending`（附 `approve_url`）時**先不要問使用者**：直接帶同一個 `confirm_token` 再呼叫一次（再等約 2 分鐘）；仍是 `pending` 才請使用者在頁面核對站台、登入者、資料夾與名稱後按「確認寫入」，按完回到對話說一聲。**不要替使用者確認、不要自己開啟或操作確認頁**；回 `E_REJECTED`（使用者按取消，頁上全部都不寫）就停止，需要時重新取得計畫。確認頁被關掉時把 `approve_url` 給使用者重開（`PublishWorkflow.md` §4）。
   - flag `browserApprove: false` 時不開那一頁、不回 `pending`，第二次呼叫直接寫入：兩段式與 G2 不變，但要在對話中說一次「這次寫入不會開瀏覽器確認頁」，`W_NO_BROWSER_APPROVE` 已經在定稿檔的「### 警告」裡（`SecurityInvariants.md` 第 2 條）。不要改用 `AskUserQuestion` 當替代閘門（Codex、Antigravity 沒有這個 tool），可攜的第二道是 AI 工具自己的工具呼叫核准提示。
   - 補述回 `E_CONFLICT` 時以 `details.stale` 合併後重取 plan 並重新給使用者確認（不影響已完成的步驟）。token 過期就重新第一次呼叫，plan 相同時定稿檔不用改。錯誤依 `PublishWorkflow.md` §4 處理；範本的 `E_UPSTREAM` 帶 `pending` 時**不要重試**；字典寫入失敗（`pending_left` 非空或 `E_UPSTREAM`）照回傳的 `next` 重做第一次呼叫，plan 與定稿相同時不必重核准。
7. **收尾**：`online_template_get`（`save: true`，只回摘要）取回確認名稱、捷徑、作業別與控制項數；更新另跑 `online_template_versions`。最後交付（`PublishWorkflow.md` §5，≤ 15 行）：有 embed 區塊時加一行「嵌入頁要在站台實測」並給步驟（`references/EmbedPageContract.md` §5；本機預覽頁不載入外部 iframe），使用者測完回報的結果才寫成已驗證；有體系升級建議時註明「請轉給體系字典管理者在字典頁升級；升級不改 id，這次上架的表單不用改」。

## 不做

- 不呼叫 trash、字典刪除、硬刪除；不寫 `sys`；不升級或降級字典（沒有這個工具，由體系字典管理者在字典頁操作）；不改既有字典的 desc。
- 不在核准前呼叫任何帶 `confirm_token` 的 tool。
- 不把 plan 摘要改寫後呈現：定稿檔與對話中的內容必須與 tool 回傳的 `plan` 一致。
