---
name: compose-form
description: >
  母表單＋子表單：把一張大表單拆成幾張子表單，母表單的段落雙擊開子表單、填完帶回文字。依序建立並上架子表單（新建或沿用既有範本）→ 母表單段落綁定子表單範本 ID 與字典 →
  online_subform_check 確認子表單存在且只有一層 → 母表單經定稿閘門 G2 上架。USE WHEN 使用者說「母表單」「子表單」「父表單」「拆成幾張子表單」「大表單呼叫子表單」「雙擊開另一張表單」
  「在段落綁定子表單／指定子表單」。只做單張表單用 create-form／edit-form。不處理：刪除或覆寫線上表單、子表單裡再綁子表單（平台只支援一層）、病人資料。
user-invocable: true
argument-hint: "<母表單目的，或：改版 <母表單範本ID>>"
allowed-tools: Read, Write, Edit, Glob, Grep, AskUserQuestion, Task, Bash(node *), mcp__strucmed__form_create, mcp__strucmed__form_preview, mcp__strucmed__form_validate, mcp__strucmed__formula_check, mcp__strucmed__form_add_area, mcp__strucmed__form_add_control, mcp__strucmed__form_update_control, mcp__strucmed__form_update_area, mcp__strucmed__form_update_meta, mcp__strucmed__form_move_control, mcp__strucmed__form_remove_control, mcp__strucmed__form_remove_area, mcp__strucmed__form_set_script, mcp__strucmed__form_fields, mcp__strucmed__form_review_read, mcp__strucmed__dictionary_load, mcp__strucmed__dictionary_search, mcp__strucmed__dictionary_suggest, mcp__strucmed__dictionary_memo_check, mcp__strucmed__dictionary_plan_export, mcp__strucmed__dictionary_plan_import, mcp__strucmed__online_dictionary_search, mcp__strucmed__online_dictionary_usage, mcp__strucmed__online_me, mcp__strucmed__form_import, mcp__strucmed__online_template_get, mcp__strucmed__online_folder_list, mcp__strucmed__form_build, mcp__strucmed__online_subform_check, mcp__strucmed__online_features, mcp__strucmed__form_export, mcp__plugin_strucmed_strucmed__form_create, mcp__plugin_strucmed_strucmed__form_preview, mcp__plugin_strucmed_strucmed__form_validate, mcp__plugin_strucmed_strucmed__formula_check, mcp__plugin_strucmed_strucmed__form_add_area, mcp__plugin_strucmed_strucmed__form_add_control, mcp__plugin_strucmed_strucmed__form_update_control, mcp__plugin_strucmed_strucmed__form_update_area, mcp__plugin_strucmed_strucmed__form_update_meta, mcp__plugin_strucmed_strucmed__form_move_control, mcp__plugin_strucmed_strucmed__form_remove_control, mcp__plugin_strucmed_strucmed__form_remove_area, mcp__plugin_strucmed_strucmed__form_set_script, mcp__plugin_strucmed_strucmed__form_fields, mcp__plugin_strucmed_strucmed__form_review_read, mcp__plugin_strucmed_strucmed__dictionary_load, mcp__plugin_strucmed_strucmed__dictionary_search, mcp__plugin_strucmed_strucmed__dictionary_suggest, mcp__plugin_strucmed_strucmed__dictionary_memo_check, mcp__plugin_strucmed_strucmed__dictionary_plan_export, mcp__plugin_strucmed_strucmed__dictionary_plan_import, mcp__plugin_strucmed_strucmed__online_dictionary_search, mcp__plugin_strucmed_strucmed__online_dictionary_usage, mcp__plugin_strucmed_strucmed__online_me, mcp__plugin_strucmed_strucmed__form_import, mcp__plugin_strucmed_strucmed__online_template_get, mcp__plugin_strucmed_strucmed__online_folder_list, mcp__plugin_strucmed_strucmed__form_build, mcp__plugin_strucmed_strucmed__online_subform_check, mcp__plugin_strucmed_strucmed__online_features, mcp__plugin_strucmed_strucmed__form_export
---

# compose-form

