// 模型白名單（references/ModelWhitelist.md）：
//   - 表單巨集寫的是 TempHtml 別名（tw、gemma4_31b、nemotron35…），runtime 依別名送出實際模型名；Gateway 模式再把 Ollama 名稱加標籤
//   - llmgateway_models 把 GET /v1/models 的結果寫成 <workspace>/.strucmed/llm-models.json，這裡提供「別名 → 閘道模型」對應與檢查
import fs from 'node:fs';
import path from 'node:path';
import { LLM_ALIASES, LLM_DEFAULT_MODEL, sunsetModel } from './calx-catalog.mjs';

export const CACHE_FILE = 'llm-models.json';
export const STALE_DAYS = 7;

// LLMQUERY 別名 → TempHtml 送出的模型名（TempHtml.js LLMquery 路由）→ Gateway 名稱（LLM_GATEWAY_MODEL_NAMES：Ollama 名加 :latest）
const LLMQUERY_SENT = {
  tw: 'gemma2:latest', math: 'gemma2:latest',
  ph4: 'phi4', medgemma: 'medgemma',
  // 只經 Gateway（TempHtml.js LLM_GATEWAY_ONLY_MODELS，20261124）
  nemotron35: 'Nemotron-3.5-Super-VL', tnemotron35: 'Nemotron-3.5-Super-VL', 'tnemotron35-low': 'Nemotron-3.5-Super-VL',
  'tnemotron35-medium': 'Nemotron-3.5-Super-VL', 'tnemotron35-high': 'Nemotron-3.5-Super-VL',
  // Gemma 4 31B（平台 20261127，只經 Gateway）
  gemma4_31b: 'Gemma-4-31b', tgemma4_31b: 'Gemma-4-31b', 'tgemma4_31b-low': 'Gemma-4-31b',
  'tgemma4_31b-medium': 'Gemma-4-31b', 'tgemma4_31b-high': 'Gemma-4-31b'
};
const LLMVISION_SENT = { medgemma: 'medgemma:4b_vision', nemotron35: 'Nemotron-3.5-Super-VL', gemma4_31b: 'Gemma-4-31b' };
// LLMATTACH：LLMvision 的代號再加 tnemotron35、tgemma4_31b（attachbox.js GATEWAY_VISION_MODELS）
const LLMATTACH_SENT = { ...LLMVISION_SENT, tnemotron35: 'Nemotron-3.5-Super-VL', tgemma4_31b: 'Gemma-4-31b' };
const GATEWAY_NAMES = { medgemma: 'medgemma:latest', phi4: 'phi4:latest' };

// 別名 → Gateway 的模型 id；未知別名回 null。空的＝預設；停用模型回平台實際改用的模型（calx-catalog.mjs LLM_SUNSET）
export function gatewayModelFor(alias, fn = 'LLMQUERY') {
  const m = String(alias || '').toLowerCase();
  const retired = sunsetModel(m, fn);
  const canon = retired ? retired.replacement : !m ? LLM_DEFAULT_MODEL : fn === 'LLMQUERY' ? (LLM_ALIASES[m] || m) : m;
  const sent = (fn === 'LLMvision' ? LLMVISION_SENT : fn === 'LLMATTACH' ? LLMATTACH_SENT : LLMQUERY_SENT)[canon];
  if (sent === undefined) return null;
  return GATEWAY_NAMES[sent] || sent;
}

export function cachePath(ws) { return path.join(ws.base, CACHE_FILE); }

export function loadCache(ws) {
  const f = cachePath(ws);
  if (!fs.existsSync(f)) return null;
  try {
    const c = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!c || !Array.isArray(c.models)) return null;
    const ageDays = (Date.now() - Date.parse(c.fetched_at || 0)) / 86_400_000;
    return { ...c, stale: !Number.isFinite(ageDays) || ageDays > STALE_DAYS, age_days: Number.isFinite(ageDays) ? Math.round(ageDays * 10) / 10 : null };
  } catch { return null; }
}

export function saveCache(ws, data) {
  fs.mkdirSync(ws.base, { recursive: true });
  fs.writeFileSync(cachePath(ws), JSON.stringify(data, null, 2));
}

const eq = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

// 檢查一個別名在閘道上的狀態：{ gateway_model, found, status, vision, thinking } 或 null（沒有快取）
export function checkAlias(alias, fn, models) {
  if (!Array.isArray(models)) return null;
  const gm = gatewayModelFor(alias, fn);
  if (!gm) return { gateway_model: null, found: false };
  const hit = models.find(x => eq(x.id, gm));
  if (!hit) return { gateway_model: gm, found: false };
  return { gateway_model: gm, found: true, status: String(hit.status || ''), vision: !!hit.vision, thinking: hit.thinking || null };
}
