import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Heart, MessageCircle, Phone, Gamepad2, MapPin, Images, Sparkles } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

const promptQuestions = [
  "What was your first impression of me?",
  "What's one little thing I do that makes you feel loved?",
  "What's your favourite memory of us so far?",
  "What is one adventure you want us to have together?",
  "When do you feel closest to me?"
];

const localDate = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function Home() {
  const couple = useStore(s => s.couple);
  const coupleId = useStore(s => s.coupleId);
  const user = useStore(s => s.user);
  const ownerId = useStore(s => s.coupleOwnerId);
  const [value, setValue] = useState("");
  const [today, setToday] = useState(() => new Date());
  const [dailyPrompt, setDailyPrompt] = useState(null);
  const [promptLoading, setPromptLoading] = useState(true);
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptError, setPromptError] = useState("");

  useEffect(() => {
    const refresh = () => setToday(new Date());
    const timer = window.setInterval(refresh, 60 * 1000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!coupleId || !user?.id) {
      setPromptLoading(false);
      setDailyPrompt(null);
      return;
    }
    let active = true;
    const db = requireSupabase();
    const date = localDate(new Date());
    const question = promptQuestions[Math.floor(Date.now() / 86400000) % promptQuestions.length];

    async function loadOrCreatePrompt() {
      setPromptLoading(true);
      setPromptError("");
      let { data, error } = await db.from("prompts")
        .select("id, couple_id, question, answer_a, answer_b, prompt_date")
        .eq("couple_id", coupleId)
        .eq("prompt_date", date)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        const created = await db.from("prompts")
          .insert({ couple_id: coupleId, question, prompt_date: date })
          .select("id, couple_id, question, answer_a, answer_b, prompt_date")
          .maybeSingle();
        if (created.error && created.error.code !== "23505") throw created.error;
        data = created.data;
        if (!data) {
          const retry = await db.from("prompts")
            .select("id, couple_id, question, answer_a, answer_b, prompt_date")
            .eq("couple_id", coupleId).eq("prompt_date", date).single();
          if (retry.error) throw retry.error;
          data = retry.data;
        }
      }
      if (active) setDailyPrompt(data);
    }

    loadOrCreatePrompt()
      .catch(error => { if (active) setPromptError(error.message || "Couldn't load today's question."); })
      .finally(() => { if (active) setPromptLoading(false); });

    const channel = db.channel(`daily-prompt-${coupleId}-${date}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "prompts", filter: `couple_id=eq.${coupleId}` }, loadOrCreatePrompt)
      .subscribe();
    return () => {
      active = false;
      db.removeChannel(channel);
    };
  }, [coupleId, user?.id, today.toDateString()]);

  async function submitPrompt() {
    const clean = value.trim();
    if (!clean || !dailyPrompt || !user?.id || promptBusy) return;
    setPromptBusy(true);
    setPromptError("");
    try {
      const answerColumn = user.id === ownerId ? "answer_a" : "answer_b";
      const { data, error } = await requireSupabase().from("prompts")
        .update({ [answerColumn]: clean })
        .eq("id", dailyPrompt.id)
        .eq("couple_id", coupleId)
        .select("id, couple_id, question, answer_a, answer_b, prompt_date")
        .single();
      if (error) throw error;
      setDailyPrompt(data);
      setValue("");
    } catch (error) {
      setPromptError(error.message || "Your answer couldn't be saved.");
    } finally {
      setPromptBusy(false);
    }
  }

  const createdAt = couple.createdAt ? new Date(couple.createdAt) : today;
  const elapsed = Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(createdAt.getFullYear(), createdAt.getMonth(), createdAt.getDate())) / 86400000);
  const days = Math.max(1, elapsed + 1);
  const dateLabel = today.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
  const myAnswer = dailyPrompt ? (user?.id === ownerId ? dailyPrompt.answer_a : dailyPrompt.answer_b) : "";
  const partnerAnswer = dailyPrompt ? (user?.id === ownerId ? dailyPrompt.answer_b : dailyPrompt.answer_a) : "";

  return <div className="home-page">
    <div className="home-greeting"><div><div className="eyebrow">{dateLabel}</div><h1>Hey, {couple.myName || couple.nameA || "love"} <span>☀️</span></h1><p className="muted">A little moment for you two.</p></div><div className="couple-avatars"><span>{couple.avatarA}</span><span>{couple.avatarB}</span></div></div>
    <div className="together-card"><div className="together-top"><span className="pill pill-light"><Heart size={12} fill="currentColor" /> YOUR STORY</span><span className="sparkle">✦</span></div><div className="together-count">{days} <small>{days === 1 ? "day" : "days"}</small></div><p>of choosing each other, {couple.nameA} & {couple.nameB}.</p><div className="together-bottom"><span>Still writing the best parts.</span><span>♡</span></div></div>
    <div className="section-heading"><div><div className="eyebrow">A QUESTION FOR TODAY</div><h2>Little things, big feelings.</h2></div><Sparkles color="#ff8b80" /></div>
    <div className="prompt-card">
      <div className="prompt-number">TODAY'S PROMPT · {localDate(today)}</div>
      {promptLoading ? <p>Loading today's question…</p> : dailyPrompt ? <>
        <h3>{dailyPrompt.question}</h3>
        {myAnswer ? <div className="answer-saved">Your answer: “{myAnswer}”</div> : <div className="answer-row"><input value={value} onChange={event => setValue(event.target.value)} maxLength={1000} placeholder="Tell them what you think…" /><button disabled={!value.trim() || promptBusy} onClick={submitPrompt}>{promptBusy ? "Saving…" : "Send"}</button></div>}
        <div className="answer-saved">{partnerAnswer ? "Your partner answered: “" + partnerAnswer + "”" : "Your partner's answer is still waiting 💗"}</div>
      </> : <p>Today's question isn't available right now.</p>}
      {promptError && <small className="auth-error" role="alert">{promptError}</small>}
    </div>
    <div className="section-heading"><h2>Your space</h2><span className="muted tiny">MAKE A MOMENT</span></div>
    <div className="quick-grid"><Link to="/chat" className="quick-tile tile-coral"><MessageCircle /><b>Chat</b><small>Say it all</small><ArrowUpRight /></Link><Link to="/call" className="quick-tile tile-plum"><Phone /><b>Call</b><small>Voice or video</small><ArrowUpRight /></Link><Link to="/games" className="quick-tile tile-mint"><Gamepad2 /><b>Play</b><small>Just for fun</small><ArrowUpRight /></Link><Link to="/memories" className="quick-tile tile-yellow"><Images /><b>Memories</b><small>Keep the good bits</small><ArrowUpRight /></Link></div>
    <Link to="/location" className="location-strip"><span className="location-icon"><MapPin /></span><span><b>Little check-in</b><small>Share your location privately</small></span><ArrowUpRight /></Link>
  </div>;
}
