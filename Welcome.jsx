import { motion } from "framer-motion";
import { Heart, Sparkles, MessageCircle, Gamepad2, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Welcome() {
  const navigate = useNavigate();
  return (
    <main className="welcome-page">
      <motion.section className="welcome-screen" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
        <div className="welcome-topline">
          <span className="welcome-live"><i /> YOUR LITTLE WORLD</span>
          <button type="button" onClick={() => navigate("/settings")}>Preferences</button>
        </div>
        <div className="welcome-hero">
          <motion.div className="welcome-orbit" initial={{ scale: 0.92 }} animate={{ scale: 1 }} transition={{ repeat: Infinity, repeatType: "mirror", duration: 2.8 }}>
            <span className="welcome-avatar welcome-avatar-a">🥰</span>
            <span className="welcome-avatar welcome-avatar-b">💗</span>
            <span className="welcome-heart"><Heart size={24} fill="currentColor" /></span>
          </motion.div>
          <span className="welcome-eyebrow"><Sparkles size={14} /> TOGETHER, IN YOUR OWN LITTLE WORLD</span>
          <h1>Small moments.<br /><em>Big love.</em></h1>
          <p>Talk, play, remember, and make ordinary days feel a little more special—with your favorite person.</p>
        </div>
        <button type="button" className="welcome-primary" onClick={() => navigate("/onboarding")}>Make this space yours <ArrowRight size={19} /></button>
        <div className="welcome-preview">
          <button type="button" onClick={() => navigate("/chat")}><MessageCircle size={20} /><span><b>Share a thought</b><small>Send a little love note</small></span><ArrowRight size={17} /></button>
          <button type="button" onClick={() => navigate("/games")}><Gamepad2 size={20} /><span><b>Play together</b><small>Answer, laugh, connect</small></span><ArrowRight size={17} /></button>
        </div>
      </motion.section>
    </main>
  );
}
