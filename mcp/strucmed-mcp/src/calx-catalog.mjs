// 計算式與巨集可用函數的目錄與政策分類（v0.2）。
// BUILTIN：jQuery Calx 2.2.8 內建（由 平台 web/assets/js/vendor/jquery-calx-2.2.8 min.js 擷取，
//          test/v02.test.mjs 會在平台 repo 存在時重新比對，防止漂移）。
// RUNTIME：TempHtml.js 以 registerFunction 註冊的擴充函數（平台 web/js/TempHtml.js:269-425）。
// STEP：只在巨集步驟開頭才有效的指令（calcSetval 以 indexOf(...) === 0 判斷，區分大小寫；
//       平台 web/js/TempHtml.js:3804-3877）。它們沒有註冊成 Calx 函數，寫在其他位置會得到 #NAME?。

export const BUILTIN = new Set([
  'ABS', 'ACCRINT', 'ACCRINTM', 'ACOS', 'ACOSH', 'ACOT', 'ACOTH', 'AGGREGATE', 'AMORDEGRC', 'AMORLINC', 'AND',
  'ARABIC', 'ASIN', 'ASINH', 'ATAN', 'ATAN2', 'ATANH', 'AVEDEV', 'AVERAGE', 'AVERAGEA', 'AVERAGEIF', 'AVERAGEIFS',
  'BASE', 'BETADIST', 'BETAINV', 'BIN2DEC', 'BIN2HEX', 'BIN2OCT', 'BINOMDIST', 'BINOMDISTRANGE', 'BINOMINV',
  'BITAND', 'BITLSHIFT', 'BITOR', 'BITRSHIFT', 'BITXOR', 'CEILING', 'CEILINGMATH', 'CEILINGPRECISE', 'CHAR',
  'CHISQDIST', 'CHISQDISTRT', 'CHISQINV', 'CHISQINVRT', 'CHISQTEST', 'CHOOSE', 'CLEAN', 'CODE', 'COMBIN', 'COMBINA',
  'COMPLEX', 'CONCAT', 'CONCATENATE', 'CONFIDENCENORM', 'CONFIDENCET', 'CONVERT', 'CORREL', 'COS', 'COSH', 'COT',
  'COTH', 'COUNT', 'COUNTA', 'COUNTBLANK', 'COUNTIF', 'COUNTIFS', 'COUNTUNIQUE', 'COUPDAYBS', 'COUPDAYS',
  'COUPDAYSNC', 'COUPNCD', 'COUPNUM', 'COUPPCD', 'COVARIANCEP', 'COVARIANCES', 'CSC', 'CSCH', 'CUMIPMT', 'CUMPRINC',
  'DATE', 'DATEDIFF', 'DATEFORMAT', 'DATEVALUE', 'DAY', 'DAYNAME', 'DAYS', 'DAYS360', 'DB', 'DDB', 'DEC2BIN',
  'DEC2HEX', 'DEC2OCT', 'DECIMAL', 'DEGREES', 'DELTA', 'DEVSQ', 'DISC', 'DIVIDE', 'DOLLAR', 'DOLLARDE', 'DOLLARFR',
  'DURATION', 'EDATE', 'EFFECT', 'EOMONTH', 'ERF', 'ERFC', 'ERFCPRECISE', 'ERFPRECISE', 'EVEN', 'EXACT', 'EXP',
  'EXPONDIST', 'FACT', 'FACTDOUBLE', 'FALSE', 'FDIST', 'FDISTRT', 'FIND', 'FINV', 'FINVRT', 'FISHER', 'FISHERINV',
  'FIXED', 'FLOOR', 'FLOORMATH', 'FLOORPRECISE', 'FORECAST', 'FREQUENCY', 'FROMNOW', 'FTEST', 'FV', 'FVSCHEDULE',
  'GAMMA', 'GAMMADIST', 'GAMMAINV', 'GAMMALN', 'GAMMALNPRECISE', 'GAUSS', 'GCD', 'GEOMEAN', 'GESTEP', 'GRAPH',
  'GROWTH', 'HARMEAN', 'HEX2BIN', 'HEX2DEC', 'HEX2OCT', 'HLOOKUP', 'HOUR', 'HTML2TEXT', 'HUMANIZE', 'HYPGEOMDIST',
  'IF', 'IFERROR', 'IFNA', 'IMABS', 'IMAGINARY', 'IMARGUMENT', 'IMCONJUGATE', 'IMCOS', 'IMCOSH', 'IMCOT', 'IMCSC',
  'IMCSCH', 'IMDIV', 'IMEXP', 'IMLN', 'IMLOG10', 'IMLOG2', 'IMPOWER', 'IMPRODUCT', 'IMREAL', 'IMSEC', 'IMSECH',
  'IMSIN', 'IMSINH', 'IMSQRT', 'IMSUB', 'IMSUM', 'IMTAN', 'INT', 'INTERCEPT', 'INTRATE', 'IPMT', 'IRR', 'ISEVEN',
  'ISOCEILING', 'ISODD', 'ISOWEEKNUM', 'ISPMT', 'JOIN', 'KURT', 'LARGE', 'LCM', 'LEFT', 'LEN', 'LINEST', 'LN', 'LOG',
  'LOG10', 'LOGEST', 'LOGNORMDIST', 'LOGNORMINV', 'LOOKUP', 'LOWER', 'MAX', 'MAXA', 'MDURATION', 'MEDIAN', 'MID',
  'MIN', 'MINA', 'MINUTE', 'MIRR', 'MOD', 'MODEMULT', 'MODESNGL', 'MONTH', 'MROUND', 'MULTINOMIAL', 'MULTIPLY',
  'NEGBINOMDIST', 'NETWORKDAYS', 'NETWORKDAYSINTL', 'NOMINAL', 'NORMDIST', 'NORMINV', 'NORMSDIST', 'NORMSINV', 'NOT',
  'NOW', 'NPER', 'NPV', 'NULL', 'NUMBERVALUE', 'OCT2BIN', 'OCT2DEC', 'OCT2HEX', 'ODD', 'ODDFPRICE', 'ODDFYIELD',
  'ODDLPRICE', 'ODDLYIELD', 'OR', 'PDURATION', 'PEARSON', 'PERCENTILEEXC', 'PERCENTILEINC', 'PERCENTRANKEXC',
  'PERCENTRANKINC', 'PERMUT', 'PERMUTATIONA', 'PHI', 'PI', 'PMT', 'POISSONDIST', 'POWER', 'PPMT', 'PRICE',
  'PRICEDISC', 'PRICEMAT', 'PROB', 'PRODUCT', 'PROPER', 'PV', 'QUARTILEEXC', 'QUARTILEINC', 'QUOTIENT', 'RADIANS',
  'RAND', 'RANDBETWEEN', 'RANKAVG', 'RANKEQ', 'RATE', 'RECEIVED', 'REGEXEXTRACT', 'REGEXMATCH', 'REGEXREPLACE',
  'REPLACE', 'REPT', 'RIGHT', 'ROMAN', 'ROUND', 'ROUNDDOWN', 'ROUNDUP', 'RRI', 'RSQ', 'SEARCH', 'SEC', 'SECH',
  'SECOND', 'SERIESSUM', 'SERVER', 'SIGN', 'SIN', 'SINH', 'SKEW', 'SKEWP', 'SLN', 'SLOPE', 'SMALL', 'SPLIT', 'SQRT',
  'SQRTPI', 'STANDARDIZE', 'STDEVA', 'STDEVP', 'STDEVPA', 'STDEVS', 'STEYX', 'SUBSTITUTE', 'SUBTOTAL', 'SUBTRACT',
  'SUM', 'SUMIF', 'SUMIFS', 'SUMPRODUCT', 'SUMSQ', 'SUMX2MY2', 'SUMX2PY2', 'SUMXMY2', 'SWITCH', 'SYD', 'T', 'TAN',
  'TANH', 'TBILLEQ', 'TBILLPRICE', 'TBILLYIELD', 'TDIST', 'TDIST2T', 'TDISTRT', 'TEXT', 'TIME', 'TIMEVALUE', 'TINV',
  'TINV2T', 'TODAY', 'TREND', 'TRIM', 'TRIMA', 'TRIMMEAN', 'TRUE', 'TRUNC', 'TTEST', 'UNICHAR', 'UNICODE', 'UPPER',
  'VALUE', 'VARA', 'VARP', 'VARPA', 'VARS', 'VDB', 'VLOOKUP', 'WEEKDAY', 'WEEKNUM', 'WEIBULLDIST', 'WORKDAY',
  'WORKDAYINTL', 'XIRR', 'XNPV', 'XOR', 'YEAR', 'YEARFRAC', 'YIELD', 'YIELDDISC', 'YIELDMAT', 'ZTEST'
]);

