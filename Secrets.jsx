import { useEffect, useState } from "react";
import { LockKeyhole, Lock, Send, Heart, LoaderCircle, RefreshCw } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const encode64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

async function deriveKey(passcode, salt) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passcode), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function encryptSecret(text, passcode) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passcode, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(text));
  return { version: 1, salt: encode64(salt), iv: encode64(iv), ciphertext: encode64(ciphertext) };
}

async function decryptSecret(payload, passcode) {
  const key = await deriveKey(passcode, decode64(payload.salt));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode64(payload.iv) }, key, decode64(payload.ciphertext));
  return decoder.decode(plaintext);
}

export default function Secrets() {
  const coupleId = useStore(state => state.coupleId);
  const user = useStore(state => state.user);
  const [passcode, setPasscode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [draft, setDraft] = useState("");
  const [secrets, setSecrets] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [settingUp, setSettingUp] = useState(false);

  async function loadSecrets(code = passcode) {
    if (!coupleId) return;
    const { data, error: queryError } = await requireSupabase().from("secret_messages")
      .select("id, sender_id, encrypted_payload, created_at")
      .eq("couple_id", coupleId).order("created_at", { ascending: false }).limit(100);
    if (queryError) throw queryError;
    const decrypted = await Promise.all((data || []).map(async row => ({
      id: row.id,
      senderId: row.sender_id,
      createdAt: row.created_at,
      text: await decryptSecret(row.encrypted_payload, code)
    })));
    setSecrets(decrypted);
  }

  async function unlock(event) {
    event.preventDefault();
    if (passcode.trim().length < 6) { setError("Choose a passcode with at least 6 characters."); return; }
    if (settingUp && passcode.trim() !== confirmPasscode.trim()) {
      setError("The passcodes do not match.");
      return;
    }
    setBusy(true); setError("");
    try {
      await loadSecrets(passcode.trim());
      setPasscode(passcode.trim());
      setUnlocked(true);
      sessionStorage.setItem(`coupfie-secret-pin-${coupleId}`, passcode.trim());
    } catch {
      setError("That passcode could not open the saved secrets. Check it and try again.");
    } finally { setBusy(false); }
  }

  async function sendSecret(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !user?.id || !coupleId) return;
    setBusy(true); setError("");
    try {
      const encryptedPayload = await encryptSecret(text, passcode);
      const { error: insertError } = await requireSupabase().from("secret_messages").insert({
        couple_id: coupleId,
        sender_id: user.id,
        encrypted_payload: encryptedPayload
      });
      if (insertError) throw insertError;
      setDraft("");
      await loadSecrets();
    } catch (cause) { setError(cause.message || "Could not send this secret."); }
    finally { setBusy(false); }
  }

  async function refresh() {
    setRefreshing(true); setError("");
    try { await loadSecrets(); }
    catch { setError("Could not unlock these secrets. Confirm you and your partner use the same passcode."); }
    finally { setRefreshing(false); }
  }

  function lockVault() {
    setUnlocked(false);
    setPasscode("");
    setConfirmPasscode("");
    setDraft("");
    setSecrets([]);
    setError("");
    sessionStorage.removeItem(`coupfie-secret-pin-${coupleId}`);
  }

  useEffect(() => {
    if (!coupleId) return;
    let active = true;
    requireSupabase().from("secret_messages")
      .select("id", { count: "exact", head: true })
      .eq("couple_id", coupleId)
      .then(({ count, error }) => {
        if (!active || error) return;
        setSettingUp((count || 0) === 0);
        const savedPin = sessionStorage.getItem(`coupfie-secret-pin-${coupleId}`);
        if (savedPin) {
          setPasscode(savedPin);
          loadSecrets(savedPin).then(() => setUnlocked(true)).catch(() => {
            sessionStorage.removeItem(`coupfie-secret-pin-${coupleId}`);
            setPasscode("");
          });
        }
      });
    return () => { active = false; };
  }, [coupleId]);

  useEffect(() => {
    if (!unlocked || !coupleId) return;
    const db = requireSupabase();
    let active = true;
    const channel = db.channel(`secrets-${coupleId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "secret_messages", filter: `couple_id=eq.${coupleId}` }, async () => {
        if (active) { try { await loadSecrets(); } catch { /* A newly added item may use another passcode. */ } }
      }).subscribe();
    return () => { active = false; db.removeChannel(channel); };
  }, [unlocked, coupleId]);

  if (!coupleId) return <div className="screen-page"><div className="eyebrow">PRIVATE FOR TWO</div><h1>Your secret space</h1><p className="muted">Pair your accounts first to share encrypted notes with your person.</p></div>;

  return (
    <div className="screen-page secrets-page">
      <div className="secret-lock-mark"><LockKeyhole size={23} /></div>
      <div className="eyebrow">PRIVATE FOR TWO</div>
      <h1>Your secret <em>space.</em></h1>
      <p className="muted">Private notes for you and your person, protected with a passcode you share with each other.</p>
      {!unlocked ? <form className="secret-lock-card" onSubmit={unlock}>
        <label htmlFor="secret-passcode">{settingUp ? "Create your shared passcode" : "Enter your shared passcode"}</label>
        <input id="secret-passcode" type="password" autoComplete={settingUp ? "new-password" : "current-password"} minLength={6} maxLength={128} value={passcode} onChange={event => setPasscode(event.target.value)} placeholder="At least 6 characters" required />
        {settingUp && <><label htmlFor="secret-passcode-confirm">Confirm passcode</label><input id="secret-passcode-confirm" type="password" autoComplete="new-password" minLength={6} maxLength={128} value={confirmPasscode} onChange={event => setConfirmPasscode(event.target.value)} placeholder="Repeat the passcode" required /></>}
        <small>{settingUp ? "This passcode is not sent by the app. Share it with your partner privately." : "Use the same passcode created by you and your partner."} It is never saved or sent to the server. If you forget it, saved notes cannot be recovered.</small>
        {settingUp && <button type="button" className="secret-mode-button" onClick={() => setSettingUp(false)}>I already created a passcode</button>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? <><LoaderCircle size={17} className="spin" /> Checking…</> : <><Lock size={16} /> {settingUp ? "Create & unlock" : "Unlock secret space"}</>}</button>
      </form> : <>
        <div className="secret-vault-toolbar"><span><Lock size={15} /> Unlocked on this device</span><button type="button" onClick={lockVault}>Lock</button></div>
        <form className="secret-compose" onSubmit={sendSecret}>
          <label htmlFor="secret-draft">Write a private note</label>
          <textarea id="secret-draft" value={draft} onChange={event => setDraft(event.target.value)} maxLength={3000} placeholder="A thought just for the two of you…" required />
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="btn btn-primary btn-wide" disabled={busy || !draft.trim()}>{busy ? <><LoaderCircle size={17} className="spin" /> Encrypting and sending…</> : <><Send size={16} /> Send encrypted secret</>}</button>
        </form>
        <div className="secret-list-heading"><h2>Shared secrets</h2><button type="button" onClick={refresh} disabled={refreshing} aria-label="Refresh secrets"><RefreshCw size={16} className={refreshing ? "spin" : ""} /></button></div>
        {secrets.length ? <div className="secret-list">{secrets.map(item => <article className="secret-card" key={item.id}><div className="secret-card-meta"><Heart size={14} fill="currentColor" /><span>{item.senderId === user?.id ? "You" : "Your person"} · {new Date(item.createdAt).toLocaleString()}</span></div><p>{item.text}</p></article>)}</div> : <div className="memory-empty"><LockKeyhole size={23} /><b>No secrets yet</b><span>Send a note to start your private space.</span></div>}
        <p className="secret-encryption-note">Notes are encrypted on your device before they are saved. The passcode is not stored, so keep it somewhere safe.</p>
      </>}
    </div>
  );
}
