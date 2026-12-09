# 子表單綁定（母表單＋子表單）

母表單的段落輸入框（textarea）勾「指定子表單」後，HIS 內雙擊這個段落就開子表單；子表單填完存檔，文字帶回這個段落。用來把一張大表單拆成幾張可以單獨維護、單獨存檔的子表單。

本檔是 `compose-form`、`create-form`、`edit-form` 與子代理共用的規則。平台依據：編輯器 `web/js/scripts.js`（屬性面板「指定子表單」）、runtime `web/js/TempHtml.js`（雙擊、`LoadReadonlyChildTemplate`）。

## 1. 平台行為

| 項目 | 行為 |
|---|---|
| 開啟 | 母表單段落雙擊 → 開子表單（畫面加灰框）。段落有文字時雙擊＝重新開子表單編輯 |
| 段落 | 唯讀（灰底），文字只能由子表單帶回；按 Delete／Backspace 清空 |
| 子表單存檔 | 預設帶出該病人前一筆紀錄；「覆寫」覆蓋前一筆（前一筆不是本人建立時改為新增），「新增」一律新增 |
| 紀錄對回母表單 | 子表單紀錄以母表單段落的**字典 ID** 當 `recType` 存檔。所以段落**一定要綁字典**，編輯器沒設字典會擋存檔（「欄位有綁定子表單，存檔前請設定字典」） |
| 指定哪一張 | `fromTemplateID`＝子表單的範本 ID（sheetID）。空白＝雙擊時從子表單清單選（同 F4） |
| 只支援一層 | 子表單裡雙擊「指定子表單」段落、按 F4 都會被擋（「子表單內不支持…」） |
| 隨選子表單（F4） | 一般段落按 F4、輸入 `/代碼 `、門診範本 `##sheetID##` 也能叫出子表單，**不需要**事先綁定；本檔只處理「綁定」 |
| AI 小助手方案 | 不能隨選子表單（GitBook〈表單使用概論〉） |
| 離線預覽 | 開不了子表單（runtime 要向站台取紀錄）。只能在站台編輯器的表單預覽或 HIS 實測 |

## 2. 設計規則

1. **子表單先上架，母表單後綁**。母表單要寫進子表單的範本 ID，所以子表單必須先上架（或使用者先匯入編輯器，從 Option 面板抄 sheetID 給你）。
2. **每個綁定的段落各綁一本字典**，不共用。字典名稱建議「<母表單簡稱>-<子表單名稱>」，`desc` 寫「段落：雙擊開 <子表單名稱> 子表單」，補述 `func` 寫子表單用途、`interop` 寫「值是子表單帶回的文字；結構化資料在子表單自己的字典」。同一本字典給兩個段落時，子表單紀錄會互相覆蓋。
3. **段落不能放在動態表格**（動態表格的欄位不能綁字典、每一列共用 itemid）。文字區塊、固定表格、頁籤都可以。
4. **子表單不能再綁子表單**。子表單裡要再細分，改成子表單內的頁籤或區塊。
5. **子表單至少有一個區塊勾「回傳文字」**，不然雙擊填完帶不回文字。
6. **子表單通常不設作業別**：它從母表單開，不必出現在 HIS 清單；使用者也要能用 F4 叫出時才設捷徑。
7. **資料夾**：正式使用時子表單和母表單放同一層資料夾（科部 `dpt` 或次專 `sub`）。放在個人資料夾 `usr` 的子表單，其他醫師開不開得到尚未實測，只用於測試。
8. **非病人表單**（struNote）綁子表單尚未在平台實測（`W_SUBFORM_NOPATIENT`），上架後先實測再交付。子表單是非病人表單、母表單是病人表單時，子表單紀錄會以病人的病歷號存檔（`W_SUBFORM_CHILD_NOPATIENT`）。
9. **大小**：子表單建議 ≤ 12 個存檔欄位、≤ 3 個區塊（`create-form` 的小表單捷徑），一張子表單一個主題（例：跌倒評估、壓傷評估、營養篩檢）。

