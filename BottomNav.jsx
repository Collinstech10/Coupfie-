import { NavLink } from "react-router-dom";
import {
  House,
  MessageCircle,
  Gamepad2,
  Images,
  LockKeyhole,
  Settings,
} from "lucide-react";

const links = [
  { to: "/home", label: "Home", Icon: House },
  { to: "/chat", label: "Chat", Icon: MessageCircle },
  { to: "/games", label: "Play", Icon: Gamepad2 },
  { to: "/memories", label: "Memories", Icon: Images },
  { to: "/secrets", label: "Secrets", Icon: LockKeyhole },
  { to: "/settings", label: "More", Icon: Settings },
];

export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {links.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/home"}
          title={label}
          aria-label={label}
          className={({ isActive }) =>
            isActive ? "nav-item active" : "nav-item"
          }
        >
          <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