> `${CLAUDE_PLUGIN_ROOT}`＝plugin 根目錄。Codex 等不展開這個變數的工具：改用本 SKILL.md 所在 `skills/` 目錄的上一層（Codex 的 skill roots 表列出 `skills/` 的絕對路徑）。
> **不要 `cd`**：工作區＝工作目錄，`.strucmed/`、hooks、`preview.mjs` 都靠它找檔案。Bash 一律寫絕對路徑（`<workspace>/.strucmed/…`），`cd` 之後 hook 會找不到定稿檔。

本 skill 只負責**組合**：拆分、順序、ID 回填、子表單檢查、交付。每一張表單本身的設計、審閱迴圈、定稿 G2 照 `create-form`（新表單）或 `edit-form`（改版）做，不另立一套。
規則：`references/SubformRules.md`（平台行為、設計規則、MCP 用法、實測清單）。閘門：`references/Gates.md`。

## 1. 流程

```
階段 1 需求與拆分（一次 AskUserQuestion）→ 寫組合計畫 compose-plan.md（不是閘門）
階段 2 子表單：逐張 create-form（或沿用既有範本）→ 各自審閱 → 各自 G2 上架 → 範本 ID 回填組合計畫
階段 3 母表單：create-form／edit-form，段落帶 from_template_id＋字典 → 審閱迴圈
▶ 階段 4 母表單定稿：online_subform_check 無 error → G2（定稿檔加「### 子表單」）→ 上架
階段 5 交付（含上架後實測清單）
```

- **需要線上模式**：子表單要先上架才有範本 ID。未登入先載入 `connect-strucmed`。使用者堅持離線時：子表單以 `form_export` 輸出，請使用者匯入編輯器、保存後把 Option 面板的 sheetID 告訴你，再建母表單；母表單一樣離線輸出，`online_subform_check` 改由使用者在編輯器確認（交付時註明「子表單未經工具檢查」）。
- **每張上架都是一次 G2**：每張子表單與母表單各自核准，不合併成一次（定稿檔與 hooks 以 draft 為單位）。開始前先告訴使用者總共會有幾次核准。
- 對話長度照 `create-form` §1；組合層級另外只多兩種訊息：組合計畫摘要（≤ 10 行）與每張子表單上架後的一行進度（「子表單 2/4 已上架：壓傷評估 T-…」）。

## 2. 階段 1：需求與拆分

| 輸入 | 必要 | 備註 |
|---|---|---|
| 母表單目的 | ✓ | 臨床情境、要回 HIS 的文字；**新建或改版**（改版要範本 ID 或 `.htm`） |
| 子表單清單 | ✓ | 每張：名稱、用途、**新建／沿用既有（範本 ID）／改版既有（範本 ID）**。使用者只給一份大表單需求時，由你提拆法（一個主題一張，≤ 12 個存檔欄位、≤ 3 個區塊；`SubformRules.md` §2-9），放進選項讓使用者挑 |
| 段落位置 | ✓ | 每張子表單掛在母表單哪個段落（說明文字），在哪個區塊；可以推得就不問 |
| 段落字典 | 不問 | 每個段落一本，照 `SubformRules.md` §2-2 命名，列在組合計畫；有既有字典可綁時照 `create-form` 的字典流程 |
| 上架、作業別、資料夾 | 母表單 ✓ | 子表單預設：同母表單的資料夾、**不設作業別**、不設捷徑（要 F4 叫得出來才設）；母表單照 `create-form` §2 |
| 其他（HIS 文字鍵、AI、嵌入頁…） | 照 `create-form` §2 | 只問母表單與子表單真的有的項目 |

一次 `AskUserQuestion` 問完（最多 4 題，其餘採建議值並標預設）。拆分建議的選項說明要寫清楚取捨：「子表單可以單獨維護、單獨存檔、帶出上次紀錄；只支援一層；每個段落要一本字典；離線預覽開不了子表單」。

沿用或改版既有子表單時，先 `online_template_get`（`save: true`，只看摘要）確認存在、名稱對；要確認它沒有再綁子表單，等母表單建好用 `online_subform_check` 一次檢查。

然後寫組合計畫 `<workspace>/.strucmed/plans/<母表單 slug>/compose-plan.md`（不是閘門、不核准，隨進度更新）：

