import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Heart, LogOut } from "lucide-react";
import BottomNav from "./BottomNav";
import { useStore } from "./useStore";

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const couple = useStore(s => s.couple);
  const signOut = useStore(s => s.signOut);
  const noNav = ["/", "/welcome", "/onboarding", "/invite"].includes(location.pathname);

  async function logout() {
    await signOut();
    navigate("/welcome", { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark"><Heart size={18} fill="currentColor" /><span>coupfie</span></div>
        {!noNav && <div className="topbar-actions"><span className="layout-couple">{couple.nameA && couple.nameB ? `${couple.nameA} & ${couple.nameB}` : "Your space"}</span><button className="logout-button" type="button" onClick={logout} title="Log out"><LogOut size={17} /><span>Log out</span></button></div>}
      </header>
      <main className="page"><Outlet /></main>
      {!noNav && <BottomNav />}
    </div>
  );
}
