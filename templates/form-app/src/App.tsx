import { useState, useEffect } from 'react'
import Login from './components/Login'
import AppLayout from './components/AppLayout'
import { UserInfo } from './types'
import { isLocalStorageAvailable } from './services/storage'
import { exitApp } from './services/exitHandler'
import { ensureGatewayToken, gatewayEnabled, getGatewayError, retryGatewayAuth } from './services/llmgw'
import './App.css'

function App() {
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null)
  const [storageAvailable, setStorageAvailable] = useState<boolean>(true)
  // LlmGateway 授權：開 APP 時先取得（或轉頁授權），失敗不擋 APP 登入，只有表單內的 AI 功能不能用
  const [gatewayChecking, setGatewayChecking] = useState<boolean>(gatewayEnabled())
  const [gatewayError, setGatewayError] = useState<string | null>(null)

  useEffect(() => {
    if (!gatewayEnabled()) return;
    void ensureGatewayToken().then(redirecting => {
      if (redirecting) return;
      setGatewayError(getGatewayError());
      setGatewayChecking(false);
    });
  }, []);

  // 啟動時檢查 sessionStorage 是否可用（token 只存在本分頁）
  useEffect(() => {
    // 使用直接導入的函數
    const isAvailable = isLocalStorageAvailable();
    setStorageAvailable(isAvailable);
    
    if (!isAvailable) {
      console.warn('本地存儲不可用，這可能會導致應用功能受限');
    }
  }, []);

  const handleLoginSuccess = (info: UserInfo) => {
    setUserInfo(info)
  }

  if (!storageAvailable) {
    return (
      <div className="app">
        <div className="storage-error">
          <h2>瀏覽器的工作階段儲存不可用</h2>
          <p>您的瀏覽器可能：</p>
          <ul>
            <li>禁用了本地存儲功能</li>
            <li>處於隱私模式</li>
            <li>存儲空間已滿</li>
          </ul>
          <p>請嘗試：</p>
          <ul>
            <li>退出隱私/無痕模式</li>
            <li>在瀏覽器設置中啟用 Cookies 和本地存儲</li>
            <li>清理瀏覽器存儲空間</li>
            <li>使用不同的瀏覽器</li>
          </ul>
          <button onClick={() => exitApp(true)}>返回登入頁面</button>
        </div>
      </div>
    );
  }

  if (gatewayChecking) {
    return <div className="app"><p className="loading">LLM Gateway 授權中…</p></div>;
  }

  return (
    <div className="app">
      {gatewayError && (
        <div className="gateway-error" role="alert">
          LLM Gateway 授權失敗：{gatewayError}（表單內的 AI 功能不能用）
          <button type="button" onClick={retryGatewayAuth}>重新授權</button>
        </div>
      )}
      {userInfo ? (
        <AppLayout userInfo={userInfo} />
      ) : (
        <Login onLoginSuccess={handleLoginSuccess} />
      )}
    </div>
  )
}

export default App
