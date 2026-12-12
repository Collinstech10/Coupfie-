import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Heart, RefreshCw } from "lucide-react";
import { games } from "./games";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

export default function GamePlay() {
  const { id } = useParams();
  const navigate = useNavigate();
  const game = useMemo(() => games.find(item => item.id === id), [id]);
  const user = useStore(s => s.user);
  const coupleId = useStore(s => s.coupleId);
  const couple = useStore(s => s.couple);
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState("");
  const [partnerAnswer, setPartnerAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const partnerName = couple.partnerName || (user?.id === useStore.getState().coupleOwnerId ? couple.nameB : couple.nameA) || "Your partner";

  useEffect(() => {
    if (!game || !coupleId || !user?.id) return;
    const db = requireSupabase();
    let alive = true;
    const partnerId = user.id === useStore.getState().coupleOwnerId
      ? useStore.getState().couple?.partnerId
      : useStore.getState().coupleOwnerId;
    const load = async () => {
      const { data, error: loadError } = await db.from("couple_game_answers")
        .select("player_id, answer")
        .eq("couple_id", coupleId).eq("game_id", game.id).eq("round", round);
      if (!alive) return;
      if (loadError) { setError(loadError.message); return; }
      setAnswer(data?.find(row => row.player_id === user.id)?.answer || "");
      setPartnerAnswer(data?.find(row => row.player_id === partnerId)?.answer || "");
    };
    load();
    const channel = db.channel(`game-${coupleId}-${game.id}-${round}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "couple_game_answers", filter: `couple_id=eq.${coupleId}` }, load)
      .subscribe();
    return () => { alive = false; db.removeChannel(channel); };
  }, [game, coupleId, user?.id, round]);

  if (!game) return <div className="screen-page"><h1>Game not found</h1><button className="text-button" onClick={() => navigate("/games")}><ArrowLeft size={16} /> All games</button></div>;

  async function submitAnswer(event) {
    event.preventDefault();
    const clean = answer.trim();
    if (!clean || !user?.id || !coupleId) return;
    setBusy(true); setError("");
    try {
      const { error: saveError } = await requireSupabase().from("couple_game_answers").upsert({
        couple_id: coupleId,
        game_id: game.id,
        round,
        player_id: user.id,
        answer: clean,
        updated_at: new Date().toISOString()
      }, { onConflict: "couple_id,game_id,round,player_id" });
      if (saveError) throw saveError;
    } catch (cause) { setError(cause.message || "Could not save your answer."); }
    finally { setBusy(false); }
  }

  async function refreshPartnerAnswer() {
    setRefreshing(true);
    try {
      const partnerId = user.id === useStore.getState().coupleOwnerId
        ? useStore.getState().couple?.partnerId
        : useStore.getState().coupleOwnerId;
      const { data, error: readError } = await requireSupabase().from("couple_game_answers")
        .select("answer").eq("couple_id", coupleId).eq("game_id", game.id).eq("round", round).eq("player_id", partnerId).maybeSingle();
      if (readError) throw readError;
      setPartnerAnswer(data?.answer || "");
    } catch (cause) { setError(cause.message || "Could not refresh the game."); }
    finally { setRefreshing(false); }
  }

  return (
    <div className="screen-page gameplay real-gameplay">
      <button className="text-button" onClick={() => navigate("/games")}><ArrowLeft size={16} /> All games</button>
      <div className="gameplay-icon">{game.emoji}</div>
      <div className="eyebrow">QUESTION {round + 1} OF {game.questions.length}</div>
      <div className="progress"><span style={{ width: `${((round + 1) / game.questions.length) * 100}%` }} /></div>
      <h1>{game.title}</h1>
      <section className="question-card">
        <span>ANSWER FOR YOUR PARTNER</span>
        <h2>{game.questions[round]}</h2>
        <form className="live-game-answer" onSubmit={submitAnswer}>
          <label htmlFor="game-answer">Your answer</label>
          <textarea id="game-answer" value={answer} onChange={event => setAnswer(event.target.value)} placeholder="Write your honest answer…" maxLength={1000} required />
          <button className="btn btn-primary btn-wide" type="submit" disabled={busy || !answer.trim()}>{busy ? "Saving…" : answer ? "Save my answer" : "Send my answer"}</button>
        </form>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className={`partner-answer ${partnerAnswer ? "is-ready" : ""}`}>
          <div><small>{partnerName.toUpperCase()}’S ANSWER</small><p>{partnerAnswer || "Waiting for your partner to answer this question…"}</p></div>
          <button type="button" className="game-refresh" onClick={refreshPartnerAnswer} disabled={refreshing} aria-label="Refresh partner answer"><RefreshCw size={16} className={refreshing ? "spin" : ""} /></button>
        </div>
        <div className="game-round-actions">
          <span><Heart size={15} /> Answers are shared only with your couple</span>
          {round > 0 && <button type="button" className="text-button" onClick={() => setRound(value => value - 1)}>Previous</button>}
          {round < game.questions.length - 1
            ? <button type="button" className="text-button" onClick={() => setRound(value => value + 1)}>Next <ArrowRight size={16} /></button>
            : <button type="button" className="text-button" onClick={() => navigate("/games")}>Finish <ArrowRight size={16} /></button>}
        </div>
      </section>
    </div>
  );
}
