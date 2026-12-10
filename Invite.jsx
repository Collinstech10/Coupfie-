import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Check, Heart, ArrowRight, UsersRound } from "lucide-react";
import { useStore } from "./useStore";

export default function Invite() {
  const navigate = useNavigate();
  const code = useStore(s => s.coupleCode);
  const couple = useStore(s => s.couple);
  const [copied, setCopied] = useState(false);
  async function copyCode() {
    try { await navigator.clipboard.writeText(code || ""); setCopied(true); }
    catch { setCopied(false); }
  }
  return (
    <div className="screen-page invite-real-page">
      <div className="pair-mark"><Heart size={20} fill="currentColor" /></div>
      <div className="eyebrow">YOUR SHARED SPACE IS READY</div>
      <h1>Invite your <em>person.</em></h1>
      <p className="muted">Send this one-time code to {couple.nameB || "your partner"}. They create an account, choose “Join with a code,” and enter it.</p>
      <div className="real-invite-code"><span>{code || "--------"}</span><button type="button" onClick={copyCode} aria-label="Copy invite code">{copied ? <Check size={19} /> : <Copy size={19} />}</button></div>
      {copied && <div className="invite-copied">Code copied—send it privately to your partner.</div>}
      <div className="invite-security"><UsersRound size={18} /><span>The code only pairs one partner. Your messages and memories are private to your couple.</span></div>
      <button className="btn btn-primary btn-wide" onClick={() => navigate("/home")}>Continue to Coupfie <ArrowRight size={17} /></button>
    </div>
  );
}
