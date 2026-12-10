import { Outlet, useLocation } from "react-router-dom";
import { Heart } from "lucide-react";
import BottomNav from "./BottomNav";
import PartnerSwitcher from "./PartnerSwitcher";
import { useStore } from "../store/useStore";
export default function Layout(){
  const location=useLocation(), user=useStore(s=>s.currentUser), couple=useStore(s=>s.couple);
  const noNav=["/","/onboarding","/invite"].includes(location.pathname);
  return <div className="app-shell"><header className="topbar"><div className="brand-mark"><span className="brand-dots"><i/><i/></span><span>coupfie</span></div>{!noNav&&<div className="topbar-right"><span className="top-love">made for two <Heart size={13} fill="currentColor"/></span><span className="mini-avatar">{user==="A"?couple.avatarA:couple.avatarB}</span></div>}</header><main className={noNav?"page page-full":"page"}><Outlet/></main>{!noNav&&<><PartnerSwitcher/><BottomNav/></>}</div>
}
