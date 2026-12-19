---
name: build-case-app
description: >
  與 AI 共同製作 StrucMed「個案管理 APP」：在 struNote 的個案管理模式（<站台>/note/?case=<編號>）上，從需求一次問完 →
  設計收案表單與評估表單（各走 create-form 的草案、預覽、定稿 G2 與上架）→ 建立或改版個管計畫（online_case_workspace_create／update，兩段式）→
  交付開啟網址與站台測試清單。USE WHEN 使用者說「個案管理」「個管計畫」「收案後追蹤」「每天記一筆」「個管師看自己的個案」「OPAT」「做一個像 note/?case 的 APP」，
  或要改既有個管計畫（加評估表單、改清單欄位、改名稱）。不處理：個案清單、總覽、病人紀錄與成員名單的讀寫（平台對 plugin 一律 403，請使用者在 struNote 操作）、
  站台設定（V2:Cases:*）、部署、病人資料。
user-invocable: true
argument-hint: "<個管需求，例如：OPAT 收案後每天記錄施打> | 改版 <個管計畫編號>"
allowed-tools: Read, Write, Edit, AskUserQuestion, Task, Bash(node *)
---

# build-case-app（個案管理 APP）

> **不要 `cd`**：工作區＝工作目錄，`.strucmed/`、hooks、`preview.mjs` 都靠它找檔案。Bash 一律寫絕對路徑（`<workspace>/.strucmed/…`）。

個案管理 APP 不產生程式：它是 struNote 的個案管理模式＋一個「個管計畫」設定（收案表單＋評估表單＋欄位對應＋成員）。這個 skill 負責把**表單**和**設定**做對。

規則：`references/CaseAppPatterns.md`（設計樣式、OPAT 範例、測試清單）、`references/AppBuildWorkflow.md`「個案管理」（設定對照與可見範圍）、`references/SecurityInvariants.md`；表單流程沿用 `create-form`、`publish-form`。

## 0. 前提（每次先做）

1. 線上登入：`online_me`；未登入載入 `connect-strucmed`。個案管理只能線上做（個管計畫存在站台）。
2. `online_case_workspaces`：
   - 回錯誤（HTTP 403 `E_NOT_ENABLED`）→ 站台沒開個案管理。告訴使用者請站台管理者在 `appsettings.Production.json` 設 `V2:Cases:Enabled: true`，**停止**，不要繼續設計表單。
   - `can_create: false` → 登入者不能建立。說明要請管理者把工號加進 `V2:Cases:Creators`；表單仍可先做、先上架，建立留到開通後。
   - 有現成的個管計畫且使用者要「改」→ 跳到 §4（改版）。
3. 站台是院外時提醒：個管計畫要院內外互通，兩個站台都要開 `V2:Cases:Enabled` 並設 `Storage=shared`（由管理者決定，plugin 不處理）。

## 1. 需求一次問完

用 `AskUserQuestion` 或一則訊息**一次**問完 `CaseAppPatterns.md` §1 的問題，缺什麼問什麼，已經講過的不要再問：

- 收案：何時、誰收案？收案表單要記哪些資料（越少越好）？
- 評估：多久記一次（每天、每次回診）、誰記、在哪裡記（struNote 行動 APP、HIS 護理表單）？一張或幾張評估表單？
- 收案狀態的值（預設「收案中／已結案」）；要不要個管師欄位（填工號，讓非成員看到自己負責的個案）？
- 個案清單與總覽每列要看的 3 個欄位（例如起始日、預計療程天數、主要用藥）。
- 要不要口述＋AI 擷取（錄音轉文字 → LLM 填欄位）；資料可以送到哪裡（院內 LlmGateway／語音服務）。
- 個管計畫名稱；放個人資料夾先測（預設）或給科部。

使用者說「最小測試」「去掉繁瑣選項」時照 `CaseAppPatterns.md` §2 的最小樣式，不要自行加欄位。

## 2. 設計並上架兩類表單

把 §1 的答案寫成**兩份**需求，依序各走一次 `create-form`（先收案表單、再評估表單；有多張評估表單就逐張）。交給 `create-form` 的需求要**加上**下列個案管理的必要條件（`CaseAppPatterns.md` §3），planner 才會把欄位與字典做對：

