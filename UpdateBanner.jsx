import { useEffect, useState } from "react";

let pendingUpdate = null;
const listeners = new Set();

export function announceUpdate(run) {
  pendingUpdate = run;
  listeners.forEach(listener => listener(run));
}

export default function UpdateBanner() {
  const [update, setUpdate] = useState(pendingUpdate ? { run: pendingUpdate } : null);

  useEffect(() => {
    const listener = run => setUpdate({ run });
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);

  if (!update) return null;

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        left: 12,
        right: 12,
        bottom: "calc(env(safe-area-inset-bottom, 0px) + 88px)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "12px 14px",
        borderRadius: 16,
        background: "#3b2a2a",
        color: "#fff",
        boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
        font: "600 14px system-ui, sans-serif"
      }}
    >
      <span>A new version of Coupfie is ready.</span>
      <button
        type="button"
        onClick={() => update.run()}
        style={{ border: 0, borderRadius: 12, padding: "8px 14px", background: "#e8707a", color: "#fff", font: "inherit", cursor: "pointer" }}
      >
        Refresh
      </button>
    </div>
  );
}