```markdown
# <母表單名稱> 組合計畫
母表單：新建（或改版 T-…）；資料夾 科部（dpt／33F00）；作業別 住
| # | 子表單 | 來源 | 母表單段落（區塊／說明文字） | 段落字典 | 範本 ID | 狀態 |
|---|---|---|---|---|---|---|
| S1 | 跌倒評估 | 新建 | 護理評估／跌倒評估： | 新建：入院評估-跌倒評估 | （上架後回填） | 待建 |
| S2 | 營養篩檢 | 沿用 T-8812 | 護理評估／營養篩檢： | 新建：入院評估-營養篩檢 | T-8812 | 已存在 |
母表單 draft：（建好回填）；online_subform_check：（回填結果）
```

摘要給使用者 ≤ 10 行：幾張子表單（新建 n、沿用 m）、母表單幾個段落綁定、總共幾次核准。說完直接往下做，不等核准。

## 3. 階段 2：子表單

依組合計畫順序逐張做，**一次一張**（itemid 與 draft 各自獨立，但使用者一次只審一張）：

1. **新建**：載入 `create-form`，需求帶入組合計畫該列（名稱、用途、資料夾、作業別「不設」、`SubformRules.md` §2 的 4–6 條告訴 planner：子表單裡不放綁子表單的段落、至少一個區塊回傳文字），照它的流程走到 G2 與上架。符合小表單捷徑時用捷徑。
2. **改版既有**：載入 `edit-form`（來源 `online_template_get(save:true)`），走到 G2 與 `online_template_update`。
3. **沿用既有**：不建，狀態寫「已存在」。
4. 上架回來的 `template_id` 回填組合計畫，狀態改「已上架」，對話一行進度。

使用者在某張子表單選「取消」：問一次要跳過這張（母表單那個段落改成一般段落，或 `from_template: true` 讓 HIS 雙擊時從清單選）還是整個停止；停止時已上架的子表單留在線上，組合計畫記下進度，之後可以從這裡接著做。

## 4. 階段 3：母表單

1. 新建 → 載入 `create-form`；改版 → 載入 `edit-form`。交給 planner 的需求多帶組合計畫，請它在草案「### 結構」照 `SubformRules.md` §4 寫段落列（textarea、字典、備註 `子表單→<範本 ID>`）。改版時已存在的段落用 `form_update_control`（`changes.from_template_id`、`changes.dictionary`）綁定，不必刪了重加。
2. builder 以 `form_build` 建置時，段落的 `control` 帶 `from_template_id` 與 `dictionary`（工具會擋沒有字典、放在動態表格的段落）。
3. 審閱迴圈照常。預覽頁上雙擊段落**開不了子表單**：事先告訴使用者，這一項留到上架後實測（`SubformRules.md` §5）。
4. 母表單 draft 回填組合計畫。

## 5. 階段 4：母表單定稿

1. `online_subform_check`（`draft_id`）。有 error（`E_SUBFORM_MISSING`、`E_SUBFORM_NESTED`…）就先處理：缺的子表單回階段 2 建；巢狀的請使用者決定改子表單（`edit-form` 拿掉它的綁定）或換一張。warning 帶進定稿檔。結果一句話回填組合計畫。
2. 照 `create-form` §5／`edit-form` 的定稿步驟載入 `publish-form`。定稿檔「### 驗證結果」之後加一段：

```markdown
### 子表單
| 段落 | 子表單 | 範本 ID | 檢查 |
|---|---|---|---|
| #12 跌倒評估： | 跌倒評估 | T-9001 | ok（回傳文字） |
- online_subform_check：error 0、warning n（本文在「### 警告」）
- 離線預覽開不了子表單：上架後依 SubformRules §5 實測
```

3. G2 核准後上架。母表單之後若再改了任何子表單綁定，要重跑第 1 步。

## 6. 階段 5：交付

≤ 15 行，照 `create-form` §6，另加：

1. 組合結果：母表單範本 ID；每張子表單一行（名稱、範本 ID、新建／沿用、掛在哪個段落）；組合計畫路徑。
2. `W_SUBFORM_BINDING` 必列，並附 `SubformRules.md` §5 的實測步驟（5 行內）；沒實測就寫「子表單綁定未實測」。
3. 子表單不設作業別時說一句：子表單只從母表單開，不會出現在 HIS 清單。
4. 段落字典：每本都要有補述（說明它是哪張子表單的段落）；沒補的建議之後用 `dictionary-assist` 模式 3。
