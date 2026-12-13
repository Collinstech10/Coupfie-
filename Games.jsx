import { Link } from "react-router-dom";
import { ArrowUpRight, Gamepad2, Heart, Sparkles, UsersRound } from "lucide-react";
import { games } from "./games";

export default function Games() {
  return (
    <main className="screen-page games-page games-hub-redesign">
      <section className="games-hero">
        <div className="games-hero-orbit" aria-hidden="true"><span>♡</span><i>✦</i><b>2</b></div>
        <div className="eyebrow"><Sparkles size={13} /> YOUR TWO-PERSON PLAYGROUND</div>
        <h1>A little play.<br /><em>A lot more us.</em></h1>
        <p className="muted">Tiny challenges, honest answers, and the kind of conversations that bring you closer.</p>
        <div className="games-hero-meta">
          <span><Gamepad2 size={15} /> {games.length} games</span>
          <span><Heart size={14} fill="currentColor" /> Made for two</span>
        </div>
      </section>

      <section className="games-sync-card">
        <span className="games-sync-icon"><UsersRound size={19} /></span>
        <span><b>Your answers, together</b><small>Answers sync privately between your paired accounts.</small></span>
        <span className="games-sync-live"><i /> LIVE</span>
      </section>

      <div className="games-section-heading">
        <div><span className="eyebrow">PICK YOUR MOOD</span><h2>What shall we play?</h2></div>
        <span>{games.length} to explore</span>
      </div>

      <div className="game-list games-card-grid">
        {games.map((game, index) => (
          <Link to={`/games/${game.id}`} className={`game-card game-${index} games-card-redesign`} key={game.id}>
            <div className="game-card-topline"><span className="game-emoji">{game.emoji}</span><span className="game-card-index">0{index + 1}</span></div>
            <div className="game-info"><b>{game.title}</b><small>{game.description}</small><span>{game.questions.length} QUESTIONS <i>·</i> PLAY TOGETHER</span></div>
            <span className="game-card-action" aria-hidden="true"><ArrowUpRight size={18} /></span>
          </Link>
        ))}
      </div>

      {!games.length && <div className="memory-empty"><Gamepad2 size={24} /><b>Games are getting ready</b><span>Check back soon for something fun to play together.</span></div>}
      <p className="games-footer-note"><Heart size={13} fill="currentColor" /> No scores. No pressure. Just the two of you.</p>
    </main>
  );
}
