import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "./useStore";
import { Heart, Volume2, VolumeX, Sparkles, X, CalendarHeart, MessageCircle, Camera, Film } from "lucide-react";
import "./new-year.css";

const target = new Date(2027, 0, 1, 0, 0, 0, 0);
const in2026 = value => {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getFullYear() === 2026;
};

function playCelebration() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const context = new Audio();
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
  notes.forEach((frequency, index) => {
    const start = context.currentTime + index * 0.19;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.5);
  });
  window.setTimeout(() => context.close().catch(() => {}), 1800);
}

const parts = ms => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor(total % 86400 / 3600), minutes: Math.floor(total % 3600 / 60), seconds: total % 60 };
};

export default function NewYearExperience() {
  const messages = useStore(s => s.messages || []);
  const memories = useStore(s => s.memories || []);
  const couple = useStore(s => s.couple || {});
  const coupleId = useStore(s => s.coupleId);
  const session = useStore(s => s.session);
  const [now, setNow] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [showWrap, setShowWrap] = useState(false);
  const [celebrated, setCelebrated] = useState(false);
  const [showFireworks, setShowFireworks] = useState(false);
  const previous = useRef(Date.now());
  const lastSpoken = useRef(null);
  const countdown = parts(target.getTime() - now);
  const isNewYear = now >= target.getTime();

  const recap = useMemo(() => {
    const yearMessages = messages.filter(item => in2026(item.at));
    const yearMemories = memories.filter(item => in2026(item.at || item.created_at));
    return {
      messages: yearMessages.length,
      memories: yearMemories.length,
      photos: yearMemories.filter(item => (item.type || "").toLowerCase() === "photo" || (item.media_type || "").startsWith("image/")).length,
      videos: yearMemories.filter(item => (item.type || "").toLowerCase() === "video" || (item.media_type || "").startsWith("video/")).length
    };
  }, [messages, memories]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("ny-2027-active", isNewYear);
    document.body.classList.toggle("ny-2027-active", isNewYear);
    return () => {
      document.documentElement.classList.remove("ny-2027-active");
      document.body.classList.remove("ny-2027-active");
    };
  }, [isNewYear]);

  useEffect(() => {
    if (!isNewYear || celebrated) return;
    setCelebrated(true);
    setShowFireworks(true);
    const timer = window.setTimeout(() => setShowFireworks(false), 12000);
    return () => window.clearTimeout(timer);
  }, [isNewYear, celebrated, soundEnabled]);

  useEffect(() => {
    const wasBefore = previous.current < target.getTime();
    previous.current = now;
    if (wasBefore && now >= target.getTime()) {
      setShowFireworks(true);
      if (soundEnabled) playCelebration();
    }
  }, [now, soundEnabled]);

  const enableSound = () => {
    setSoundEnabled(value => {
      const next = !value;
      if (next && isNewYear) playCelebration();\n      if (!next && "speechSynthesis" in window) window.speechSynthesis.cancel();
      return next;
    });
  };

  if (!session || !coupleId) return null;

  return <>
    <aside className={`ny-widget ${isNewYear ? "ny-widget-live" : ""}`} aria-label="Coupfie New Year countdown">
      <div className="ny-widget-top"><span><Sparkles size={14}/> COUPFIE NEW YEAR</span><button type="button" onClick={enableSound} aria-label={soundEnabled ? "Mute spoken countdown and celebration" : "Enable spoken countdown and celebration"} title={soundEnabled ? "Mute countdown voice" : "Enable countdown voice"}>{soundEnabled ? <Volume2 size={16}/> : <VolumeX size={16}/>}</button></div>
      <div className="ny-widget-title">{isNewYear ? "Happy New Year, lovebirds! ✨" : "Our next chapter begins in…"}</div>
      {!isNewYear && <div className="ny-countdown">{Object.entries(countdown).map(([label, value]) => <div key={label}><strong>{String(value).padStart(2, "0")}</strong><small>{label}</small></div>)}</div>}
      <div className="ny-widget-actions"><button type="button" onClick={() => setShowWrap(true)}><Heart size={14} fill="currentColor"/> Our 2026 Wrapped</button><span>{isNewYear ? "Here's to us in 2027" : "A new year, together"}</span></div>
    </aside>
    {showFireworks && <div className="ny-fireworks" aria-hidden="true"><div className="ny-burst burst-one"/> <div className="ny-burst burst-two"/> <div className="ny-burst burst-three"/><div className="ny-confetti">{Array.from({length:48},(_,i)=><i key={i} style={{"--i":i,"--x":(i*37)%100+"%","--delay":(i%9)*-.17+"s"}}/>)}</div><div className="ny-celebration-copy"><span>♡</span><b>HAPPY NEW YEAR!</b><strong className="ny-year-mark">2027</strong><small>Two hearts. One more beautiful year.</small><p className="ny-couple-prayer">May this new year bring every couple deeper love, patience, understanding and peace. May your homes be filled with joy, your hearts stay kind, and your bond grow stronger through every season. May you keep choosing each other, celebrating the little things, and creating memories worth keeping. May 2027 be full of answered prayers, good health, progress and beautiful surprises. Amen. ❤️</p><button type="button" onClick={()=>setShowFireworks(false)}>Continue to 2027</button></div></div>}
    {showWrap && <div className="ny-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ny-wrap-title">
      <section className="ny-wrap-card"><button className="ny-close" type="button" onClick={()=>setShowWrap(false)} aria-label="Close"><X/></button>
        <div className="ny-wrap-kicker"><Sparkles size={15}/> YOUR YEAR IN LOVE</div>
        <h2 id="ny-wrap-title">2026, <em>the year of us.</em></h2>
        <p className="ny-wrap-intro">{couple.myName || couple.nameA || "You"} & {couple.partnerName || couple.nameB || "your favourite person"} — every little moment added to your story.</p>
        <div className="ny-stats"><div><MessageCircle/><strong>{recap.messages}</strong><span>messages shared</span></div><div><CalendarHeart/><strong>{recap.memories}</strong><span>memories saved</span></div><div><Camera/><strong>{recap.photos}</strong><span>photos kept</span></div><div><Film/><strong>{recap.videos}</strong><span>videos captured</span></div></div>
        <div className="ny-love-note">“The best part of 2026 wasn't the year. It was having you in it.”</div>
        <p className="ny-wrap-foot">More dates. More laughter. More little moments. Here's to 2027. <Heart size={14} fill="currentColor"/></p>
        <Link to="/memories" onClick={()=>setShowWrap(false)}>Revisit our memories</Link>
      </section>
    </div>}
  </>;
}