// 政策分類：
//   pure     一般運算，計算式與巨集都可用
//   context  讀取目前使用者／病歷的 header 資訊
//   setting  改變表單行為的設定（可用，但列警告）
//   lookup   讀取病人資料（HIS、倉儲）→ 只能用在巨集，列警告
//   write    寫入其他欄位 → 只能用在巨集
//   ai       送資料到 LLM／ASR → 只能用在巨集，列 AI 資料流
//   forbidden 本工具不產生（任意程式、開網址、存檔、改寫身分或文件 header、連外）
//   custom   CUSTOMFUNC：只允許呼叫同 draft 以 form_set_script 的 lookup 片段定義的函數（flag formScript）；其餘視同 forbidden
//   panel    OPENPANEL(url, title)：只能用在巨集，flag embedArea 開啟時才允許；網址必須是字串字面值且通過 embed 區塊 url 的同一組檢查
//            （E_EMBED_URL／E_EMBED_SCHEME／E_EMBED_HOST／E_EMBED_PII）；flag 關閉時 E_FORBIDDEN_FUNCTION（平台 web/js/TempHtml.js registerFunction）
//   attach   附件容器的函數（flag attachBox）：ATTACHCOUNT(容器id) 回項目數，計算式與巨集都可用；ATTACHTEXT(容器id, 篩選字, 字數上限) 回容器內
//            PDF／試算表／文字／逐字稿的文字，只用在巨集（計算式每次重算都會取一次全文）。第一個參數必須是附件容器的 itemid（平台 web/js/attachbox.js）
export const RUNTIME = {
  ATTACHCOUNT: 'attach', ATTACHTEXT: 'attach',
  CHECKREQUIRED: 'setting', CKAUTOXML: 'setting', CKAUTODWLOOKUP: 'setting', CKAUTOUPLOAD: 'setting', CKIOTOW: 'setting',
  GETTEXT: 'context', GETVALUE: 'context', NOW2: 'context', NOWTIME: 'context',
  G_USERNM: 'context', G_USERID: 'context', G_CHTNO: 'context', G_DEPTNO: 'context', G_OPDNO: 'context',
  GETOPDNO: 'context', GETPACSNO: 'context', GETDEPTNO: 'context', GETUSER: 'context', GETCHTNO: 'context',
  HISQUERY: 'lookup', LOOKUPDW: 'lookup', DWLOOKUP: 'lookup', LOOKUPDEFAULTSETTING: 'lookup', SETLOOKUPDEFAULT: 'lookup',
  LOOKUPIOT: 'lookup', LOADDOC: 'lookup', LOADXML: 'lookup', SETDICTATIONBYID: 'lookup',
  SETVALUEBYID: 'write', APPLYPRESETBYNAME: 'write',
  LLMQUERY: 'ai',
  CUSTOMFUNC: 'custom', OPENPANEL: 'panel', OPENURL: 'forbidden', SAVEDOC: 'forbidden', SETIOTHEADER: 'forbidden',
  S_USERID: 'forbidden', S_DEPTNO: 'forbidden'
};
// 內建函數中需要另外處理的
export const BUILTIN_POLICY = {
  SERVER: 'forbidden',   // 以 ajax 呼叫設定的伺服器
  GRAPH: 'forbidden'     // 需要 flot 繪圖套件，runtime 沒有載入
};
// 巨集步驟指令（區分大小寫的前綴）
// LLMATTACH(id, prompt[, model[, 容器id…]])：附件容器的影像與文件文字連同提示詞送給 LLM；ATTACHTRANSCRIBE(容器id…)：容器內的音檔轉逐字稿（flag attachBox；平台 web/js/TempHtml.js calcSetval）
// TEXTPREVIEW(id[, "auto"])：把目前的報告文字（GetText0）寫進段落輸入框 id，該輸入框本身不進報告文字；"auto"＝欄位變動時自動更新（平台 TempHtml.js 20261212）
// AIRESULT(id)：病人最近一次 AI 推論結果（醫科 LatestAIResult，經 strucmed api/v2/runtime/query/ai-result）填進 id（後續步驟以 A<id> 讀取；平台 TempHtml.js 20261216c，kunjulin/strucmed#344）
export const STEP = { LLMQUERY: 'ai', LLMvision: 'ai', LLMATTACH: 'ai', ATTACHTRANSCRIBE: 'ai', MACRO: 'write', VOICETOTEXT: 'ai', TEXTPREVIEW: 'write', AIRESULT: 'lookup' };
// AIRESULT 需要的平台版本（TempHtml.js）
export const AIRESULT_RUNTIME_VER = '20261216c';

