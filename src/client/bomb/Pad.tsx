import { useEffect, useState, type CSSProperties } from "react";
import { moduleNames, stageCount, type BombMove, type BombView } from "../../shared/bomb.ts";
import type { Player } from "../../shared/protocol.ts";
import { colors } from "../duel/Booths.tsx";
import { BadgeCard } from "./Badge.tsx";
import { Code, Hold, Keypad, Switches, Wires } from "./Modules.tsx";
import { Lamps, stars, useFlash, useFresh } from "./util.tsx";

export function BombPad({
  game,
  player,
  online,
  send,
}: {
  game: BombView;
  player: Player;
  online: boolean;
  send: (move: BombMove) => void;
}) {
  const [pending, setPending] = useState(false);
  const effect = useFlash(game, player.seat);
  useEffect(() => setPending(false), [game]);
  useFresh(game.flash?.n, () => {
    if (game.flash?.seat === player.seat)
      navigator.vibrate?.(game.flash.kind === "strike" ? [70, 50, 70] : 40);
  });
  const index = game.team.findIndex((m) => m.seat === player.seat);
  const me = game.team[index];
  const style = { "--hue": colors[index] ?? "#ffbc22" } as CSSProperties;
  if (!me || !game.module || !game.badge)
    return (
      <div className="bomb-pad" style={style}>
        <div className="pad-note">
          <h2>Du bist bei der nächsten Partie dabei.</h2>
          <p>Schau solange auf den Fernseher und feuere die anderen an.</p>
        </div>
      </div>
    );
  const { phase, module } = game;
  const locked =
    !online || pending || !!game.paused || phase !== "armed" || me.solved || me.bypassed;
  const commit = (move: BombMove) => {
    setPending(true);
    send(move);
  };
  let body;
  if (phase === "finished")
    body = (
      <div className="pad-note">
        <h2>{game.outcome === "defused" ? "Entschärft! " + stars(game) : "BUMM!"}</h2>
        <p>Warte auf den Gastgeber.</p>
      </div>
    );
  else if (phase === "finale")
    body = (
      <div className="module finale">
        <p>Alle gleichzeitig halten!</p>
        <Hold
          holding={me.holding}
          locked={!online || !!game.paused}
          hold={(down) => send({ kind: "hold", down })}
        />
        <div className="progress" style={{ "--p": game.hold } as CSSProperties}>
          <span />
        </div>
      </div>
    );
  else if (me.bypassed)
    body = (
      <div className="pad-note">
        <h2>Überbrückt</h2>
        <p>Deine Plakette steht jetzt am Fernseher.</p>
      </div>
    );
  else if (me.solved || phase === "cleared")
    body = (
      <div className="pad-note good">
        <h2>✓ Entschärft!</h2>
        <p>{phase === "cleared" ? "Gleich kommt der nächste Zünder." : "Hilf den anderen mit deiner Plakette."}</p>
      </div>
    );
  else
    body = (
      <>
        <small className="module-title">Dein Modul · {moduleNames[module.kind]}</small>
        {module.kind === "wires" ? (
          <Wires key={game.stage} module={module} locked={locked} commit={commit} />
        ) : module.kind === "switches" ? (
          <Switches key={game.stage} module={module} locked={locked} commit={commit} />
        ) : module.kind === "code" ? (
          <Code key={game.stage} module={module} locked={locked} commit={commit} />
        ) : (
          <Keypad key={game.stage} module={module} locked={locked} commit={commit} />
        )}
        {phase === "intro" && <div className="veil">Gleich scharf – schau auf den Fernseher!</div>}
      </>
    );
  return (
    <div className={"bomb-pad" + effect} style={style}>
      <div className="pad-bar">
        <strong>{player.name}</strong>
        <span>
          Zünder {game.stage}/{stageCount}
        </span>
        <span className={"clock" + (game.seconds <= 10 && phase !== "finished" ? " urgent" : "")}>
          {game.seconds} s
        </span>
        <Lamps strikes={game.strikes} />
      </div>
      <div className="module-area">{body}</div>
      {phase !== "finished" && phase !== "finale" && <BadgeCard badge={game.badge} />}
      {game.paused && (
        <div className="bomb-lost">
          {game.paused === "host" ? "Fernseher getrennt – Pause" : "Team getrennt – Pause"}
        </div>
      )}
    </div>
  );
}
