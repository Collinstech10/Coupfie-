import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import "./index.css";
import "./auth.css";
import "./auth-polish.css";
import "./shared-app.css";
import "./call.css";
import "./page-polish.css";
import "./pair-polish.css";
import "./games-secrets.css";
import "./premium-ui.css";

registerSW({ immediate: true });
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode><App /></React.StrictMode>
);