## 3. MCP 用法

| 動作 | 工具與參數 |
|---|---|
| 新增綁定的段落 | `form_add_control`（或 `form_build` 的 `controls[]`）：`control: { datatype: "textarea", from_template_id: "<子表單範本 ID>", dictionary: { name, comment } 或 { id } }` |
| 雙擊時從清單選 | `control.from_template: true`，不給 `from_template_id` |
| 改綁或改成清單選 | `form_update_control`：`changes.from_template_id`（改 ID）、`changes.from_template: true`＋`from_template_id: ""`（改成清單選） |
| 解除綁定 | `form_update_control`：`changes.from_template: false` |
| 檢查子表單 | `online_subform_check`（`draft_id`；唯讀）：每個綁定回 `ok`／`missing`／`forbidden`／`picker`，並檢查巢狀、回傳文字、非病人表單 |
| 看綁定 | `form_fields` 每欄的 `subform: { template_id }`；`form_export` 的 manifest「## 子表單綁定」 |

工具在寫入前就拒絕：沒有字典（`E_INVALID_INPUT`）、放進動態表格（`E_UNSUPPORTED_DATATYPE`）、ID 格式不對、非 textarea。`form_validate` 的碼：

| 碼 | 意思 | 處理 |
|---|---|---|
| `E_SUBFORM_DICT` | 綁定的段落沒有字典 | `form_update_control` 綁字典 |
| `E_SUBFORM_IN_TABLE` | 段落在動態表格內 | 移到文字區塊、固定表格或頁籤 |
| `E_SUBFORM_ID` | 範本 ID 格式不對 | 改正 ID |
| `E_SUBFORM_SELF` | 綁到這張表單自己 | 改正 ID |
| `W_SUBFORM_BINDING` | 列出所有綁定，提醒離線預覽開不了子表單 | 交付時必列，上架前跑 `online_subform_check` |
| `W_SUBFORM_NOPATIENT` | 非病人表單綁子表單 | 上架後先實測 |

`online_subform_check` 的碼：`E_SUBFORM_MISSING`（站台沒有這張範本）、`E_SUBFORM_NESTED`（子表單又綁了子表單）、`E_SUBFORM_SELF`、`E_SUBFORM_ID` 是 error，要先處理；`W_SUBFORM_FORBIDDEN`（登入者讀不到）、`W_SUBFORM_NO_TEXT`（子表單沒有回傳文字）、`W_SUBFORM_CHILD_NOPATIENT`、`W_SUBFORM_PICKER`（雙擊時從清單選）列進定稿檔「### 警告」。

原表單（改版來源）既有的綁定 `form_import` 原樣保留；`form_validate` 對沒改到的綁定只列 warning（「原表單既有」）。

## 4. 草案寫法

「### 結構」的段落列：datatype 寫 `textarea`，字典欄照常寫，備註欄寫 `子表單→<範本 ID>`（還沒上架的子表單寫 `子表單→<子表單草案名稱>（待上架）`，上架後回填 ID 再建母表單；雙擊時從清單選寫 `子表單→清單選`）。

## 5. 上架後實測（交付必列）

離線預覽開不了子表單，母表單上架後請使用者在站台編輯器的表單預覽或 HIS 開一次，依序確認：

1. 雙擊每個子表單段落，開到的是對的子表單。
2. 填子表單 →「新增紀錄」→ 回到母表單，段落帶回文字，而且是唯讀。
3. 再雙擊同一段落：帶出剛才那筆紀錄；改值後「覆寫紀錄」，母表單段落文字更新。
4. 母表單存檔後重開：段落文字還在。
5. （有作業別時）在 HIS 內實際走一次，HIS 文字輸出含子表單帶回的文字。

沒實測就在交付寫「子表單綁定未實測」。
