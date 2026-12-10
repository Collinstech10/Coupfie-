import { ArrowLeftRight } from "lucide-react";
import { useStore } from "../store/useStore";
export default function PartnerSwitcher() {
  const user=useStore(s=>s.currentUser), couple=useStore(s=>s.couple), toggle=useStore(s=>s.switchPartner);
  const name=user==="A"?couple.nameA:couple.nameB;
  return <button className="partner-switch" onClick={toggle} title="Switch demo partner"><span className="switch-dot">{user}</span><span>{name}</span><ArrowLeftRight size={15}/><span className="switch-hint">Demo</span></button>;
}
