import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart, UsersRound, ArrowRight, KeyRound, LoaderCircle } from "lucide-react";
import { useStore } from "./useStore";

export default function Onboarding() {
  const navigate = useNavigate();
  const user = useStore(s => s.user);
  const createCouple = useStore(s => s.createCouple);
  const joinCouple = useStore(s => s.joinCouple);
  const [mode, setMode] = useState("create");
  const [myName, setMyName] = useState(user?.user_metadata?.display_name || "");
  const [partnerName, setPartnerName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (mode === "create") {
        if (!myName.trim() || !partnerName.trim()) throw new Error("Add both names first.");
        await createCouple(myName, partnerName);
        navigate("/invite");
      } else {
        if (!myName.trim() || !code.trim()) throw new Error("Enter your name and your partner's invite code.");
        await joinCouple(code, myName);
        navigate("/home");
      }
    } catch (cause) { setError(cause.message || "Could not set up your shared space."); }
    finally { setBusy(false); }
  }

  return (
    <div className="screen-page pair-page">
      <div className="pair-mark"><Heart size={20} fill="currentColor" /></div>
      <div className="eyebrow">A SPACE FOR TWO</div>
      <h1>Make it <em>yours.</em></h1>
      <p className="muted">Create a shared space and invite your person, or join with their code.</p>
      <div className="pair-tabs"><button className={mode === "create" ? "active" : ""} onClick={() => { setMode("create"); setError(""); }}>Create our space</button><button className={mode === "join" ? "active" : ""} onClick={() => { setMode("join"); setError(""); }}>Join with a code</button></div>
      <form className="pair-form" onSubmit={submit}>
        <label>Your name<input value={myName} onChange={e => setMyName(e.target.value)} required placeholder="What should we call you?" /></label>
        {mode === "create" ? <label>Your person's name<input value={partnerName} onChange={e => setPartnerName(e.target.value)} required placeholder="Your partner's name" /></label> : <label>Invite code<div className="pair-code-field"><KeyRound size={17} /><input value={code} onChange={e => setCode(e.target.value.toUpperCase())} required placeholder="8-character code" maxLength={8} autoCapitalize="characters" /></div></label>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? <><LoaderCircle className="pair-spin" size={17} /> Setting things up…</> : <>{mode === "create" ? "Create shared space" : "Join our space"} <ArrowRight size={17} /></>}</button>
      </form>
      <div className="pair-private"><UsersRound size={16} /> Only the two invited accounts can access this space.</div>
    </div>
  );
}
