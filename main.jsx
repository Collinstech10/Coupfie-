import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { initializeNativePushListeners } from "./native/pushNotifications";
import UpdateBanner, { announceUpdate } from "./UpdateBanner";
import "./index.css";
import "./auth.css";
import "./auth-polish.css";
import "./shared-app.css";
import "./call.css";
import "./page-polish.css";
import "./pair-polish.css";
import "./games-secrets.css";
import "./premium-ui.css";
import "./moments.css";

class CoupfieErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("[Coupfie] React render failed:", error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <main style={{minHeight:"100dvh",display:"grid",placeItems:"center",padding:24,background:"#fff8f0",color:"#493849",fontFamily:"system-ui,sans-serif"}}>
        <section style={{width:"min(100%,480px)",padding:24,border:"1px solid #f0ded8",borderRadius:20,background:"#fff",boxShadow:"0 12px 40px #49384912"}}>
          <div style={{fontSize:26,fontWeight:800}}>coupfie ♥</div>
          <h1 style={{fontSize:20,margin:"18px 0 8px"}}>We hit a startup error.</h1>
          <p style={{fontSize:13,lineHeight:1.6,color:"#806f7a"}}>This diagnostic screen means the app loaded, but one of its React components failed while rendering.</p>
          <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:12,borderRadius:12,background:"#fff4f1",color:"#8e3f49",fontSize:12}}>{String(this.state.error?.stack || this.state.error?.message || this.state.error)}</pre>
          <button onClick={() => location.reload()} style={{border:0,borderRadius:12,padding:"12px 18px",background:"#e8707a",color:"#fff",fontWeight:700}}>Reload Coupfie</button>
        </section>
      </main>;
    }
    return this.props.children;
  }
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  window.__installPrompt = event;
  window.dispatchEvent(new Event("coupfie:install-ready"));
});
window.addEventListener("appinstalled", () => {
  window.__installPrompt = null;
  window.dispatchEvent(new Event("coupfie:install-ready"));
});

initializeNativePushListeners().catch(error => {
  console.warn("[Coupfie] Native push listener setup failed:", error);
});

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() { announceUpdate(() => updateSW(true)); },
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => registration.update().catch(() => {});
    setInterval(check, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  }
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode><CoupfieErrorBoundary><App /><UpdateBanner /></CoupfieErrorBoundary></React.StrictMode>
);
