import { useEffect, useState } from "react";
import { Bell, ChevronRight, Heart, LockKeyhole, LogOut, Palette, ShieldCheck, UserRound } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

export default function Settings() {
  const signOut = useStore(s => s.signOut);
  const updateSettings = useStore(s => s.updateSettings);
  const updateCouple = useStore(s => s.updateCouple);
  const settings = useStore(s => s.settings);
  const user = useStore(s => s.user);
  const couple = useStore(s => s.couple);
  const coupleId = useStore(s => s.coupleId);
  const coupleCode = useStore(s => s.coupleCode);
  const updatePassword = useStore(s => s.updatePassword);
  const [name, setName] = useState(user?.user_metadata?.display_name || "");
  const [nameA, setNameA] = useState(couple?.nameA || "");
  const [nameB, setNameB] = useState(couple?.nameB || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setName(user?.user_metadata?.display_name || "");
  }, [user]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme || "light";
  }, [settings.theme]);

  useEffect(() => {
    setNameA(couple?.nameA || "");
    setNameB(couple?.nameB || "");
  }, [couple?.nameA, couple?.nameB]);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (!name.trim()) throw new Error("Your name cannot be empty.");
      const db = requireSupabase();
      const { error: profileError } = await db.from("profiles").update({ display_name: name.trim() }).eq("id", user.id);
      if (profileError) throw profileError;
      const { error: authError } = await db.auth.updateUser({ data: { display_name: name.trim() } });
      if (authError) throw authError;
      setMessage("Profile updated.");
    } catch (cause) {
      setError(cause.message || "Could not update your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCouple(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (!nameA.trim() || !nameB.trim()) throw new Error("Both partner names are required.");
      if (!coupleId) throw new Error("You need a shared space before editing partner names.");
      const db = requireSupabase();
      const { error: coupleError } = await db.from("couples").update({ name_a: nameA.trim(), name_b: nameB.trim() }).eq("id", coupleId);
      if (coupleError) throw coupleError;
      updateCouple({ nameA: nameA.trim(), nameB: nameB.trim() });
      setMessage("Shared space updated.");
    } catch (cause) {
      setError(cause.message || "Could not update your shared space.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      if (password.length < 6) throw new Error("Password must be at least 6 characters.");
      if (password !== confirmPassword) throw new Error("Passwords do not match.");
      const { error: passwordError } = await updatePassword(password);
      if (passwordError) throw passwordError;
      setPassword("");
      setConfirmPassword("");
      setMessage("Password changed.");
    } catch (cause) {
      setError(cause.message || "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!coupleCode) return;
    await navigator.clipboard?.writeText(coupleCode);
    setMessage("Couple code copied.");
  }

  async function logout() {
    await signOut();
    window.location.assign("/");
  }

  return (
    <div className="screen-page settings-page">
      <div className="eyebrow">YOUR ACCOUNT</div>
      <h1>Make it <em>yours.</em></h1>
      <p className="muted">Personalize your profile and your shared space.</p>

      {message && <div className="settings-feedback settings-success" role="status">{message}</div>}
      {error && <div className="settings-feedback auth-error" role="alert">{error}</div>}

      <section className="settings-section">
        <div className="settings-section-heading"><UserRound size={18} /><div><b>Personal profile</b><small>How you appear in Coupfie</small></div></div>
        <form className="settings-form" onSubmit={saveProfile}>
          <label>Your name<input value={name} onChange={event => setName(event.target.value)} maxLength={60} required /></label>
          <label>Email address<input value={user?.email || ""} readOnly /></label>
          <button className="settings-save" disabled={busy}>Save profile</button>
        </form>
      </section>

      {coupleId && <section className="settings-section">
        <div className="settings-section-heading"><Heart size={18} /><div><b>Your shared space</b><small>The two names in your story</small></div></div>
        <form className="settings-form settings-couple-form" onSubmit={saveCouple}>
          <label>First name<input value={nameA} onChange={event => setNameA(event.target.value)} maxLength={60} required /></label>
          <label>Partner name<input value={nameB} onChange={event => setNameB(event.target.value)} maxLength={60} required /></label>
          {coupleCode && <button type="button" className="couple-code-setting" onClick={copyCode}><span><small>COUPLE CODE</small><b>{coupleCode}</b></span><ChevronRight size={17} /></button>}
          <button className="settings-save" disabled={busy}>Save shared names</button>
        </form>
      </section>}

      <section className="settings-section">
        <div className="settings-section-heading"><Palette size={18} /><div><b>Appearance</b><small>Choose how the app feels</small></div></div>
        <div className="settings-choice-row">
          {["light", "warm", "night"].map(theme => <button type="button" key={theme} className={settings.theme === theme ? "active" : ""} onClick={() => { updateSettings({ theme }); document.documentElement.dataset.theme = theme; }}>{theme}</button>)}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading"><Bell size={18} /><div><b>Notifications</b><small>Control app reminders</small></div></div>
        <div className="settings-toggle-row"><div><b>Relationship reminders</b><small>Prompts and shared moments</small></div><button type="button" className={`toggle ${settings.notifications ? "on" : ""}`} onClick={() => updateSettings({ notifications: !settings.notifications })} aria-label="Toggle relationship reminders"><i /></button></div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading"><LockKeyhole size={18} /><div><b>Security</b><small>Protect your account and private notes</small></div></div>
        <form className="settings-form" onSubmit={changePassword}>
          <label>New password<input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={6} autoComplete="new-password" placeholder="At least 6 characters" /></label>
          <label>Confirm password<input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength={6} autoComplete="new-password" placeholder="Repeat password" /></label>
          <button className="settings-save" disabled={busy || !password || !confirmPassword}>Change password</button>
        </form>
      </section>

      <section className="settings-section settings-privacy">
        <ShieldCheck size={20} />
        <div><b>Privacy protected</b><small>Your couple space is restricted to paired accounts.</small></div>
      </section>

      <button type="button" className="settings-logout" onClick={logout}><LogOut size={17} /> Log out</button>
    </div>
  );
}
