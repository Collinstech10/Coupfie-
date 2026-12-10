import { Link } from "react-router-dom";
import { ArrowUpRight, Gamepad2, UsersRound } from "lucide-react";
import { games } from "./games";

export default function Games() {
  return (
    <div className="screen-page games-page">
      <div className="eyebrow">PLAY A LITTLE</div>
      <h1>Fun looks better<br /><em>with two.</em></h1>
      <p className="muted">Choose a game, answer each prompt, and see your partner’s real answers when they join.</p>
      <div className="games-live-note"><UsersRound size={17} /><span>Answers sync between your paired accounts.</span></div>
      <div className="game-list">
        {games.map((game, index) => <Link to={`/games/${game.id}`} className={`game-card game-${index}`} key={game.id}>
          <div className="game-emoji">{game.emoji}</div>
          <div className="game-info"><b>{game.title}</b><small>{game.description}</small><span>{game.questions.length} QUESTIONS · PLAY TOGETHER</span></div>
          <ArrowUpRight />
        </Link>)}
      </div>
      {!games.length && <div className="memory-empty"><Gamepad2 size={24} /><b>Games are getting ready</b><span>Check back soon for something fun to play together.</span></div>}
    </div>
  );
}