// runtime 載入計算式前，含下列字串（區分大小寫，連字串內也算）的 formula 會被整個換成錯誤訊息
// （平台 web/js/TempHtml.js:4372-4383）
export const FORMULA_REPLACED = ['LLMQUERY(', 'PIPLINE(', 'MACRO(', 'APPLYPRESETBYNAME('];

export function classify(name) {
  const u = String(name).toUpperCase();
  if (RUNTIME[u]) return RUNTIME[u];
  if (BUILTIN_POLICY[u]) return BUILTIN_POLICY[u];
  if (BUILTIN.has(u)) return 'pure';
  return null;   // 未知 → #NAME?
}

// ── LLM 模型（TempHtml.js:1438-1530、990-1030）────────────
// 模型名稱先 toLowerCase；拼錯或已移除的名稱會「靜默」改用預設模型。
export const LLM_MODELS = {
  '': 'Gemma-4-31b（預設，等同 gemma4_31b，只經 Gateway）', tw: 'gemma2', math: 'gemma2', phi4: 'phi4', ph4: 'phi4', medgemma: 'medgemma',
  // 只經院內 LlmGateway（平台 20261124）：沒有直連端點，站台沒啟用 Gateway 時 LLMQUERY 顯示提示、不送出
  nemotron35: 'Nemotron-3.5-Super-VL（只經 Gateway）', tnemotron35: 'Nemotron-3.5-Super-VL（思考，只經 Gateway）',
  'tnemotron35-low': 'Nemotron-3.5-Super-VL（思考 low，只經 Gateway）', 'tnemotron35-medium': 'Nemotron-3.5-Super-VL（思考 medium，只經 Gateway）',
  'tnemotron35-high': 'Nemotron-3.5-Super-VL（思考 high，只經 Gateway）',
  // Gemma 4 31B（平台 20261127，只經 Gateway）；gemma4_31b／tgemma4_31b 是 20260905 移除的舊代號，平台沿用同一組名稱
  gemma4_31b: 'Gemma-4-31b（只經 Gateway）', tgemma4_31b: 'Gemma-4-31b（思考，只經 Gateway）',
  'tgemma4_31b-low': 'Gemma-4-31b（思考 low，只經 Gateway）', 'tgemma4_31b-medium': 'Gemma-4-31b（思考 medium，只經 Gateway）',
  'tgemma4_31b-high': 'Gemma-4-31b（思考 high，只經 Gateway）',
};
// 沒寫 model、LLM 控制項（action2）、拼錯的名稱實際使用的代號（平台 TempHtml.js LLM_DEFAULT_MODEL、attachbox.js VISION_DEFAULT，20261225）
export const LLM_DEFAULT_MODEL = 'gemma4_31b';
export const LLM_DEFAULT_RUNTIME_VER = '20261225';
// 停用模型：醫科 2026-12-27 停止 Qwen 系列、llama3.1:8b、gemma3、gemma3:12b 的服務（gpt-oss 等更早的代號原本就導向 Qwen）。
//   - 仍認得這些代號（不是未知模型），只為了讀既有表單時給出改寫建議
//   - 本次新增／修改的巨集 → 停用日之前 E_LLM_MODEL_SUNSET，停用日（台灣時間 00:00）起 E_LLM_MODEL_DEPRECATED
//   - 原表單既有、沒動到的 → 一律 W_LLM_MODEL_SUNSET（validate.mjs）：平台 20261225 起執行時自動改用 replace 的代號，不改也能執行
// 要調整日期或替代寫法只改這裡。replace：代號 → 替代代號，與平台 TempHtml.js llmModelCode() 相同
export const LLM_SUNSET = {
  date: '2026-12-27',
  family: 'Qwen 系列、llama3.1:8b、gemma3、gemma3:12b',
  gateway_models: ['Qwen3.6:27B', 'qwen3:32b', 'llama3.1:8b-instruct-q8_0', 'gemma3:latest', 'gemma3:12b'],
  replace: {
    gemma3: 'gemma4_31b', gemma3_12b: 'gemma4_31b',
    qwen3627b: 'gemma4_31b', qwen332b: 'gemma4_31b', qwen3a3b: 'gemma4_31b', '70b': 'gemma4_31b',
    tqwen3627b: 'tgemma4_31b', 'tqwen3627b-low': 'tgemma4_31b-low', 'tqwen3627b-medium': 'tgemma4_31b-medium', 'tqwen3627b-high': 'tgemma4_31b-high',
    tqwen332b: 'tgemma4_31b', tqwen3a3b: 'tgemma4_31b',
    ...Object.fromEntries(['gpt-oss-120b', 'gpt-oss-20b'].flatMap(b => ['', '-low', '-medium', '-high'].map(s => [b + s, 'tgemma4_31b'])))
  }
};
// LLMATTACH 另外認得閘道的模型名稱寫法（平台 attachbox.js RETIRED_MODELS、RETIRED_THINKING）
const ATTACH_RETIRED = /^(gemma3([_:].*)?|t?qwen3.*|70b|llama3\.1.*|gpt-oss.*)$/;
const ATTACH_RETIRED_THINKING = /^(tqwen3.*|gpt-oss-.*)$/;
// 停用日是否已到（now 可由 policy.now 帶入，測試用；預設現在時間）
export function sunsetPassed(now) {
  const t = now ? new Date(now).getTime() : Date.now();
  return t >= Date.parse(`${LLM_SUNSET.date}T00:00:00+08:00`);
}
// 代號或閘道模型 id 是否為停用模型；回 { replacement } 或 null。
// LLMvision 沒有思考版（一律 gemma4_31b）；LLMATTACH 有 tgemma4_31b，但沒有強度後綴
export function sunsetModel(name, fn = 'LLMQUERY') {
  const m = String(name || '').toLowerCase();
  if (!m) return null;
  if (fn === 'LLMATTACH') return ATTACH_RETIRED.test(m) ? { replacement: (ATTACH_RETIRED_THINKING.test(m) ? 't' : '') + LLM_DEFAULT_MODEL } : null;
  const to = Object.hasOwn(LLM_SUNSET.replace, m) ? LLM_SUNSET.replace[m] : LLM_SUNSET.gateway_models.some(g => g.toLowerCase() === m) ? LLM_DEFAULT_MODEL : null;
  if (!to) return null;
  return { replacement: fn === 'LLMvision' ? LLM_DEFAULT_MODEL : to };
}
// 只掛在 LlmGateway 的模型代號（平台 TempHtml.js LLM_GATEWAY_ONLY_MODELS、attachbox.js GATEWAY_VISION_MODELS）：
// 沒有 Gateway 的站台不送出、顯示提示（LLMvision／LLMATTACH 自平台 20261225 起也是；之前改用 gemma3:12b）；請求上限見 GATEWAY_MODEL_MAX_BYTES
export const GATEWAY_ONLY_MODELS = ['nemotron35', 'tnemotron35', 'tnemotron35-low', 'tnemotron35-medium', 'tnemotron35-high',
  'gemma4_31b', 'tgemma4_31b', 'tgemma4_31b-low', 'tgemma4_31b-medium', 'tgemma4_31b-high'];
