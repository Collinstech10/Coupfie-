import { useStore } from "./useStore";

export default function PartnerSwitcher() {
  const user = useStore((s) => s.currentUser);
  const couple = useStore((s) => s.couple);
  const toggle = useStore((s) => s.switchPartner);
  const name = user === "A" ? couple.nameA : couple.nameB;
  return <button className="partner-switch" onClick={toggle} title="Switch demo partner"><span>{name}</span></button>;
}
