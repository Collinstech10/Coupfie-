import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowLeft, Footprints, Heart, Pause, Play, RefreshCw, Target } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

const GOAL = 6000;
const dateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
const startOfWeek = () => {
  const date = new Date();
  date.setDate(date.getDate() - 6);
  return dateKey(date);
};

export default function Walking() {
  const coupleId = useStore(s => s.coupleId);
  const user = useStore(s => s.user);
  const couple = useStore(s => s.couple || {});
  const [steps, setSteps] = useState(0);
  const [partnerSteps, setPartnerSteps] = useState(0);
  const [history, setHistory] = useState([]);
  const [tracking, setTracking] = useState(false);
  const [permission, setPermission] = useState("idle");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const stepsRef = useRef(0);
  const lastStepAt = useRef(0);
  const baseline = useRef(null);
  const wasAbove = useRef(false);
  const saveTimer = useRef(null);

  const saveSteps = useCallback(async (value = stepsRef.current) => {
    if (!coupleId || !user?.id || !Number.isFinite(value)) return;
    setSaving(true);
    try {
      const { error: saveError } = await requireSupabase().from("walking_steps").upsert({
        couple_id: coupleId,
        user_id: user.id,
        step_date: dateKey(),
        steps: Math.max(0, Math.floor(value)),
        updated_at: new Date().toISOString()
      }, { onConflict: "couple_id,user_id,step_date" });
      if (saveError) throw saveError;
    } catch (cause) {
      setError(cause.message || "Your steps couldn't sync. They'll stay on this screen for now.");
    } finally {
      setSaving(false);
    }
  }, [coupleId, user?.id]);

  const loadSteps = useCallback(async () => {
    if (!coupleId || !user?.id) return;
    setError("");
    const { data, error: loadError } = await requireSupabase().from("walking_steps")
      .select("user_id, step_date, steps, updated_at")
      .eq("couple_id", coupleId)
      .gte("step_date", startOfWeek())
      .order("step_date", { ascending: true });
    if (loadError) throw loadError;
    const today = dateKey();
    const rows = data || [];
    const mine = rows.find(row => row.user_id === user.id && row.step_date === today);
    const partner = rows.find(row => row.user_id !== user.id && row.step_date === today);
    stepsRef.current = mine?.steps || 0;
    setSteps(stepsRef.current);
    setPartnerSteps(partner?.steps || 0);
    setHistory(rows);
    setLoaded(true);
  }, [coupleId, user?.id]);

  useEffect(() => {
    let alive = true;
    loadSteps().catch(cause => { if (alive) setError(cause.message || "Couldn't load your walking progress."); });
    const db = requireSupabase();
    const channel = coupleId ? db.channel(`walking-steps-${coupleId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "walking_steps", filter: `couple_id=eq.${coupleId}` }, payload => {
        if (!alive || !payload.new) return;
        const row = payload.new;
        if (row.step_date !== dateKey()) return;
        if (row.user_id === user?.id) {
          stepsRef.current = Math.max(stepsRef.current, row.steps || 0);
          setSteps(stepsRef.current);
        } else setPartnerSteps(row.steps || 0);
      }).subscribe() : null;
    return () => {
      alive = false;
      if (channel) db.removeChannel(channel);
    };
  }, [coupleId, user?.id, loadSteps]);

  useEffect(() => {
    if (!loaded || !tracking) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveSteps(), 2500);
    return () => window.clearTimeout(saveTimer.current);
  }, [steps, loaded, tracking, saveSteps]);

  const stopTracking = useCallback(() => {
    window.removeEventListener("devicemotion", handleMotion);
    setTracking(false);
    saveSteps();
  }, [saveSteps]);

  function handleMotion(event) {
    const acceleration = event.acceleration || event.accelerationIncludingGravity;
    if (!acceleration) return;
    const vector = [acceleration.x || 0, acceleration.y || 0, acceleration.z || 0];
    if (!baseline.current) {
      baseline.current = [...vector];
      return;
    }
    const alpha = 0.88;
    const delta = vector.map((value, index) => {
      const highPass = value - baseline.current[index];
      baseline.current[index] = alpha * baseline.current[index] + (1 - alpha) * value;
      return highPass;
    });
    const magnitude = Math.sqrt(delta.reduce((sum, value) => sum + value * value, 0));
    const threshold = 1.15;
    const now = Date.now();
    if (magnitude > threshold && !wasAbove.current && now - lastStepAt.current > 320) {
      wasAbove.current = true;
      lastStepAt.current = now;
      stepsRef.current += 1;
      setSteps(stepsRef.current);
    } else if (magnitude < threshold * 0.55) {
      wasAbove.current = false;
    }
  }

  async function startTracking() {
    setError("");
    if (!("DeviceMotionEvent" in window)) {
      setError("This browser doesn't expose a motion sensor. Try the latest Chrome on your phone.");
      setPermission("unsupported");
      return;
    }
    try {
      const MotionEvent = window.DeviceMotionEvent;
      if (typeof MotionEvent.requestPermission === "function") {
        const result = await MotionEvent.requestPermission();
        if (result !== "granted") {
          setPermission("denied");
          setError("Motion access was not allowed. Enable Motion & Orientation access in your browser settings and try again.");
          return;
        }
      }
      baseline.current = null;
      wasAbove.current = false;
      lastStepAt.current = 0;
      window.addEventListener("devicemotion", handleMotion);
      setPermission("granted");
      setTracking(true);
    } catch (cause) {
      setPermission("denied");
      setError(cause.message || "Couldn't start the phone's motion sensor.");
    }
  }

  useEffect(() => () => {
    window.removeEventListener("devicemotion", handleMotion);
    window.clearTimeout(saveTimer.current);
    if (stepsRef.current > 0) saveSteps();
  }, [saveSteps]);

  const percent = Math.min(100, Math.round((steps / GOAL) * 100));
  const week = useMemo(() => {
    const result = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date();
      day.setDate(day.getDate() - offset);
      const key = dateKey(day);
      const mine = history.find(row => row.user_id === user?.id && row.step_date === key)?.steps || 0;
      const theirs = history.find(row => row.user_id !== user?.id && row.step_date === key)?.steps || 0;
      result.push({ key, label: day.toLocaleDateString([], { weekday: "short" }), mine, theirs });
    }
    return result;
  }, [history, user?.id]);

  return <div className="screen-page walking-page">
    <div className="walking-topline"><Link to="/home" aria-label="Back home"><ArrowLeft size={19}/></Link><span>MOVE TOGETHER</span><span className="walking-live"><i/> COUPFIE ACTIVE</span></div>
    <header className="walking-heading"><div className="walking-eyebrow"><Heart size={13} fill="currentColor"/> LITTLE STEPS, BIG LOVE</div><h1>Every step <em>counts.</em></h1><p>Walk a little, cheer each other on, and build healthy habits together.</p></header>
    {error && <div className="walking-error" role="alert">{error}</div>}
    <section className="walking-main-card">
      <div className="walking-card-top"><span><Activity size={15}/> TODAY'S ACTIVITY</span><span>{new Date().toLocaleDateString([], { month: "short", day: "numeric" })}</span></div>
      <div className="walking-progress-wrap">
        <div className="walking-progress-ring" style={{ "--walk-progress": `${percent * 3.6}deg` }}>
          <div><Footprints size={25}/><strong>{steps.toLocaleString()}</strong><small>STEPS</small></div>
        </div>
      </div>
      <div className="walking-goal-line"><span><Target size={15}/> Daily goal</span><b>{GOAL.toLocaleString()} steps</b></div>
      <div className="walking-progress-track"><span style={{ width: `${percent}%` }}/></div>
      <div className="walking-progress-caption"><b>{percent}% complete</b><span>{Math.max(0, GOAL - steps).toLocaleString()} to go</span></div>
      <button type="button" className={`walking-track-button ${tracking ? "is-tracking" : ""}`} onClick={tracking ? stopTracking : startTracking}>
        {tracking ? <><Pause size={18}/> Pause step tracking</> : <><Play size={18} fill="currentColor"/> Start walking</>}
      </button>
      <div className="walking-sensor-note">{tracking ? "Your phone is listening for walking movement." : "Tap Start walking and keep Coupfie open while you walk."}</div>
    </section>
    <section className="walking-couple-card">
      <div className="walking-section-title"><div><span>THE TWO OF YOU</span><h2>Today's little race</h2></div><Heart size={19}/></div>
      <div className="walking-couple-row">
        <div className="walking-person"><span className="walking-avatar">♡</span><div><b>You</b><small>{steps.toLocaleString()} steps</small></div></div>
        <div className="walking-versus">VS</div>
        <div className="walking-person partner"><span className="walking-avatar">♡</span><div><b>{couple.partnerName || "Your person"}</b><small>{partnerSteps.toLocaleString()} steps</small></div></div>
      </div>
      <div className="walking-couple-progress"><span style={{ width: `${Math.round((steps + partnerSteps ? steps / (steps + partnerSteps) : 0.5) * 100)}%` }}/></div>
      <p>{steps === partnerSteps ? "You're matching each other's energy. 💗" : steps > partnerSteps ? "You're leading today. Save some steps for your person! 💗" : "Your person is ahead today. Time for a little walk? 💗"}</p>
    </section>
    <section className="walking-week-card">
      <div className="walking-section-title"><div><span>YOUR ROUTINE</span><h2>Last 7 days</h2></div><RefreshCw size={17}/></div>
      <div className="walking-week-bars">{week.map(day => <div className="walking-week-day" key={day.key}><div className="walking-bar-pair"><i style={{ height: `${Math.max(4, Math.min(100, day.mine / GOAL * 100))}%` }}/><i className="partner-bar" style={{ height: `${Math.max(4, Math.min(100, day.theirs / GOAL * 100))}%` }}/></div><small>{day.label}</small></div>)}</div>
      <div className="walking-legend"><span><i/> You</span><span><i/> {couple.partnerName || "Partner"}</span></div>
    </section>
    <p className="walking-footnote">Step tracking uses your phone's motion sensor while this screen is open. Browser-based Coupfie cannot reliably count steps in the background or while the app is closed.</p>
  </div>;
}