// Gateway 模型的請求本體上限（平台 attachbox.js GATEWAY_MODEL_TRAITS；Nemotron 上游 8 MiB，2026-11-17 實測；Gemma 4 31B 掛在同一個上游）
export const GATEWAY_MODEL_MAX_BYTES = { 'Nemotron-3.5-Super-VL': 8 * 1024 * 1024, 'Gemma-4-31b': 8 * 1024 * 1024 };
// 思考強度（平台 TempHtml.js 20261127，依醫科 2026-11-26 提供的參數）：思考代號的後綴 → 送給 Gateway 的額外參數。
// 思考開關一律是 chat_template_kwargs.enable_thinking；沒有後綴或 Nemotron 的 -high 只開思考。
//   Nemotron：思考長度「只開思考 > 加 medium_effort > 關閉」，thinking_token_budget 再強制限制長度
//   Gemma 4 31B：reasoning_effort low／medium／high；上游不支援 thinking_token_budget。
//     醫科 2026-11-29：reasoning_effort 在上游是提示詞引導，不強制控制思考量，實測三個值看不出差別；照舊送出（無害）
export const NEMOTRON_LOW_THINKING_BUDGET = 512;
export function thinkingParams(gatewayModel, thinking, effort) {
  const id = String(gatewayModel || '').toLowerCase();
  const isNemotron = id === 'nemotron-3.5-super-vl', isGemma4 = id === 'gemma-4-31b';
  if (!isNemotron && !isGemma4) return null;
  const body = { chat_template_kwargs: { enable_thinking: !!thinking } };
  const e = thinking ? String(effort || '').toLowerCase() : '';
  if (!['low', 'medium', 'high'].includes(e)) return body;
  if (isGemma4) body.reasoning_effort = e;
  else if (e !== 'high') {
    body.chat_template_kwargs.medium_effort = true;
    if (e === 'low') body.thinking_token_budget = NEMOTRON_LOW_THINKING_BUDGET;
  }
  return body;
}
// 停用模型之外的別名（TempHtml.js llmModelCode）
export const LLM_ALIASES = { phi4: 'ph4' };
// 已移除，會落回預設模型（20260905）
export const LLM_REMOVED = ['medgemma:27b', 'gemma3_27b'];
export const VISION_MODELS = { '': 'Gemma-4-31b（預設，等同 gemma4_31b，只經 Gateway）', medgemma: 'medgemma:4b_vision',
  nemotron35: 'Nemotron-3.5-Super-VL（不思考，只經 Gateway）', gemma4_31b: 'Gemma-4-31b（不思考，只經 Gateway）' };
