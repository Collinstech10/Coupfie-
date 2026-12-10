import { useStore } from "./useStore";

export default function Settings() {
  const signOut = useStore(s => s.signOut);
  async function logout() { await signOut(); window.location.assign("/"); }

  return (
    <div className="screen-page">
      <div className="eyebrow">YOUR ACCOUNT</div>
      <h1>Account <em>settings.</em></h1>
      <button type="button" className="settings-logout" onClick={logout}>Log out</button>
    </div>
  );
}
