import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, Copy, Heart, LockKeyhole, Share2, UsersRound } from "lucide-react";
import { useStore } from "./useStore";

export default function Invite() {
  const navigate = useNavigate();
  const code = useStore(s => s.coupleCode);
  const couple = useStore(s => s.couple);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");
  const hasCode = Boolean(code);

  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const didCopy = document.execCommand("copy");
    document.body.removeChild(field);
    if (!didCopy) throw new Error("Copy unavailable");
  }

  async function copyCode() {
    if (!hasCode) return;
    try {
      await copyText(code);
      setCopied(true);
      setMessage("Code copied. Send it to your person privately.");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
      setMessage("Couldn’t copy automatically. Select the code and copy it instead.");
    }
  }

  async function shareCode() {
    if (!hasCode) return;
    const text = `Join my Coupfie shared space with this couple code: ${code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Join me on Coupfie", text });
        setMessage("Invite shared.");
        return;
      }
      await copyText(text);
      setMessage("Invite message copied. Send it to your person privately.");
    } catch (cause) {
      if (cause?.name !== "AbortError") {
        setMessage("Couldn’t share automatically. Copy the code and send it privately.");
      }
    }
  }

  return (
    <main className="screen-page invite-v2">
      <div className="invite-v2-heading">
        <div className="pair-mark"><Heart size={20} fill="currentColor" /></div>
        <div className="eyebrow">YOUR SHARED SPACE IS READY</div>
        <h1>Better <em>together.</em></h1>
        <p className="muted">Invite {couple?.nameB || "your person"} to join your private little world.</p>
      </div>

      <section className="invite-code-card" aria-labelledby="invite-code-title">
        <div className="invite-card-topline">
          <span id="invite-code-title">YOUR COUPLE CODE</span>
          <span className="invite-private-label"><LockKeyhole size={13} /> PRIVATE INVITE</span>
        </div>

        <p className="invite-instructions">
          Share this code with your partner. They can create an account, choose <strong>Join with a code</strong>, and enter it.
        </p>

        <div className="invite-code-display" aria-label={hasCode ? `Couple code ${code}` : "Couple code loading"}>
          {hasCode ? code : "------"}
        </div>

        <div className="invite-actions">
          <button type="button" className="invite-copy-button" onClick={copyCode} disabled={!hasCode}>
            {copied ? <Check size={18} /> : <Copy size={18} />}
            {copied ? "Copied" : "Copy code"}
          </button>
          <button type="button" className="invite-share-button" onClick={shareCode} disabled={!hasCode}>
            <Share2 size={18} /> Share invite
          </button>
        </div>

        <div className="invite-feedback" role="status" aria-live="polite">
          {message || "Only share this code with the person you want to pair with."}
        </div>
      </section>

      <div className="invite-security-card">
        <div className="invite-security-icon"><UsersRound size={19} /></div>
        <div>
          <strong>Made for just the two of you</strong>
          <p>The code pairs one partner. Your messages and memories stay private to your couple.</p>
        </div>
      </div>

      <button className="btn btn-primary btn-wide invite-continue" onClick={() => navigate("/home")}>
        Continue to Coupfie <ArrowRight size={17} />
      </button>
    </main>
  );
}
