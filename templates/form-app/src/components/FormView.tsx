import { useEffect, useMemo, useRef, useState } from 'react';
import { FormPayload, UserInfo } from '../types';
import { fetchFormHtml } from '../services/api';
import { reportError } from '../services/errorlog';
import { createFormBridge } from '../services/formBridge';
import { gatewayForForm } from '../services/llmgw';
import appConfig from '../app-config';
import { panels } from '../panels';
import '../styles/FormView.css';

interface FormViewProps {
  templateId: string;
  chtno: string;
  userInfo: UserInfo;
  onBack: () => void;
}

/**
 * 表單頁：以 iframe（srcDoc，同源）載入 api/v2/forms/{id}/page 回傳的 TempHtml。
 * 「提交」直接呼叫同源 iframe 的 SaveDoc()。
 * 這張表單在 src/panels/ 有登記面板時，面板顯示在表單旁邊，經 FormBridge 讀寫表單。
 */
const FormView = ({ templateId, chtno, userInfo, onBack }: FormViewProps) => {
  const [formHtml, setFormHtml] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const bridge = useMemo(() => createFormBridge(() => iframeRef.current?.contentWindow), []);

  useEffect(() => {
    const fetchForm = async () => {
      if (!templateId || !chtno || !userInfo.userID) {
        setError('缺少必要資訊');
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const payload: FormPayload = { templateid: templateId, chtno, user: userInfo.userID };
        setFormHtml(await fetchFormHtml(payload));
      } catch (err) {
        console.error('Error fetching form:', err);
        setError(`獲取表單失敗: ${(err as Error).message}`);
        void reportError('載入表單失敗', { templateId, where: 'FormView.fetchForm' }, err);
      } finally {
        setLoading(false);
      }
    };
    fetchForm();
  }, [templateId, chtno, userInfo.userID]);

  /**
   * 有 LlmGateway token（services/llmgw.ts，PKCE）時交給表單頁：H0 的表單頁從 localhost 取 api/llm-config 拿不到站台的 token。
   * 設定兩次：載入當下一次；表單頁自己的 llm-config 取完會把 ck_llmGateway 設回 null，等它結束後再設一次。
   */
  const handleIframeLoad = () => {
    const gateway = gatewayForForm();
    const win = iframeRef.current?.contentWindow as (Window & { ck_llmGateway?: unknown; llmGatewayReady?: Promise<unknown> }) | null | undefined;
    if (!gateway || !win) return;
    const apply = () => { win.ck_llmGateway = gateway; };
    apply();
    if (win.llmGatewayReady) void win.llmGatewayReady.then(apply, apply);
  };

  const Panel = panels[templateId];
  const panelConfig = appConfig.panels[templateId];

  const handleSubmit = () => {
    if (!iframeRef.current?.contentWindow) {
      alert('無法訪問表單內容');
      return;
    }
    try {
      if (!bridge.save()) {
        console.warn('SaveDoc 函數未找到');
        alert('表單尚未載入完成，請稍後再試');
      }
    } catch (err) {
      console.error('呼叫 SaveDoc 時發生錯誤:', err);
      void reportError('提交表單失敗', { templateId, where: 'FormView.handleSubmit' }, err);
      alert('提交表單時發生錯誤');
    }
  };

  const formReady = !loading && !error;

  return (
    <div className="form-view-container">
      <div className="form-view-header">
        <button className="back-button" onClick={onBack}>返回</button>
        <div className="form-info">
          <div>病歷號: {chtno}</div>
          <div className="template-id">表單ID: {templateId}</div>
        </div>
        <button className="submit-button" onClick={handleSubmit}>提交表單</button>
      </div>

      <div className={`form-content ${Panel ? 'with-panel' : ''}`}>
        {loading ? (
          <div className="loading">載入表單中...</div>
        ) : error ? (
          <div className="error">{error}</div>
        ) : (
          <iframe
            ref={iframeRef}
            title="Form Content"
            className="form-iframe"
            srcDoc={formHtml}
            onLoad={handleIframeLoad}
            sandbox="allow-same-origin allow-scripts allow-forms allow-modals allow-popups"
            style={{ padding: 0, margin: 0, border: 'none', width: '100%', height: '100%', overflow: 'auto', position: 'relative' }}
          />
        )}
        {Panel && formReady && (
          <aside className="form-panel">
            <Panel templateId={templateId} fields={panelConfig?.fields ?? {}} options={panelConfig?.options ?? {}} bridge={bridge} userInfo={userInfo} />
          </aside>
        )}
      </div>
    </div>
  );
};

export default FormView;
