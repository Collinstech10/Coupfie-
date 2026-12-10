import { useEffect, useState } from "react";
import { Mail, LockKeyhole, Heart, ArrowRight, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { supabase } from "./supabase";
import { useStore } from "./useStore";

export default function AuthGate({ children }) {
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const initSupabase = useStore(s => s.initSupabase);
  const signUp = useStore(s => s.signUp);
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

  if (loading) return (
    <div className="auth-page"><div className="auth-card auth-loading"><div className="auth-brandmark"><Heart size={25} fill="currentColor" /></div><h1>Coupfie</h1><p>Opening your little world…</p><div className="auth-loader"><span /></div></div></div>
  );

  if (!session) {
    const submit = async event => {
      event.preventDefault();
      setBusy(true); setError("");
      try {
        if (mode === "signup") {
          if (!name.trim()) throw new Error("Enter your name");
          if (password.length < 6) throw new Error("Password must be at least 6 characters");
          const { error: createError } = await signUp(email, password, name);
          if (createError) throw createError;
        } else {
          const { error: loginError } = await signIn(email, password);
          if (loginError) throw loginError;
        }
      } catch (cause) {
        setError(cause.message || "Unable to continue right now.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <main className="auth-page">
        <section className="auth-shell">
          <div className="auth-story">
            <div className="auth-brand"><span className="brand-dots"><i /><i /></span><b>coupfie</b></div>
            <div className="auth-story-copy"><span className="auth-kicker"><Sparkles size={14} /> YOUR PRIVATE LITTLE WORLD</span><h1>Stay close,<br /><em>wherever life goes.</em></h1><p>One quiet place for your messages, memories, little plans, and all the moments in between.</p></div>
            <div className="auth-art" aria-hidden="true"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><div className="auth-avatar avatar-left">🥰</div><div className="auth-avatar avatar-right">💗</div><Heart className="auth-heart" fill="currentColor" /></div>
          </div>

          <div className="auth-panel">
            <form className="auth-card" onSubmit={submit}>
              <div className="auth-tabs">
                <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Log in</button>
                <button type="button" className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); }}>Create account</button>
              </div>
              <h2>{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
              <p className="auth-subtitle">{mode === "signup" ? "Create your private Couplifie space." : "Log in to return to your little world."}</p>

              {mode === "signup" && (
                <label className="auth-field"><span>Your name</span><div className="auth-input-wrap"><UserRound size={18} /><input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></div></label>
              )}
              <label className="auth-field"><span>Email address</span><div className="auth-input-wrap"><Mail size={18} /><input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></div></label>
              <label className="auth-field auth-password"><span>Password</span><div className="auth-input-wrap"><LockKeyhole size={18} /><input type="password" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></div></label>

              {error && <div className="auth-error" role="alert">{error}</div>}
              <button className="auth-submit" disabled={busy || !email.trim() || !password}>
                {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}<ArrowRight size={18} />
              </button>
              <div className="auth-trust"><ShieldCheck size={15} /> Private by design · Secure account</div>
            </form>
          </div>
        </section>
      </main>
    );
  }
  return children;
}
