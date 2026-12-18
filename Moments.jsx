import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, CalendarHeart, Cake, CalendarDays, Check, ChevronRight, Heart, RefreshCw, Send, Sparkles, Stars } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

const activities = [
  { title: "A no-phone date", detail: "Put your phones away for 30 minutes. Make a snack, play music and give each other your full attention.", tag: "QUALITY TIME" },
  { title: "Recreate your firsts", detail: "Talk about your first conversation, first picture and the moment you knew this was special.", tag: "MEMORIES" },
  { title: "Tiny surprise mission", detail: "Each partner plans one small surprise under a budget you both agree on.", tag: "SURPRISE" },
  { title: "Dream trip planning", detail: "Choose a place you both want to visit and build a little dream itinerary together.", tag: "DREAM TOGETHER" },
  { title: "Cook-off for two", detail: "Make the same meal together or compete to create the best snack from what you have.", tag: "JUST FOR FUN" },
  { title: "Love letter exchange", detail: "Write five things you appreciate about each other and read them out loud.", tag: "SWEET MOMENT" },
  { title: "The playlist date", detail: "Add three songs that remind you of each other, then explain why you chose them.", tag: "MUSIC" }
];
const weeklyChallenges = [
  "Plan one small thing you have never done together.",
  "Tell each other three things you appreciate this week.",
  "Take a new picture together and save it to Memories.",
  "Have a 20-minute conversation with no distractions.",
  "Choose one shared goal and take the first tiny step."
];
const checkinQuestion = "What are you both doing for fun this week?";

