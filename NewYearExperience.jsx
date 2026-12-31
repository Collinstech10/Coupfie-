import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "./useStore";
import { Heart, Sparkles, X, CalendarHeart, MessageCircle, Camera, Film, ArrowUpRight } from "lucide-react";
import "./new-year.css";

const in2026 = value => {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getFullYear() === 2026;
};

export default function NewYearExperience() {
  const messages = useStore(s => s.messages || []);
  const memories = useStore(s => s.memories || []);
  const couple = useStore(s => s.couple || {});
  const coupleId = useStore(s => s.coupleId);
  const session = useStore(s => s.session);
  const [showWrap, setShowWrap] = useState(false);

  const recap = useMemo(() => {
    const yearMessages = messages.filter(item => in2026(item.at || item.created_at));
    const yearMemories = memories.filter(item => in2026(item.at || item.created_at));
    return {
      messages: yearMessages.length,
      memories: yearMemories.length,
      photos: yearMemories.filter(item => (item.type || "").toLowerCase() === "photo" || (item.media_type || "").startsWith("image/")).length,
      videos: yearMemories.filter(item => (item.type || "").toLowerCase() === "video" || (item.media_type || "").startsWith("video/")).length
    };
  }, [messages, memories]);

  if (!session || !coupleId) return null;

  return <>
    <aside className="ny-widget" aria-label="Coupfie 2027">
      <div className="ny-widget-top"><span><Sparkles size={14}/> A NEW CHAPTER</span><strong>2027</strong></div>
      <div className="ny-widget-title">Make this year a little more yours. ♡</div>
      <div className="ny-widget-actions">
        <button type="button" onClick={() => setShowWrap(true)}><Heart size={14} fill="currentColor"/> Our 2026 Wrapped</button>
        <span>Two hearts. One private world.</span>
      </div>
    </aside>
    {showWrap && <div className="ny-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ny-wrap-title">
      <section className="ny-wrap-card">
        <button className="ny-close" type="button" onClick={() => setShowWrap(false)} aria-label="Close"><X/></button>
        <div className="ny-wrap-kicker"><Sparkles size={15}/> YOUR YEAR IN LOVE</div>
        <h2 id="ny-wrap-title">2026, <em>the year of us.</em></h2>
        <p className="ny-wrap-intro">{couple.myName || couple.nameA || "You"} &amp; {couple.partnerName || couple.nameB || "your favourite person"} — every little moment added to your story.</p>
        <div className="ny-stats">
          <div><MessageCircle/><strong>{recap.messages}</strong><span>messages shared</span></div>
          <div><CalendarHeart/><strong>{recap.memories}</strong><span>memories saved</span></div>
          <div><Camera/><strong>{recap.photos}</strong><span>photos kept</span></div>
          <div><Film/><strong>{recap.videos}</strong><span>videos captured</span></div>
        </div>
        <div className="ny-love-note">“The best part of 2026 wasn't the year. It was having you in it.”</div>
        <p className="ny-wrap-foot">More dates. More laughter. More little moments. Here's to 2027. <Heart size={14} fill="currentColor"/></p>
        <Link to="/memories" onClick={() => setShowWrap(false)}>Revisit our memories <ArrowUpRight size={14}/></Link>
      </section>
    </div>}
  </>;
}
