import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Heart, MessageCircle, Phone, Gamepad2, MapPin, Images, Sparkles, Footprints, CalendarHeart, Sparkles as SparklesIcon } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

const christmasIdeas = [
  "Make hot chocolate together, put on your favourite Christmas film and keep your phones away.",
  "Dress up a little and have a cosy Christmas dinner date at home.",
  "Take a night walk to admire Christmas lights and take a couple photo.",
  "Exchange tiny surprise gifts with a handwritten love note.",
  "Create a playlist of songs that remind you of each other and slow-dance to one."
];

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
  const [christmasIdeaIndex, setChristmasIdeaIndex] = useState(0);
  const christmasDays = Math.max(0, Math.ceil((new Date(today.getFullYear(), 11, 25) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000));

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

  return <div className="home-page home-redesign">
    <section className="home-hero">
      <div className="home-hero-copy">
        <div className="eyebrow home-date">{dateLabel}</div>
        <h1>Hey, {couple.myName || couple.nameA || "love"} <span aria-hidden="true">✦</span></h1>
        <p>A little moment for the two of you.</p>
      </div>
      <div className="couple-avatars home-avatars" aria-label="You and your partner">
        <span>{couple.avatarA}</span><span>{couple.avatarB}</span>
      </div>
    </section>
    <section className="christmas-card" aria-label="Coupfie Christmas season">
      <div className="christmas-card-top"><span className="christmas-kicker">✦ COUPFIE CHRISTMAS ✦</span><span className="christmas-countdown">{christmasDays === 0 ? "Merry Christmas! 🎄" : christmasDays + " days to Christmas"}</span></div>
      <h2>A little more magic, just for two. 🎄</h2>
      <p>Make this season yours with sweet moments, tiny surprises and memories you will keep.</p>
      <button type="button" className="christmas-reveal" onClick={() => setChristmasIdeaIndex(index => (index + 1) % christmasIdeas.length)}><span className="christmas-spark">✧</span> Reveal a Christmas date idea <span aria-hidden="true">↗</span></button>
      <div className="christmas-idea" aria-live="polite"><b>YOUR LITTLE CHRISTMAS PLAN</b>{christmasIdeas[christmasIdeaIndex]}</div>
    </section>
    <section className="together-card together-card-v2">
      <div className="together-top"><span className="pill pill-light"><Heart size={13} fill="currentColor" /> YOUR STORY</span><span className="story-sparkle" aria-hidden="true">✦</span></div>
      <div className="together-count">{days}<small>{days === 1 ? "day" : "days"} together</small></div>
      <p className="story-caption">of choosing each other, <strong>{couple.nameA}</strong> &amp; <strong>{couple.nameB}</strong>.</p>
      <div className="together-bottom"><span>Still writing the best parts.</span><span aria-hidden="true">♡</span></div>
    </section>
    <section className="home-section prompt-section">
      <div className="section-heading home-section-heading">
        <div><div className="eyebrow">A QUESTION FOR TODAY</div><h2>Little things, big feelings.</h2></div>
        <span className="section-icon"><Sparkles size={21}/></span>
      </div>
      <div className="prompt-card prompt-card-v2">
        <div className="prompt-number">TODAY'S PROMPT <span>·</span> {localDate(today)}</div>
        {promptLoading ? <p>Finding today's question…</p> : dailyPrompt ? <>
          <h3>{dailyPrompt.question}</h3>
          {myAnswer ? <div className="answer-saved"><span className="answer-label">YOUR ANSWER</span><p>“{myAnswer}”</p></div> : <div className="answer-row"><input value={value} onChange={event => setValue(event.target.value)} maxLength={1000} placeholder="Tell them what you think…" /><button disabled={!value.trim() || promptBusy} onClick={submitPrompt}>{promptBusy ? "Saving…" : "Send"}</button></div>}
          <div className="answer-saved partner-answer-saved"><span className="answer-label">THEIR ANSWER</span><p>{partnerAnswer ? "“" + partnerAnswer + "”" : "Your partner's answer is still waiting 💗"}</p></div>
        </> : <p>Today's question isn't available right now.</p>}
        {promptError && <small className="auth-error" role="alert">{promptError}</small>}
      </div>
    </section>
    <section className="home-section">
      <div className="section-heading home-section-heading space-heading"><div><div className="eyebrow">MADE FOR TWO</div><h2>Your space</h2></div><span className="muted tiny">MAKE A MOMENT</span></div>
      <div className="quick-grid home-quick-grid">
        <Link to="/chat" className="quick-tile tile-coral"><span className="tile-icon"><MessageCircle/></span><b>Chat</b><small>Say it all</small><ArrowUpRight className="tile-arrow"/></Link>
        <Link to="/call" className="quick-tile tile-plum"><span className="tile-icon"><Phone/></span><b>Call</b><small>Voice or video</small><ArrowUpRight className="tile-arrow"/></Link>
        <Link to="/games" className="quick-tile tile-mint"><span className="tile-icon"><Gamepad2/></span><b>Play</b><small>Just for fun</small><ArrowUpRight className="tile-arrow"/></Link>
        <Link to="/memories" className="quick-tile tile-yellow"><span className="tile-icon"><Images/></span><b>Memories</b><small>Keep the good bits</small><ArrowUpRight className="tile-arrow"/></Link>
      </div>
      <Link to="/moments" className="walking-home-tile moments-home-tile"><span className="walking-home-icon"><CalendarHeart/></span><span><b>Our Moments</b><small>Anniversaries, birthdays and little plans for two</small></span><ArrowUpRight/></Link>
      <Link to="/suite" className="walking-home-tile moments-home-tile"><span className="walking-home-icon"><SparklesIcon/></span><span><b>Relationship Suite</b><small>Time capsules, love letters, games and more</small></span><ArrowUpRight/></Link>
      <Link to="/together" className="walking-home-tile moments-home-tile"><span className="walking-home-icon"><SparklesIcon/></span><span><b>Our little world</b><small>Calendar, love notes, moods, date nights and shared dreams</small></span><ArrowUpRight/></Link>
      <Link to="/walking" className="walking-home-tile"><span className="walking-home-icon"><Footprints/></span><span><b>Walk together</b><small>Count your steps and cheer each other on</small></span><ArrowUpRight/></Link>
      <Link to="/location" className="location-strip home-location-strip"><span className="location-icon"><MapPin/></span><span><b>Little check-in</b><small>Share your location privately</small></span><ArrowUpRight/></Link>
    </section>
  </div>;
}