| 表單 | 必要條件 |
|---|---|
| 收案表單 | 病人表單；「收案狀態」綁字典（select 或 radio，值固定，已結案的值要含「結案／結束／終止／取消／退出」）；清單欄位各綁字典；要個管師時加 textbox 綁字典（值是工號） |
| 每張評估表單 | 病人表單；「收案編號」textbox 綁**同一本**字典（說明文字「收案編號（自動帶入）」、不必填、不送給 AI、不回 HIS 文字）；**不要**加記錄者、記錄時間欄位（紀錄自帶建立者與存檔時間） |

- 字典名稱以科部或計畫前綴命名（例如 `OPAT收案狀態`、`OPAT收案編號`），讓同一個計畫的字典排在一起，也避免撞名。
- 兩張表單在同一次對話裡可以平行審閱：收案表單送出預覽後就開始規劃評估表單，使用者看完一起說「定稿」。
- 定稿 G2 與上架照 `publish-form`（每張表單各有自己的定稿檔與寫入確認頁）。預設放個人資料夾（`usr`）、不設捷徑與作業別：個案管理從 struNote 開，不需要出現在 HIS 清單。
- 記下兩張表單的**範本 ID** 與實際綁定的**字典名稱**（以 `form_fields` 或 `online_template_get` 查回的為準，不憑記憶）。

## 3. 建立個管計畫

1. `online_case_workspace_create`（第一次，不帶 `confirm_token`）：`name`、`intake_template_id`、`forms[]`（`name` 可省略，伺服器用範本名稱）、`status_field`、`manager_field`、`case_no_field`、`list_fields`（≤3）。
2. 把 `plan`（含 `notes`）原樣給使用者看；`notes` 有「沒有設定收案編號欄位」之類的提醒時講清楚影響。這一步就是閘門，不另寫 app-plan.md。
3. 使用者同意 → 帶 `confirm_token` 第二次呼叫；回 `pending` 時請使用者到瀏覽器確認頁按「確認寫入」，再呼叫一次。**不要替使用者確認**。
4. 回傳的 `open_url`（`<站台>/note/?case=<編號>`）交給使用者。

## 4. 改版既有個管計畫

使用者要加評估表單、換清單欄位、改名稱、補收案編號欄位時：

1. `online_case_workspaces`（帶 `id`）讀現值，確認登入者是主持人（`role: owner`）；不是主持人就請主持人操作，或請主持人在 struNote 轉移主持人。
2. 新的評估表單先照 §2 做好並上架。
3. `online_case_workspace_update`：只傳要改的參數（`add_forms`／`remove_forms` 或完整的 `forms`、`list_fields`、`case_no_field`…），其餘沿用現值。plan 的 `changes` 原樣給使用者看，同意後兩段式送出。
4. 收案表單不能換：要換就另建一個個管計畫（舊的紀錄留在原計畫）。

## 5. 交付與站台測試

回報（≤ 15 行）：

- 個管計畫名稱、編號、`open_url`；兩張表單的名稱、範本 ID、rev、資料夾。
- 欄位對應表（收案狀態、個管師、收案編號、清單欄位 → 字典名稱）。
- `W_AI_DATAFLOW`（有口述＋AI 時）；匯入後不要按「重新編號」。
- **測試清單**照 `CaseAppPatterns.md` §5 給使用者，由使用者在站台實測：plugin 讀不到個案清單、總覽與病人紀錄，**不要**說「已驗證」，也不要用瀏覽器代替使用者登入或存檔。
- 成員：請主持人在 struNote「成員」頁加入（工號、角色、理由）；成員要開啟或存別人的紀錄，仍受站台 `V2:RuntimeQuery`／`RuntimeSave` 白名單管控。

## 不做

- 不讀寫個案清單、總覽、病人紀錄、成員名單（沒有 tool；平台對 plugin 的 token 回 403），不以瀏覽器、倉儲或其他方式繞過。
- 不改站台設定（`V2:Cases:*`）、不部署、不核發權限。
- 不用真實病人資料測試或舉例；測試請用站台的測試病歷號。
