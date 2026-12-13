import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import ChristmasSeason from "./ChristmasSeason";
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
import "./christmas-season.css";

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  window.__installPrompt = event;
  window.dispatchEvent(new Event("coupfie:install-ready"));
});
window.addEventListener("appinstalled", () => {
  window.__installPrompt = null;
  window.dispatchEvent(new Event("coupfie:install-ready"));
});

// Native listeners are passive: the user must explicitly enable notifications
// from Settings before requestNativePushPermission() is called.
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
  <React.StrictMode><App /><ChristmasSeason /><UpdateBanner /></React.StrictMode>
);