const toLocalDate = value => {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const dateString = date => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};
const mondayOf = date => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return dateString(result);
};
const monthDate = (start, offset) => {
  const targetMonth = start.getMonth() + offset;
  const lastDay = new Date(start.getFullYear(), targetMonth + 1, 0).getDate();
  return new Date(start.getFullYear(), targetMonth, Math.min(start.getDate(), lastDay));
};
const nextMonthlyMilestone = value => {
  const start = toLocalDate(value);
  if (!start) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (today < start) return null;
  let months = Math.max(1, (today.getFullYear() - start.getFullYear()) * 12 + today.getMonth() - start.getMonth());
  let date = monthDate(start, months);
  if (date < today) {
    months += 1;
    date = monthDate(start, months);
  }
  const days = Math.round((date - today) / 86400000);
  const label = months === 1 ? "1 Month Together" : months === 12 ? "1 Year Together" : months > 12 && months % 12 === 0 ? `${months / 12} Years Together` : `${months} Months Together`;
  return { months, date, days, label };
};
const nextAnnual = value => {
  const original = toLocalDate(value);
  if (!original) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let year = today.getFullYear();
  let day = original.getDate();
  let target = new Date(year, original.getMonth(), day);
  if (target.getMonth() !== original.getMonth()) target = new Date(year, original.getMonth() + 1, 0);
  if (target < today) {
    year += 1;
    target = new Date(year, original.getMonth(), original.getDate());
    if (target.getMonth() !== original.getMonth()) target = new Date(year, original.getMonth() + 1, 0);
  }
  return target;
};
const daysUntil = date => Math.round((date - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000);
const prettyDate = date => date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const countdownParts = (date, now) => {
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  const total = Math.max(0, target.getTime() - now);
  return {
    days: Math.floor(total / 86400000),
    hours: Math.floor((total % 86400000) / 3600000),
    minutes: Math.floor((total % 3600000) / 60000),
    seconds: Math.floor((total % 60000) / 1000)
  };
};
const CountdownUnits = ({ date, now }) => {
  const parts = countdownParts(date, now);
  const accessible = parts.days + " days, " + parts.hours + " hours, " + parts.minutes + " minutes and " + parts.seconds + " seconds remaining";
  return <div className="moments-countdown-units" aria-label={accessible}>
    {[[parts.days, "Days"], [parts.hours, "Hours"], [parts.minutes, "Minutes"], [parts.seconds, "Seconds"]].map(([value, label]) =>
      <div className="moments-countdown-unit" key={label}><strong>{String(value).padStart(2, "0")}</strong><small>{label}</small></div>
    )}
  </div>;
};

export default function Moments() {
  const couple = useStore(s => s.couple || {});
  const coupleId = useStore(s => s.coupleId);
  const user = useStore(s => s.user);
  const ownerId = useStore(s => s.coupleOwnerId);
  const loadCouple = useStore(s => s.loadCouple);
  const [anniversary, setAnniversary] = useState(couple.anniversaryDate || "");
  const [myBirthday, setMyBirthday] = useState(couple.myBirthday || "");
  const [partnerBirthday, setPartnerBirthday] = useState(couple.partnerBirthday || "");
  const [cycleDays, setCycleDays] = useState(String(couple.menuRefreshDays || 7));
  const [replayDays, setReplayDays] = useState(String(couple.memoryReplayDays || 3));
  const [savingDates, setSavingDates] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [checkin, setCheckin] = useState(null);
  const [answer, setAnswer] = useState("");
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [checkinError, setCheckinError] = useState("");
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setAnniversary(couple.anniversaryDate || "");
    setMyBirthday(couple.myBirthday || "");
    setPartnerBirthday(couple.partnerBirthday || "");
    setCycleDays(String(couple.menuRefreshDays || 7));
    setReplayDays(String(couple.memoryReplayDays || 3));
  }, [couple.anniversaryDate, couple.myBirthday, couple.partnerBirthday, couple.menuRefreshDays, couple.memoryReplayDays]);

  const weekStart = mondayOf(new Date());
  useEffect(() => {
    if (!coupleId) return;
    let active = true;
    requireSupabase().from("couple_moment_checkins").select("*")
      .eq("couple_id", coupleId).eq("week_start", weekStart).maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setCheckinError(queryError.message);
        else setCheckin(data || null);
      });
    const channel = requireSupabase().channel(`moment-checkin-${coupleId}-${weekStart}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "couple_moment_checkins", filter: `couple_id=eq.${coupleId}` }, async () => {
        const { data } = await requireSupabase().from("couple_moment_checkins").select("*").eq("couple_id", coupleId).eq("week_start", weekStart).maybeSingle();
        if (active) setCheckin(data || null);
      }).subscribe();
    return () => { active = false; requireSupabase().removeChannel(channel); };
  }, [coupleId, weekStart]);

  const myColumn = user?.id === ownerId ? "answer_owner" : "answer_partner";
  const partnerColumn = user?.id === ownerId ? "answer_partner" : "answer_owner";
  const myAnswer = checkin?.[myColumn] || "";
  const partnerAnswer = checkin?.[partnerColumn] || "";

  const upcoming = useMemo(() => {
    const events = [
      anniversary ? { type: "anniversary", label: "Your anniversary", date: nextAnnual(anniversary), icon: "heart" } : null,
      myBirthday ? { type: "birthday", label: `${couple.myName || "Your"} birthday`, date: nextAnnual(myBirthday), icon: "cake" } : null,
      partnerBirthday ? { type: "birthday", label: `${couple.partnerName || "Your partner"}'s birthday`, date: nextAnnual(partnerBirthday), icon: "cake" } : null
    ].filter(item => item?.date).map(item => ({ ...item, days: daysUntil(item.date) }));
    return events.sort((a, b) => a.days - b.days);
  }, [anniversary, myBirthday, partnerBirthday, couple.myName, couple.partnerName]);

  const daysTogether = anniversary ? Math.max(1, Math.floor((new Date().setHours(0,0,0,0) - toLocalDate(anniversary).getTime()) / 86400000) + 1) : null;
  const monthlyMilestone = anniversary ? nextMonthlyMilestone(anniversary) : null;
  const cycle = Number(cycleDays) === 3 ? 3 : 7;
  const cycleIndex = Math.floor(Date.now() / 86400000 / cycle) % activities.length;
  const featured = activities[cycleIndex];
  const challenge = weeklyChallenges[Math.floor(Date.now() / 604800000) % weeklyChallenges.length];
  const celebration = upcoming[0];

  async function saveDates(event) {
    event.preventDefault();
    if (!coupleId || savingDates) return;
    setSavingDates(true); setMessage(""); setError("");
    try {
      const isOwner = user?.id === ownerId;
      const update = {
        anniversary_date: anniversary || null,
        menu_refresh_days: cycle,
        memory_replay_days: Number(replayDays) === 7 ? 7 : 3,
        [isOwner ? "birthday_owner" : "birthday_partner"]: myBirthday || null,
        [isOwner ? "birthday_partner" : "birthday_owner"]: partnerBirthday || null
      };
      const { error: updateError } = await requireSupabase().from("couples").update(update).eq("id", coupleId);
      if (updateError) throw updateError;
      await loadCouple(coupleId);
      setMessage("Your dates and shared experience settings have been saved for both of you.");
    } catch (cause) {
      setError(cause.message || "Couldn't save your dates. Please try again.");
    } finally { setSavingDates(false); }
  }

  async function saveCheckin(event) {
    event.preventDefault();
    const clean = answer.trim();
    if (!clean || !coupleId || savingAnswer) return;
    setSavingAnswer(true); setCheckinError("");
    try {
      let result;
      if (checkin?.id) {
        result = await requireSupabase().from("couple_moment_checkins")
          .update({ [myColumn]: clean }).eq("id", checkin.id).select("*").single();
      } else {
        result = await requireSupabase().from("couple_moment_checkins")
          .insert({ couple_id: coupleId, week_start: weekStart, question: checkinQuestion, [myColumn]: clean }).select("*").single();
        if (result.error?.code === "23505") {
          const { data: existing, error: readError } = await requireSupabase().from("couple_moment_checkins")
            .select("id").eq("couple_id", coupleId).eq("week_start", weekStart).single();
          if (readError) throw readError;
          result = await requireSupabase().from("couple_moment_checkins")
            .update({ [myColumn]: clean }).eq("id", existing.id).select("*").single();
        }
      }
      if (result.error) throw result.error;
      setCheckin(result.data); setAnswer("");
    } catch (cause) {
      setCheckinError(cause.message || "Your answer couldn't be saved.");
    } finally { setSavingAnswer(false); }
  }

  async function shareMonthlyMilestone(milestone) {
    const names = `${couple.nameA || "You"} & ${couple.nameB || "your love"}`;
    const title = `Happy ${milestone.label}, ${names}! 💗`;
    const text = milestone.months === 1
      ? `One month together. One month of little moments, big feelings, learning each other and choosing us. Here's to more laughter, patience, soft moments and memories. Happy 1 month to us! ❤️\\n\\nMade with love on Coupfie.`
      : `Happy ${milestone.label}, ${names}! Another beautiful chapter, another reason to celebrate choosing each other. Here's to the memories we've made and all the ones still waiting for us. ❤️\\n\\nMade with love on Coupfie.`;
    try {
      if (navigator.share) await navigator.share({ title, text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); setMessage("Your anniversary message is copied and ready to share."); }
      else setMessage(text);
    } catch (cause) {
      if (cause?.name !== "AbortError") setError("Couldn't open the share sheet. Try again.");
    }
  }

  async function shareActivity() {
    const title = `${featured.title} · A Coupfie date idea`;
    const text = `${featured.title}\n${featured.detail}\n\nMake a little moment together. ❤️\n\nMade with Coupfie.`;
    try {
      if (navigator.share) await navigator.share({ title, text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); setMessage("Date idea copied. Send it to your partner!"); }
      else setMessage(text);
    } catch (cause) {
      if (cause?.name !== "AbortError") setError("Couldn't share this idea. Try again.");
    }
  }

  async function shareMoment(event = celebration) {
    if (!event) return;
    const isAnniversary = event.type === "anniversary";
    const names = `${couple.nameA || "You"} & ${couple.nameB || "your love"}`;
    const years = anniversary ? Math.max(0, event.date.getFullYear() - toLocalDate(anniversary).getFullYear()) : 0;
    const title = isAnniversary ? `Happy Anniversary, ${names}! ❤️` : `A special birthday for ${names}! 🎂`;
    const prayer = isAnniversary
      ? "May your love keep growing in patience, kindness, peace and joy. May you keep choosing each other, creating beautiful memories and finding strength in every season. Amen. ❤️"
      : "May this new year bring good health, peace, wisdom, open doors and countless reasons to smile. May your love and friendship keep growing. Amen. ❤️";
    const text = `${title}\n\n${isAnniversary ? `Celebrating ${years} year(s) and every little moment in between.\n\n` : ""}${prayer}\n\nWhat are we doing for fun to celebrate?\n\nMade with love on Coupfie.`;
    try {
      if (navigator.share) await navigator.share({ title, text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); setMessage("Celebration card copied. Share it with your people!"); }
      else setMessage(text);
    } catch (cause) {
      if (cause?.name !== "AbortError") setError("Couldn't open the share sheet. Try again.");
    }
  }

  return <div className="moments-page">
    <div className="moments-back"><Link to="/home"><ArrowLeft size={17}/> Back home</Link><span>COUPFIE · OUR MOMENTS</span></div>
    <header className="moments-hero">
      <div className="moments-orbit"><Heart size={28} fill="currentColor"/></div>
      <div className="eyebrow">TWO HEARTS. LITTLE MOMENTS.</div>
      <h1>Our <em>Moments</em></h1>
      <p>A place for your milestones, plans and the memories you're still making.</p>
      {daysTogether !== null && <div className="moments-together"><strong>{daysTogether.toLocaleString()}</strong><span>days of choosing each other</span></div>}
    </header>

    {message && <div className="moments-feedback" role="status"><Check size={16}/>{message}</div>}
    {error && <div className="moments-error" role="alert">{error}</div>}

    <section className="moments-section moments-next">
      <div className="moments-section-head"><div><span className="eyebrow">COMING UP</span><h2>Save the dates</h2></div><CalendarDays/></div>
      {celebration ? <div className="moments-countdown">
        <CountdownUnits date={celebration.date} now={clock}/>
        <div className="moments-count-copy"><b>{celebration.label}</b><span>{prettyDate(celebration.date)}</span><small>{celebration.type === "anniversary" ? "Another chapter in your story." : "Make their day feel extra special."}</small></div>
        <button type="button" className="moments-share" onClick={() => shareMoment(celebration)}><Send size={16}/> Share</button>
      </div> : <div className="moments-empty"><Sparkles/><div><b>Your next special day starts here.</b><span>Add your anniversary and birthdays below to unlock countdowns and celebrations.</span></div></div>}
      {celebration?.days === 0 && <div className="moments-prayer"><b>{celebration.type === "anniversary" ? "A little prayer for you two" : "A birthday blessing"}</b><p>{celebration.type === "anniversary" ? "May your love keep growing in patience, kindness, peace and joy. May you keep choosing each other through every season. Amen. ❤️" : "May this new year bring peace, good health, wisdom, open doors and many beautiful memories. Amen. 🎂"}</p><p className="moments-fun-question">Now, what are you both doing for fun today?</p></div>}
    </section>

    {monthlyMilestone && <section className="moments-section moments-monthly">
      <div className="moments-section-head"><div><span className="eyebrow">EVERY MONTH IS A LITTLE MILESTONE</span><h2>Your monthly anniversary</h2></div><Heart fill="currentColor"/></div>
      <div className="moments-monthly-card">
        <CountdownUnits date={monthlyMilestone.date} now={clock}/>
        <div className="moments-monthly-copy"><span className="moments-monthly-kicker">MILESTONE {monthlyMilestone.months}</span><h3>{monthlyMilestone.label}</h3><p>{prettyDate(monthlyMilestone.date)}</p></div>
      </div>
      <div className="moments-monthly-message">
        <b>{monthlyMilestone.days === 0 ? `Happy ${monthlyMilestone.label.toLowerCase()}! 💗` : "Another little chapter is on its way. 💗"}</b>
        <p>{monthlyMilestone.months === 1
          ? "One month of little conversations, laughter, learning each other and choosing to show up. Celebrate your first month with a note, a photo and one promise for the month ahead."
          : "Every month is another page in your story. Take a moment to remember a favourite memory, say what you appreciate and make one new plan together."}</p>
        {monthlyMilestone.days === 0 && <button type="button" onClick={() => shareMonthlyMilestone(monthlyMilestone)}>Share our milestone <Send size={15}/></button>}
      </div>
    </section>}
    <section className="moments-section">
      <div className="moments-section-head"><div><span className="eyebrow">YOUR IMPORTANT DATES</span><h2>Keep them close</h2></div><Cake/></div>
      <form className="moments-date-form" onSubmit={saveDates}>
        <label><span><Heart size={15}/> The day we became us</span><input type="date" value={anniversary} onChange={e => setAnniversary(e.target.value)}/></label>
        <label><span><Cake size={15}/> My birthday</span><input type="date" value={myBirthday} onChange={e => setMyBirthday(e.target.value)}/></label>
        <label><span><Cake size={15}/> My partner's birthday</span><input type="date" value={partnerBirthday} onChange={e => setPartnerBirthday(e.target.value)}/></label>
        <label><span><RefreshCw size={15}/> Refresh featured activities</span><select value={cycleDays} onChange={e => setCycleDays(e.target.value)}><option value="3">Every 3 days</option><option value="7">Every 7 days</option></select></label>
        <label><span><Sparkles size={15}/> Memory Replay frequency</span><select value={replayDays} onChange={e => setReplayDays(e.target.value)}><option value="3">Every 3 days</option><option value="7">Every 7 days</option></select></label>
        <button className="moments-save" type="submit" disabled={savingDates}>{savingDates ? "Saving…" : "Save our dates"} <ChevronRight size={17}/></button>
        <small className="moments-private-note">These dates are shared only inside your private couple space.</small>
      </form>
    </section>

    <section className="moments-section moments-featured">
      <div className="moments-section-head"><div><span className="eyebrow">A FRESH LITTLE IDEA</span><h2>Just for the two of you</h2></div><Stars/></div>
      <div className="moments-activity"><span className="moments-tag">{featured.tag} · REFRESHES EVERY {cycle} DAYS</span><h3>{featured.title}</h3><p>{featured.detail}</p><button type="button" onClick={shareActivity}>Share this idea <ArrowUpRight size={16}/></button></div>
      <div className="moments-challenge"><span className="eyebrow">THIS WEEK'S COUPLE CHALLENGE</span><p>{challenge}</p><span>Small effort. Beautiful memories. 💗</span></div>
    </section>

    <section className="moments-section moments-checkin">
      <div className="moments-section-head"><div><span className="eyebrow">A QUESTION FOR BOTH OF YOU</span><h2>Make a little plan</h2></div><Sparkles/></div>
      <div className="moments-checkin-card">
        <h3>{checkinQuestion}</h3>
        {myAnswer ? <div className="moments-answer"><small>YOUR ANSWER</small><p>“{myAnswer}”</p></div> : <form onSubmit={saveCheckin}><textarea value={answer} onChange={e => setAnswer(e.target.value)} maxLength={500} placeholder="Tell your partner what you'd love to do…" rows={3}/><button disabled={!answer.trim() || savingAnswer}>{savingAnswer ? "Saving…" : "Share my plan"} <ArrowUpRight size={16}/></button></form>}
        <div className="moments-answer moments-partner-answer"><small>{couple.partnerName || "YOUR PARTNER"}'S ANSWER</small><p>{partnerAnswer ? `“${partnerAnswer}”` : "Waiting for your partner to share their idea… 💗"}</p></div>
        {checkinError && <small className="moments-error">{checkinError}</small>}
      </div>
    </section>
    <div className="moments-footer"><Heart size={15} fill="currentColor"/> Keep choosing each other, one moment at a time.</div>
  </div>;
}
