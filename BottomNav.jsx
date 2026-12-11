import { NavLink } from "react-router-dom";
import { House, MessageCircle, Gamepad2, Images, Settings, LockKeyhole } from "lucide-react";
const links=[["/home","Home",House],["/chat","Chat",MessageCircle],["/games","Play",Gamepad2],["/memories","Memories",Images],["/secrets","Secrets",LockKeyhole],["/settings","More",Settings]];
export default function BottomNav(){return <nav className="bottom-nav" aria-label="Main navigation">{links.map(([to,label,Icon])=><NavLink key={to} to={to} title={label} className={({isActive})=>isActive?"nav-item active":"nav-item"}><Icon size={20} aria-hidden="true"/><span>{label}</span></NavLink>)}</nav>}
