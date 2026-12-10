import { useEffect, useState } from "react";
import { Mail, Heart, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "./supabase";
import { useStore } from "./useStore";

export default function AuthGate({ children }) {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const initSupabase = useStore(s => s.initSupabase);
  const signIn = useStore(s => s.signIn);
  const session = useStore(s => s.session);

  useEffect(() => {
    initSupabase().finally(() => setLoading(false));
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      useStore.getState().setAuth({ session: nextSession });
      if (nextSession) initSupabase();
    });
    return () => data.subscription.unsubscribe();
  }, [initSupabase]);

  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card auth-loading">
          <div className="auth-brandmark"><Heart size={25} fill="currentColor" /></div>
          <h1>Coupfie</h1>
          <p>Opening your little world…</p>
          <div className="auth-loader"><span /></div>
        </div>
      </div>
    );
  }

  if (!session) {
    const submit = async event => {
      event.preventDefault();
      setBusy(true); setError("");
      try {
        const { error: signInError } = await signIn(email.trim());
        if (signInError) setError(signInError.message);
        else setSent(true);
      } catch (cause) {
        setError(cause.message || "Unable to sign in right now.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <main className="auth-page">
        <section className="auth-shell">
          <div className="auth-story">
            <div className="auth-brand"><span className="brand-dots"><i /><i /></span><b>coupfie</b></div>
            <div className="auth-story-copy">
              <span className="auth-kicker"><Sparkles size={14} /> YOUR PRIVATE LITTLE WORLD</span>
              <h1>Stay close,<br /><em>wherever life goes.</em></h1>
              <p>One quiet place for your messages, memories, little plans, and all the moments in between.</p>
            </div>
            <div className="auth-art" aria-hidden="true">
              <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
              <div className="auth-avatar avatar-left">🥰</div>
              <div className="auth-avatar avatar-right">💗</div>
              <Heart className="auth-heart" fill="currentColor" />
            </div>
          </div>

          <div className="auth-panel">
            <form className="auth-card" onSubmit={submit}>
              <span className="auth-step">WELCOME BACK</span>
              <h2>{sent ? "Check your email" : "Sign in to Coupfie"}</h2>
              <p className="auth-subtitle">
                {sent ? "A secure sign-in link is on its way to you." : "Use your email and we'll send you a magic sign-in link."}
              </p>

              {sent ? (
                <div className="auth-success">
                  <div className="success-icon"><Mail size={22} /></div>
                  <div><b>Link sent</b><small>Open it on this device to continue.</small></div>
                </div>
              ) : (
                <label className="auth-field">
                  <span>Email address</span>
                  <div className="auth-input-wrap">
                    <Mail size={18} />
                    <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
                  </div>
                </label>
              )}

              {error && <div className="auth-error" role="alert">{error}</div>}

              {sent ? (
                <button type="button" className="auth-submit secondary" onClick={() => setSent(false)}>Use another email</button>
              ) : (
                <button className="auth-submit" disabled={busy || !email.trim()}>
                  {busy ? "Sending link…" : "Send secure sign-in link"}<ArrowRight size={18} />
                </button>
              )}

              <div className="auth-trust"><ShieldCheck size={15} /> Private by design · Password-free sign in</div>
            </form>
          </div>
        </section>
      </main>
    );
  }

  return children;
}