export const ASR_PROVIDERS = ['ASUS'];
// 已下架的語音服務（院內 QWEN 語音服務 2026-10 底下架）：回 E_ASR_PROVIDER 並說明原因
export const ASR_REMOVED = { QWEN: '已於 2026-10 底下架' };
// LLMATTACH 的模型代號（平台 web/js/attachbox.js VISION_MODELS＋GATEWAY_VISION_MODELS）：LLMvision 的代號再加 tnemotron35、tgemma4_31b（思考）。
// 停用模型以外、不在表內的名稱不會被改成預設——經 LlmGateway 時原樣當模型 id 送出，直連時不送出；院外站台一律用使用者在「LLM 服務設定」選的模型
export const ATTACH_MODELS = { ...VISION_MODELS, tnemotron35: 'Nemotron-3.5-Super-VL（思考，只經 Gateway）', tgemma4_31b: 'Gemma-4-31b（思考，只經 Gateway）' };
// 附件容器可放入的類型（控制項 JSON 的 attachkinds，逗號分隔；沒有這個欄位的舊容器只收影像）
export const ATTACH_KINDS = ['image', 'pdf', 'sheet', 'text', 'audio'];
export const ATTACH_KIND_LABELS = { image: '影像', pdf: 'PDF', sheet: 'Excel／CSV', text: '文字', audio: '音檔' };
