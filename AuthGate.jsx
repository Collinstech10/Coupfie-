import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { useStore } from "./useStore";

export default function AuthGate({ children }) {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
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

  if (loading) return <div className="auth-page"><div className="auth-card"><b>Coupfie</b><p>Opening your little world…</p></div></div>;
  if (!session) return (
    <div className="auth-page"><form className="auth-card" onSubmit={async e => { e.preventDefault(); setError(""); const { error } = await signIn(email); if (error) setError(error.message); else setSent(true); }}>
      <div className="auth-logo">💗</div><h1>Coupfie</h1><p>Sign in to share a private space with your partner.</p>
      {sent ? <div className="auth-success">Check your email for a secure sign-in link.</div> : <><input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /><button className="btn btn-primary btn-wide">Send sign-in link</button></>}
      {error && <small className="auth-error">{error}</small>}
    </form></div>
  );
  return children;
}
