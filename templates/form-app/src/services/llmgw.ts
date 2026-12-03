/**
 * LlmGateway 授權（OAuth 2.0 授權碼＋PKCE；LlmGateway docs/APP授權.md）。
 * H0 的表單頁從 localhost 取 api/llm-config 拿不到站台的瀏覽器 token（回 enabled:false），只經 Gateway 的模型就不能用，
 * 所以由 APP 以使用者本人的授權取得 token，表單頁載入後交給 TempHtml（ck_llmGateway，見 FormView.handleIframeLoad）。
 * token 只放 sessionStorage（關分頁即消失），不寫進任何檔案；用量計入使用者本人的個人額度。
 * app.config.json 的 llmGateway.clientId 或 authorizeUrl 空白時整個功能不啟用（H2 與站台同源，不需要）。
 * 回呼網址要與 LlmGateway 登記的完全相同：登記 http://localhost:<port>/ 就要用 localhost 開，用 127.0.0.1 開會被拒絕。
 */
import appConfig from '../app-config';
import { getStorageItem, removeStorageItem, setStorageItem } from './storage';

const TOKEN_KEY = 'llmgwToken';
const VERIFIER_KEY = 'llmgwVerifier';
const STATE_KEY = 'llmgwState';
const ERROR_KEY = 'llmgwError';

interface SavedToken { access_token: string; expires_at: string }

// 回呼網址必須與登記的完全相同（不含查詢字串）
const redirectUri = (): string => window.location.origin + window.location.pathname;

const b64url = (buf: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const gatewayEnabled = (): boolean => !!appConfig.llmGateway.clientId && !!appConfig.llmGateway.authorizeUrl;

/** 有效的 token（到期前 1 分鐘視為失效）；沒有時回 null。 */
export const getGatewayToken = (): string | null => {
  const raw = getStorageItem(TOKEN_KEY);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as SavedToken;
    return new Date(saved.expires_at).getTime() > Date.now() + 60_000 ? saved.access_token : null;
  } catch {
    return null;
  }
};

/** 上一次授權失敗的原因（顯示用；有值時不自動再轉頁，避免來回轉跳）。 */
export const getGatewayError = (): string | null => getStorageItem(ERROR_KEY);

const fail = (message: string) => {
  removeStorageItem(TOKEN_KEY);
  setStorageItem(ERROR_KEY, message);
};

const exchangeCode = async (code: string): Promise<void> => {
  const verifier = getStorageItem(VERIFIER_KEY);
  removeStorageItem(VERIFIER_KEY);
  if (!verifier) { fail('授權狀態遺失，請重新授權'); return; }
  try {
    const response = await fetch(`${appConfig.llmGateway.base}/oauth/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code', code, redirect_uri: redirectUri(),
        client_id: appConfig.llmGateway.clientId, code_verifier: verifier,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.access_token) { fail(result.error_description || result.error || `換發 token 失敗（${response.status}）`); return; }
    setStorageItem(TOKEN_KEY, JSON.stringify({ access_token: result.access_token, expires_at: result.expires_at }));
    removeStorageItem(ERROR_KEY);
  } catch {
    fail('連不到 LlmGateway，請稍後重新授權');
  }
};

/**
 * APP 啟動時呼叫：網址帶回 code 就換 token；還沒有 token 就轉到 Gateway 授權。
 * 回 true 表示正在轉頁（畫面不用繼續）。
 */
export const ensureGatewayToken = async (): Promise<boolean> => {
  if (!gatewayEnabled()) return false;
  const query = new URLSearchParams(window.location.search);
  if (query.get('code') || query.get('error')) {
    const state = getStorageItem(STATE_KEY);
    removeStorageItem(STATE_KEY);
    if (query.get('error')) fail(query.get('error_description') || query.get('error') || '授權失敗');
    else if (!state || query.get('state') !== state) fail('授權狀態不符，請重新授權');
    else await exchangeCode(query.get('code') as string);
    // 去掉網址上的 code，避免重新整理時重複兌換
    window.history.replaceState(null, '', redirectUri());
    return false;
  }
  if (getGatewayToken() || getGatewayError()) return false;

  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  setStorageItem(VERIFIER_KEY, verifier);
  setStorageItem(STATE_KEY, state);
  window.location.assign(`${appConfig.llmGateway.authorizeUrl}?${new URLSearchParams({
    response_type: 'code', client_id: appConfig.llmGateway.clientId, redirect_uri: redirectUri(),
    code_challenge: challenge, code_challenge_method: 'S256', state,
  })}`);
  return true;
};

/** 使用者按「重新授權」：清掉失敗紀錄與舊 token 後重走一次。 */
export const retryGatewayAuth = (): void => {
  removeStorageItem(ERROR_KEY);
  removeStorageItem(TOKEN_KEY);
  void ensureGatewayToken();
};

/** 表單頁（TempHtml）用的 Gateway 設定；沒有 token 時回 null，表單頁維持原本的行為。 */
export const gatewayForForm = (): { baseUrl: string; token: string } | null => {
  const token = getGatewayToken();
  return token ? { baseUrl: window.location.origin + appConfig.llmGateway.base, token } : null;
};
