import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Heart, Play, Pause, X, ChevronLeft, ChevronRight, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";
import "./memory-replay.css";

export default function MemoryReplay() {
  const location = useLocation();
  const coupleId = useStore(s => s.coupleId);
  const user = useStore(s => s.user);
  const couple = useStore(s => s.couple || {});
  const [replay, setReplay] = useState(null);
  const [slides, setSlides] = useState([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(true);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!coupleId || !user?.id || !["/home", "/moments", "/memories"].includes(location.pathname)) return;
    let active = true;
    async function loadReplay() {
      setLoading(true); setError("");
      try {
        const db = requireSupabase();
        const { data: rows, error: replayError } = await db.rpc("get_or_create_couple_memory_replay");
        if (replayError) throw replayError;
        const row = Array.isArray(rows) ? rows[0] : rows;
        if (!row?.memory_ids?.length) return;
        const { data: memories, error: memoriesError } = await db.from("memories")
          .select("id,title,note,image,type,media_type,at,created_at")
          .eq("couple_id", coupleId).in("id", row.memory_ids);
        if (memoriesError) throw memoriesError;
        const byId = new Map((memories || []).map(item => [item.id, item]));
        const ordered = row.memory_ids.map(id => byId.get(id)).filter(item => item?.image);
        const resolved = await Promise.all(ordered.map(async item => {
          let url = item.image;
          if (!/^(data:|https?:|blob:)/.test(url || "")) {
            const { data, error: signedError } = await db.storage.from("couple-memories").createSignedUrl(url, 3600);
            if (signedError) throw signedError;
            url = data?.signedUrl || "";
          }
          return { ...item, url, isVideo: item.media_type?.startsWith("video/") || item.type?.toLowerCase() === "video" };
        }));
        if (active && resolved.length) { setReplay(row); setSlides(resolved); setIndex(0); setStarted(true); setFinished(false); setMuted(true); setPlaying(true); }
      } catch (cause) {
        if (active) setError(cause.message || "Your memory replay couldn't load.");
      } finally { if (active) setLoading(false); }
    }
    loadReplay();
    return () => { active = false; };
  }, [coupleId, user?.id, location.pathname]);

  useEffect(() => {
    window.clearTimeout(timerRef.current);
    if (!playing || !slides.length) return undefined;
    timerRef.current = window.setTimeout(() => {
      if (index >= slides.length - 1) { setPlaying(false); setFinished(true); }
      else setIndex(current => current + 1);
    }, slides[index]?.isVideo ? 8500 : 5200);
    return () => window.clearTimeout(timerRef.current);
  }, [playing, index, slides]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  async function dismiss() {
    setPlaying(false);
    window.clearTimeout(timerRef.current);
    try {
      if (replay?.replay_id) {
        const { error: dismissError } = await requireSupabase().rpc("dismiss_couple_memory_replay", { p_replay_id: replay.replay_id });
        if (dismissError) throw dismissError;
      }
      setReplay(null); setSlides([]);
    } catch (cause) {
      setError(cause.message || "Couldn't close this replay yet.");
    }
  }

  function start() {
    if (!slides.length) return;
    if (finished || index === slides.length - 1) setIndex(0);
    setStarted(true); setFinished(false); setPlaying(true);
  }

  function next() {
    setIndex(current => Math.min(slides.length - 1, current + 1));
    setPlaying(false); setStarted(true); setFinished(false);
  }
  function previous() {
    setIndex(current => Math.max(0, current - 1));
    setPlaying(false); setStarted(true); setFinished(false);
  }

  if (!replay || !slides.length || !["/home", "/moments", "/memories"].includes(location.pathname)) return null;
  const current = slides[index];
  const date = current.at || current.created_at;
  const dateLabel = date ? new Date(date).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : "A favourite moment";

  return createPortal(
    <div className="memory-replay-backdrop" role="dialog" aria-modal="true" aria-label="Our Memory Replay">
      <section className={`memory-replay-shell ${playing ? "is-playing" : "is-paused"}`}>
        <div className="memory-replay-top"><span><Sparkles size={14}/> COUPFIE ORIGINAL · OUR STORY</span><button type="button" onClick={dismiss} aria-label="Close memory replay"><X size={20}/></button></div>
        <div className="memory-replay-stage">
          {current.isVideo
            ? <video key={current.id} src={current.url} autoPlay={playing} muted={muted} playsInline loop />
            : <img key={current.id} src={current.url} alt={current.title || "A shared memory"} />}
          <div className="memory-replay-vignette"/>
          {!started && <div className="memory-replay-intro"><span className="memory-replay-heart"><Heart fill="currentColor"/></span><small>A LITTLE TIME CAPSULE FOR</small><h2>{couple.nameA || "You"} <i>&</i> {couple.nameB || "your person"}</h2><p>Your favourite moments, brought together again.</p><button type="button" onClick={start}><Play size={17} fill="currentColor"/> Play our memories</button></div>}
          {playing && <div className="memory-replay-caption"><span>{dateLabel}</span><h2>{current.title || "A moment worth keeping"}</h2>{current.note && <p>{current.note}</p>}</div>}
          <div className="memory-replay-progress">{slides.map((item, i) => <span key={item.id} className={i < index ? "done" : i === index ? "current" : ""}><i/></span>)}</div>
        </div>
        <div className="memory-replay-controls">
          <div className="memory-replay-counter">{String(index + 1).padStart(2, "0")} <small>/ {String(slides.length).padStart(2, "0")}</small></div>
          <div className="memory-replay-buttons">
            <button type="button" onClick={previous} disabled={index === 0} aria-label="Previous memory"><ChevronLeft/></button>
            <button type="button" className="memory-replay-play" onClick={() => playing ? setPlaying(false) : start()} aria-label={playing ? "Pause slideshow" : "Play slideshow"}>{playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}</button>
            <button type="button" onClick={next} disabled={index === slides.length - 1} aria-label="Next memory"><ChevronRight/></button>
          </div>
          <button type="button" className="memory-replay-sound" onClick={() => setMuted(value => !value)} aria-label={muted ? "Unmute videos" : "Mute videos"}>{muted ? <VolumeX/> : <Volume2/>}</button>
        </div>
        <div className="memory-replay-bottom"><span>Made from your shared memories <Heart size={12} fill="currentColor"/></span>{finished && <button type="button" onClick={start}>Replay from beginning</button>}</div>
      </section>
    </div>,
    document.body
  );
}
