import { Heart, Sparkles } from "lucide-react";

export default function LoadingScreen({ title = "Opening your little world", detail = "Getting your space ready…" }) {
  return (
    <main className="app-loading-screen" role="status" aria-live="polite">
      <div className="loading-glow loading-glow-one" aria-hidden="true" />
      <div className="loading-glow loading-glow-two" aria-hidden="true" />
      <div className="loading-content">
        <div className="loading-brand"><span className="loading-brand-icon"><Heart size={20} fill="currentColor" /></span><span>coupfie</span><Sparkles className="loading-sparkle" size={15} /></div>
        <div className="loading-art" aria-hidden="true">
          <span className="loading-orbit loading-orbit-one" />
          <span className="loading-orbit loading-orbit-two" />
          <span className="loading-heart loading-heart-back">♥</span>
          <span className="loading-heart loading-heart-front">♥</span>
          <span className="loading-dot loading-dot-one" />
          <span className="loading-dot loading-dot-two" />
        </div>
        <h1>{title}</h1>
        <p>{detail}</p>
        <div className="loading-progress" aria-hidden="true"><span /></div>
        <span className="loading-footnote">A little moment, just for you two</span>
      </div>
    </main>
  );
}
