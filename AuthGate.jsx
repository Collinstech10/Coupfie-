import { useEffect, useState } from "react";
import { Mail, LockKeyhole, ArrowRight, ShieldCheck, Sparkles, UserRound, LoaderCircle } from "lucide-react";
import { supabase } from "./supabase";
import { useStore } from "./useStore";
import LoadingScreen from "./LoadingScreen";

export default function AuthGate({ children }) {
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const initSupabase = useStore(s => s.initSupabase);
  const signUp = useStore(s => s.signUp);
  const signIn = useStore(s => s.signIn);
  const resetPassword = useStore(s => s.resetPassword);
  const updatePassword = useStore(s => s.updatePassword);
  const session = useStore(s => s.session);

  useEffect(() => {
    initSupabase().catch(() => {}).finally(() => setLoading(false));
    if (!supabase) return;

    const hash = window.location.hash;
    if (hash.includes("type=recovery")) {
      setMode("reset");
      setIsRecovery(true);
    } else if (hash.includes("error_code=otp_expired") || hash.includes("error=access_denied")) {
      setMode("forgot");
      setError("That reset link has expired or is invalid. Request a new one below.");
    }

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
        setIsRecovery(true);
        setError("");
        setSuccess("");
      }
      useStore.getState().setAuth({ session: nextSession });
      if (nextSession && event !== "PASSWORD_RECOVERY") {
        initSupabase().catch(() => {});
      }
    });

    return () => data.subscription.unsubscribe();
  }, [initSupabase]);

  const switchMode = nextMode => {
    setMode(nextMode);
    setError("");
    setSuccess("");
    setPassword("");
    setConfirmPassword("");
  };

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      if (mode === "forgot") {
        const { error: resetError } = await resetPassword(email);
        if (resetError) throw resetError;
        setSuccess("If an account exists for that email, a password reset link has been sent.");
      } else if (mode === "reset") {
        if (password.length < 6) throw new Error("Password must be at least 6 characters");
        if (password !== confirmPassword) throw new Error("Passwords do not match");
        const { error: updateError } = await updatePassword(password);
        if (updateError) throw updateError;
        setPassword("");
        setConfirmPassword("");
        setIsRecovery(false);
        window.history.replaceState({}, document.title, window.location.pathname);
        setSuccess("Your password has been updated successfully.");
      } else if (mode === "signup") {
        if (!name.trim()) throw new Error("Enter your name");
        if (password.length < 6) throw new Error("Password must be at least 6 characters");
        const { data, error: createError } = await signUp(email, password, name);
        if (createError) throw createError;
        if (!data?.session) setSuccess("Account created. Check your email for the confirmation link, then come back to log in.");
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

  if (loading) return <LoadingScreen title="Opening your little world" detail="Checking your private space…" />;

  if (!session || isRecovery) {
    const isForgot = mode === "forgot";
    const isReset = mode === "reset";
    const isSignup = mode === "signup";

    return (
      <main className="auth-page">
        <section className="auth-shell">
          <div className="auth-story">
            <div className="auth-brand"><span className="brand-dots"><i /><i /></span><b>coupfie</b></div>
            <div className="auth-story-copy"><span className="auth-kicker"><Sparkles size={14} /> YOUR PRIVATE LITTLE WORLD</span><h1>Stay close,<br /><em>wherever life goes.</em></h1><p>One quiet place for dates, messages, memories, and the little moments that make a relationship yours.</p></div>
            <div className="auth-art" aria-hidden="true"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><div className="auth-avatar avatar-left">🥰</div><div className="auth-avatar avatar-right">😘</div><div className="auth-heart">♥</div></div>
          </div>

          <div className="auth-panel">
            <form className="auth-card" onSubmit={submit}>
              {!isForgot && !isReset && (
                <div className="auth-tabs">
                  <button type="button" className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")}>Log in</button>
                  <button type="button" className={isSignup ? "active" : ""} onClick={() => switchMode("signup")}>Create account</button>
                </div>
              )}

              <h2>{isForgot ? "Reset your password" : isReset ? "Choose a new password" : isSignup ? "Create your account" : "Welcome back"}</h2>
              <p className="auth-subtitle">{isForgot ? "Enter your email and we’ll send you a secure reset link." : isReset ? "Choose a new password for your account." : isSignup ? "Create your private Coupfie space." : "Log in to return to your little world."}</p>

              {isSignup && !isForgot && !isReset && (
                <label className="auth-field"><span>Your name</span><div className="auth-input-wrap"><UserRound size={18} /><input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></div></label>
              )}

              {!isReset && (
                <label className="auth-field"><span>Email address</span><div className="auth-input-wrap"><Mail size={18} /><input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></div></label>
              )}

              {(!isForgot && !isReset || isReset) && (
                <label className="auth-field auth-password"><span>{isReset ? "New password" : "Password"}</span><div className="auth-input-wrap"><LockKeyhole size={18} /><input type="password" required minLength={6} autoComplete={isReset || isSignup ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder={isReset ? "Enter a new password" : "Enter your password"} /></div></label>
              )}

              {isReset && (
                <label className="auth-field auth-password"><span>Confirm password</span><div className="auth-input-wrap"><LockKeyhole size={18} /><input type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Repeat your new password" /></div></label>
              )}

              {mode === "login" && <button type="button" className="auth-text-button" onClick={() => switchMode("forgot")}>Forgot password?</button>}
              {error && <div className="auth-error" role="alert">{error}</div>}
              {success && <div className="auth-success" role="status">{success}</div>}

              <button className="auth-submit" disabled={busy || (!isReset && !email.trim()) || (isReset && (!password || !confirmPassword)) || (!isForgot && !isReset && !password)}>
                {busy ? <><LoaderCircle className="loading-inline-spinner" size={18} /> Please wait…</> : <>{isForgot ? "Send reset link" : isReset ? "Update password" : isSignup ? "Create account" : "Log in"}<ArrowRight size={18} /></>}
              </button>

              {(isForgot || isReset) && <button type="button" className="auth-back-button" onClick={() => { setIsRecovery(false); switchMode("login"); window.history.replaceState({}, document.title, window.location.pathname); }}>Back to log in</button>}
              <div className="auth-trust"><ShieldCheck size={15} /> Private by design · Secure account</div>
            </form>
          </div>
        </section>
      </main>
    );
  }
  return children;
}
