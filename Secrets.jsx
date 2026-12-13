import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LockKeyhole, Lock, Unlock, ImagePlus, Video, Clock3, Trash2, RefreshCw, LoaderCircle, Heart, X } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

const BUCKET = "couple-secrets";
const MAX_BYTES = 50 * 1024 * 1024;
const EXPIRY_OPTIONS = [
  { label: "30 seconds", seconds: 30 },
  { label: "1 minute", seconds: 60 },
  { label: "5 minutes", seconds: 300 },
  { label: "1 hour", seconds: 3600 },
  { label: "24 hours", seconds: 86400 },
  { label: "7 days", seconds: 604800 }
];
const encoder = new TextEncoder();
const toBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const formatRemaining = ms => {
  if (ms <= 0) return "Expired";
  const total = Math.ceil(ms / 1000);
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.floor(total / 60)}m ${total % 60}s`;
  if (total < 86400) return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
  return `${Math.floor(total / 86400)}d ${Math.floor((total % 86400) / 3600)}h`;
};

async function hashPasscode(passcode, salt) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passcode), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, material, 256);
}
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

export default function Secrets() {
  const coupleId = useStore(state => state.coupleId);
  const user = useStore(state => state.user);
  const [items, setItems] = useState([]);
  const [file, setFile] = useState(null);
  const [expiry, setExpiry] = useState("300");
  const [customExpiry, setCustomExpiry] = useState("");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [vaultConfig, setVaultConfig] = useState(null);
  const [vaultLoading, setVaultLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");

  const loadVaultConfig = useCallback(async () => {
    const { data, error: configError } = await requireSupabase()
      .from("secret_vault_settings").select("passcode_salt,passcode_hash").eq("couple_id", coupleId).maybeSingle();
    if (configError) throw configError;
    setVaultConfig(data || null);
  }, [coupleId]);

  const loadMedia = useCallback(async () => {
    if (!coupleId || !unlocked) return;
    const db = requireSupabase();
    const { data, error: queryError } = await db.from("secret_media")
      .select("id,couple_id,sender_id,object_path,mime_type,file_size,expires_at,created_at")
      .eq("couple_id", coupleId).gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }).limit(100);
    if (queryError) throw queryError;
    const rows = await Promise.all((data || []).map(async row => {
      const remainingSeconds = Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000);
      if (remainingSeconds <= 0) return { ...row, signedUrl: null };
      const { data: signed, error: signedError } = await db.storage.from(BUCKET).createSignedUrl(row.object_path, Math.max(1, Math.min(60, remainingSeconds)));
      if (signedError) return { ...row, signedUrl: null };
      return { ...row, signedUrl: signed.signedUrl };
    }));
    setItems(rows.filter(row => row.signedUrl));
  }, [coupleId, unlocked]);

  useEffect(() => {
    if (!coupleId) { setVaultLoading(false); return; }
    let active = true;
    setVaultLoading(true);
    loadVaultConfig().catch(cause => { if (active) setError(cause.message || "Could not check the secret-space lock."); })
      .finally(() => { if (active) setVaultLoading(false); });
    return () => { active = false; };
  }, [coupleId, loadVaultConfig]);

  useEffect(() => {
    if (!coupleId || !unlocked) return;
    let active = true;
    const db = requireSupabase();
    db.functions.invoke("cleanup-secret-media").catch(() => {});
    loadMedia().catch(cause => { if (active) setError(cause.message || "Could not load your private media."); });
    const channel = db.channel(`secret-media-${coupleId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "secret_media", filter: `couple_id=eq.${coupleId}` }, () => {
        if (active) loadMedia().catch(() => {});
      }).subscribe();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const signedUrlRefresh = window.setInterval(() => { if (active) loadMedia().catch(() => {}); }, 45000);
    return () => { active = false; window.clearInterval(tick); window.clearInterval(signedUrlRefresh); db.removeChannel(channel); };
  }, [coupleId, unlocked, loadMedia]);

  useEffect(() => {
    if (!preview) return;
    const fresh = items.find(item => item.id === preview.id);
    if (fresh) setPreview(fresh);
    else if (new Date(preview.expires_at).getTime() <= Date.now()) setPreview(null);
  }, [items, preview?.id]);

  const activeItems = useMemo(() => items.filter(item => new Date(item.expires_at).getTime() > now), [items, now]);

  // Render the viewer at document.body so transformed app-shell ancestors cannot
  // constrain position:fixed on mobile browsers.
  useEffect(() => {
    if (!preview) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = event => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [preview?.id]);

  async function setupOrUnlock(event) {
    event.preventDefault();
    const code = passcode.trim();
    if (code.length < 8) { setError("Use a passphrase with at least 8 characters."); return; }
    setBusy(true); setError("");
    try {
      if (!vaultConfig) {
        if (code !== confirmPasscode.trim()) throw new Error("The passphrases do not match.");
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const hash = await hashPasscode(code, salt);
        const { error: insertError } = await requireSupabase().from("secret_vault_settings").insert({
          couple_id: coupleId, created_by: user.id, passcode_salt: toBase64(salt), passcode_hash: toBase64(hash)
        });
        if (insertError) {
          if (insertError.code === "23505") {
            await loadVaultConfig();
            throw new Error("Your partner has already created the shared passphrase. Enter it to unlock.");
          }
          throw insertError;
        }
        setVaultConfig({ passcode_salt: toBase64(salt), passcode_hash: toBase64(hash) });
      } else {
        const candidate = await hashPasscode(code, fromBase64(vaultConfig.passcode_salt));
        if (!equalBytes(new Uint8Array(candidate), fromBase64(vaultConfig.passcode_hash))) {
          throw new Error("That passphrase is incorrect. Try again.");
        }
      }
      setUnlocked(true);
      setPasscode(""); setConfirmPasscode(""); setError("");
    } catch (cause) {
      setError(cause.message || "Could not unlock Secret Space.");
    } finally { setBusy(false); }
  }

  function lockVault() {
    setUnlocked(false);
    setItems([]);
    setPreview(null);
    setFile(null);
    setPasscode("");
    setConfirmPasscode("");
    setError("");
    const picker = document.getElementById("secret-media-file");
    if (picker) picker.value = "";
  }

  async function sendMedia(event) {
    event.preventDefault();
    if (!file || !user?.id || !coupleId) return;
    if (file.size > MAX_BYTES) { setError("Choose a file smaller than 50 MB."); return; }
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setError("Only photos and videos are supported."); return;
    }
    let expiresAt;
    if (expiry === "custom") {
      expiresAt = new Date(customExpiry);
      if (!customExpiry || Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
        setError("Choose a future expiry time."); return;
      }
      if (expiresAt.getTime() > Date.now() + 30 * 86400000) {
        setError("Custom expiry must be within the next 30 days."); return;
      }
    }
    setBusy(true); setError("");
    const db = requireSupabase();
    const objectPath = `${coupleId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    try {
      const { error: uploadError } = await db.storage.from(BUCKET).upload(objectPath, file, {
        contentType: file.type, cacheControl: "0", upsert: false
      });
      if (uploadError) throw uploadError;
      if (expiry !== "custom") expiresAt = new Date(Date.now() + Number(expiry) * 1000);
      if (expiresAt.getTime() <= Date.now()) {
        await db.storage.from(BUCKET).remove([objectPath]);
        throw new Error("That expiry time passed while uploading. Please choose a later time.");
      }
      const { error: insertError } = await db.from("secret_media").insert({
        couple_id: coupleId, sender_id: user.id, object_path: objectPath,
        mime_type: file.type, file_size: file.size, expires_at: expiresAt.toISOString()
      });
      if (insertError) {
        await db.storage.from(BUCKET).remove([objectPath]);
        throw insertError;
      }
      setFile(null); setCustomExpiry(""); setExpiry("300");
      const picker = document.getElementById("secret-media-file");
      if (picker) picker.value = "";
      await loadMedia();
    } catch (cause) {
      setError(cause.message || "Could not send this media. Please try again.");
    } finally { setBusy(false); }
  }

  async function deleteOwn(item) {
    if (item.sender_id !== user?.id) return;
    setBusy(true); setError("");
    try {
      const db = requireSupabase();
      const { error: storageError } = await db.storage.from(BUCKET).remove([item.object_path]);
      if (storageError) throw storageError;
      const { error: rowError } = await db.from("secret_media").delete().eq("id", item.id);
      if (rowError) throw rowError;
      setItems(current => current.filter(entry => entry.id !== item.id));
      if (preview?.id === item.id) setPreview(null);
    } catch (cause) { setError(cause.message || "Could not delete this media."); }
    finally { setBusy(false); }
  }

  async function refresh() {
    setRefreshing(true); setError("");
    try { await loadMedia(); }
    catch (cause) { setError(cause.message || "Could not refresh your secret space."); }
    finally { setRefreshing(false); }
  }

  if (!coupleId) return <div className="screen-page"><div className="eyebrow">PRIVATE FOR TWO</div><h1>Your secret space</h1><p className="muted">Pair your accounts first to share private media with your person.</p></div>;

  if (vaultLoading) return <div className="screen-page secrets-page"><div className="secret-lock-mark"><LockKeyhole size={23} /></div><h1>Your secret <em>space.</em></h1><p className="muted">Checking your shared lock…</p></div>;

  if (!unlocked) return (
    <div className="screen-page secrets-page">
      <div className="secret-lock-mark"><LockKeyhole size={23} /></div>
      <div className="eyebrow">PRIVATE FOR TWO</div>
      <h1>{vaultConfig ? <>Unlock your secret <em>space.</em></> : <>Create your shared <em>lock.</em></>}</h1>
      <p className="muted">{vaultConfig ? "Enter the shared passphrase you and your person agreed on." : "Create one shared passphrase. Your partner will enter the same passphrase on their device."}</p>
      <form className="secret-lock-card" onSubmit={setupOrUnlock}>
        <label htmlFor="secret-passcode">{vaultConfig ? "Shared passphrase" : "Create passphrase"}</label>
        <input id="secret-passcode" type="password" autoComplete="current-password" minLength={8} maxLength={128} value={passcode} onChange={event => setPasscode(event.target.value)} placeholder="At least 8 characters" required />
        {!vaultConfig && <><label htmlFor="secret-passcode-confirm">Confirm passphrase</label><input id="secret-passcode-confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPasscode} onChange={event => setConfirmPasscode(event.target.value)} placeholder="Enter it again" required /></>}
        <small>The passphrase is stored as a salted PBKDF2 verifier, never as plain text. Both partners must use the same passphrase. This locks the in-app viewer; it does not encrypt media files at rest.</small>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="btn btn-primary btn-wide" disabled={busy || passcode.trim().length < 8}>
          {busy ? <><LoaderCircle size={17} className="spin" /> Checking…</> : <><Unlock size={16} /> {vaultConfig ? "Unlock Secret Space" : "Create shared lock"}</>}
        </button>
      </form>
    </div>
  );

  return (
    <div className="screen-page secrets-page secrets-page-redesign">
      <section className="secret-space-hero">
        <div className="secret-space-hero-copy">
          <span className="eyebrow"><LockKeyhole size={12} /> PRIVATE FOR TWO</span>
          <h1>Our little <em>secret.</em></h1>
          <p>Photos and videos that stay in your shared space only for as long as you choose.</p>
          <span className="secret-vault-status"><i /> VAULT UNLOCKED</span>
        </div>
        <div className="secret-space-art" aria-hidden="true"><LockKeyhole size={43} /><span>♡</span><i>✦</i></div>
        <button type="button" className="secret-lock-button secret-lock-button-hero" onClick={lockVault}><Lock size={15} /> Lock vault</button>
      </section>
      <div className="secret-section-heading"><span className="eyebrow">SHARE SOMETHING PRIVATE</span><b>Send a disappearing moment</b></div>
      <form className="secret-compose secret-compose-redesign" onSubmit={sendMedia}>
        <label htmlFor="secret-media-file">Choose a photo or video</label>
        <label className="secret-media-picker" htmlFor="secret-media-file">
          {file ? <><Heart size={19} /> <span>{file.name}</span></> : <><ImagePlus size={20} /> <span>Tap to choose media</span></>}
        </label>
        <input id="secret-media-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,video/mp4,video/webm,video/quicktime" onChange={event => setFile(event.target.files?.[0] || null)} />
        {file && <small>{(file.size / 1024 / 1024).toFixed(1)} MB · {file.type.startsWith("video/") ? "Video" : "Photo"}</small>}
        <label htmlFor="secret-expiry">When should it disappear?</label>
        <select id="secret-expiry" value={expiry} onChange={event => setExpiry(event.target.value)}>
          {EXPIRY_OPTIONS.map(option => <option key={option.seconds} value={String(option.seconds)}>{option.label}</option>)}
          <option value="custom">Choose date & time</option>
        </select>
        {expiry === "custom" && <input type="datetime-local" value={customExpiry} min={new Date(Date.now() + 60000).toISOString().slice(0, 16)} onChange={event => setCustomExpiry(event.target.value)} required />}
        <small>Media disappears from the vault when its timer ends. Expired files are permanently purged by the secure cleanup process. Save or screen-recording outside Coupfie cannot be technically prevented.</small>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="btn btn-primary btn-wide" disabled={busy || !file}>
          {busy ? <><LoaderCircle size={17} className="spin" /> Sending privately…</> : <><LockKeyhole size={16} /> Send to our secret space</>}
        </button>
      </form>

      <div className="secret-list-heading secret-list-heading-redesign"><div><span className="eyebrow">ONLY YOU TWO CAN SEE</span><h2>Private moments</h2></div><button type="button" onClick={refresh} disabled={refreshing} aria-label="Refresh secret media"><RefreshCw size={16} className={refreshing ? "spin" : ""} /></button></div>
      {activeItems.length ? <div className="secret-list">
        {activeItems.map(item => <article className="secret-card secret-media-card secret-media-card-redesign" key={item.id}>
          <button type="button" className="secret-media-preview" onClick={() => setPreview(item)}>
            {item.mime_type.startsWith("video/") ? <><video src={item.signedUrl} muted playsInline preload="metadata" /><span className="secret-video-overlay"><Video size={22} /> Play privately</span></> : <img src={item.signedUrl} alt="Private shared moment" loading="lazy" />}
          </button>
          <div className="secret-card-meta"><Heart size={14} fill="currentColor" /><span>{item.sender_id === user?.id ? "You sent this" : "Your person sent this"}</span></div>
          <div className="secret-media-footer"><span><Clock3 size={14} /> Disappears in {formatRemaining(new Date(item.expires_at).getTime() - now)}</span>
            {item.sender_id === user?.id && <button type="button" onClick={() => deleteOwn(item)} disabled={busy} aria-label="Delete media now"><Trash2 size={15} /></button>}
          </div>
        </article>)}
      </div> : <div className="memory-empty"><LockKeyhole size={23} /><b>No private moments yet</b><span>Send a photo or video to start your shared secret space.</span></div>}

      {preview && new Date(preview.expires_at).getTime() > now && createPortal(
        <div className="secret-lightbox" role="dialog" aria-modal="true" aria-label="Private media viewer">
          <button type="button" className="secret-lightbox-close" onClick={() => setPreview(null)} aria-label="Close"><X size={22} /></button>
          <div className="secret-lightbox-media">
            {preview.mime_type.startsWith("video/") ? <video src={preview.signedUrl} controls autoPlay playsInline controlsList="nodownload" /> : <img src={preview.signedUrl} alt="Private shared moment" />}
          </div>
          <div className="secret-lightbox-timer"><Clock3 size={15} /> Expires in {formatRemaining(new Date(preview.expires_at).getTime() - now)}</div>
        </div>,
        document.body
      )}
      <p className="secret-encryption-note">Only your paired accounts can access this private bucket. Signed viewing links are short-lived. Expiry hides media immediately; the server cleanup removes the stored file.</p>
    </div>
  );
}
