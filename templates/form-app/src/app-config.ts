/**
 * app 設定（由 strucmed plugin 的 scaffold-form-app.mjs 產生 app.config.json）。
 * 這個檔案只讀設定、補預設值；不放任何 token、密碼或病人資料。
 */
import raw from '../app.config.json';

export interface FixedTemplate { id: string; name: string }
/** 擴充面板的設定：fields 是名稱 → itemid；options 是面板自己的其他設定。 */
export interface PanelConfig { fields: Record<string, number>; options: Record<string, unknown> }
export interface AppConfig {
  appName: string;
  shortName: string;
  version: string;
  hosting: 'H0' | 'H2';
  siteBase: string;
  templates: FixedTemplate[];
  allowUserList: boolean;
  errorlog: { enabled: boolean; base: string };
  idleTimeoutMs: number;
  // LlmGateway「我的 APP」授權（PKCE）；clientId 是公開識別碼，不是金鑰。空白時不啟用
  llmGateway: { clientId: string; authorizeUrl: string; base: string };
  // 依範本 ID 對應擴充面板（src/panels/）要用的欄位
  panels: Record<string, PanelConfig>;
}

const cfg = raw as unknown as Partial<AppConfig>;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const panelConfig = (v: unknown): PanelConfig => {
  const p = isRecord(v) ? v : {};
  const fields = Object.fromEntries(Object.entries(isRecord(p.fields) ? p.fields : {}).filter(([, n]) => Number.isInteger(n))) as Record<string, number>;
  return { fields, options: isRecord(p.options) ? p.options : {} };
};

const appConfig: AppConfig = {
  appName: cfg.appName || '表單 APP',
  shortName: cfg.shortName || cfg.appName || '表單',
  version: cfg.version || '0.0.0',
  hosting: cfg.hosting === 'H2' ? 'H2' : 'H0',
  siteBase: typeof cfg.siteBase === 'string' ? cfg.siteBase.replace(/\/+$/, '') : '/strucmed',
  templates: Array.isArray(cfg.templates) ? cfg.templates.filter(t => t && typeof t.id === 'string' && t.id).map(t => ({ id: t.id, name: String(t.name || t.id) })) : [],
  allowUserList: cfg.allowUserList !== false,
  errorlog: { enabled: !!(cfg.errorlog && cfg.errorlog.enabled), base: (cfg.errorlog && typeof cfg.errorlog.base === 'string' ? cfg.errorlog.base : '/FM').replace(/\/+$/, '') },
  idleTimeoutMs: Number.isFinite(cfg.idleTimeoutMs) && (cfg.idleTimeoutMs as number) > 0 ? (cfg.idleTimeoutMs as number) : 1_800_000,
  llmGateway: {
    clientId: typeof cfg.llmGateway?.clientId === 'string' ? cfg.llmGateway.clientId.trim() : '',
    authorizeUrl: typeof cfg.llmGateway?.authorizeUrl === 'string' ? cfg.llmGateway.authorizeUrl.trim() : '',
    base: (typeof cfg.llmGateway?.base === 'string' && cfg.llmGateway.base ? cfg.llmGateway.base : '/llmgw').replace(/\/+$/, ''),
  },
  panels: Object.fromEntries(Object.entries(isRecord(cfg.panels) ? cfg.panels : {}).map(([id, v]) => [id, panelConfig(v)])),
};

export default appConfig;
