import { Outlet, useLocation } from "react-router-dom";
import { Heart } from "lucide-react";
import BottomNav from "./BottomNav";
import PartnerSwitcher from "./PartnerSwitcher";
import { useStore } from "./useStore";

export default function Layout() {
  const location = useLocation();
  const couple = useStore((s) => s.couple);
  const noNav = ["/", "/welcome", "/onboarding", "/invite"].includes(location.pathname);
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark"><Heart size={18} fill="currentColor" /><span>coupfie</span></div>
        {!noNav && <PartnerSwitcher />}
      </header>
      <main className="page"><Outlet /></main>
      {!noNav && <BottomNav />}
    </div>
  );
}
