// Look Away am Handy: vier große Richtungen. Nach dem Tipp verrät nichts mehr, welche es war (Spec Kapitel 6).
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { chooseMs, dirs, leadOf, type LookAction, type LookDir, type LookView } from "../../shared/lookaway.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { hue, PadHead, Ranks, Wait } from "../show/parts.tsx";
import { Arrow } from "./Arrow.tsx";
import { dirNames, news, rules, task, title, verdict } from "./text.ts";
import type { Beat } from "./timeline.ts";

const keys: Record<string, LookDir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
const retryMs = 400; // ohne Bestätigung vom Server wird das Kreuz danach wieder frei

function Cross({
  game,
  beat,
  seat,
  locked,
  online,
  send,
}: {
  game: LookView;
  beat: Beat;
  seat: number;
  locked: boolean;
  online: boolean;
  send: (action: LookAction) => void;
}) {
  const [sent, setSent] = useState(false); // nur, dass getippt wurde, nie wohin
  const live = online && !game.paused && !locked && !sent && (beat === "pick" || beat === "one" || beat === "two");
  // Die Restzeit läuft als CSS-Animation, einmal je Takt angesetzt.
  const [delay] = useState(() => leadOf(game.takt) - game.elapsed);
  const choose = (dir: LookDir, button?: HTMLElement) => {
    if (!live || game.blocked.includes(dir)) return;
    setSent(true);
    button?.blur(); // sonst bliebe nach Tastaturbedienung der Fokusrahmen an der gewählten Taste
    navigator.vibrate?.(20);
    button?.animate([{ transform: "scale(0.94)" }, { transform: "none" }], 120);
    send({ type: "look", dir });
  };
  useEffect(() => {
    if (!sent || locked) return;
    const id = setTimeout(() => setSent(false), retryMs);
    return () => clearTimeout(id);
  }, [sent, locked]);
  const latest = useRef(choose);
  latest.current = choose;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const dir = keys[e.key];
      if (!dir || e.repeat) return;
      e.preventDefault();
      latest.current(dir);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
  const hint = !online
    ? "Verbindung unterbrochen"
    : game.paused
      ? "Pause. Danach beginnt der Takt neu."
      : locked
        ? "Gewählt"
        : beat === "late"
          ? "Zeit um! Du schaust irgendwohin."
          : beat === "lead" && game.catcher === undefined
            ? "Gleich geht’s los …"
            : task(game, seat); // seine Rolle liest man schon im Auftakt
  return (
    <div className="la-hand">
      <div className="la-say">
        <p className="show-status" role="status">
          {hint}
        </p>
        <div className="la-time" data-halted={!!game.paused || undefined}>
          <span style={{ animationDuration: chooseMs + "ms", animationDelay: delay + "ms" } as CSSProperties} />
        </div>
      </div>
      <div className="la-cross" data-dim={!live || undefined}>
        {dirs.map((dir) => (
          <button
            key={dir}
            data-way={dir}
            data-blocked={game.blocked.includes(dir) || undefined}
            aria-label={dirNames[dir]}
            disabled={!live || game.blocked.includes(dir)}
            onPointerDown={(e) => {
              if (e.button === 0) choose(dir, e.currentTarget);
            }}
            onClick={(e) => {
              if (e.detail === 0) choose(dir, e.currentTarget);
            }}
          >
            <Arrow dir={dir} />
          </button>
        ))}
      </div>
    </div>
  );
}

// Die Ansicht zählt Punkte schon ab „3!“. Bis zu den Treffern steht oben der alte Stand, sonst verriete er das Ergebnis.
function pointsOf({ look, seats, catcher }: LookView, beat: Beat, seat: number) {
  const points = seats.find((s) => s.seat === seat)?.points;
  if (points === undefined || !look || beat !== "snap" || look.spared) return points;
  if (!look.seats.some((l) => l.seat === seat && l.caught)) return points;
  const standing = look.seats.length + (catcher === undefined ? 0 : 1);
  return points - (seats.length - standing);
}

function Standing({ game }: { game: LookView }) {
  return (
    <ul className="show-ranks" aria-label="Noch dabei">
      {game.seats
        .filter((s) => s.alive)
        .map((s) => (
          <li key={s.seat} style={hue(s.seat)}>
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
            {s.seat === game.catcher && <strong>Fänger</strong>}
          </li>
        ))}
    </ul>
  );
}

export function LookPad({
  game,
  beat,
  player,
  online,
  send,
}: {
  game: LookView;
  beat: Beat;
  player: Player;
  online: boolean;
  send: (action: LookAction) => void;
}) {
  const { phase, look, seats, winners = [], rounds } = game;
  const me = seats.find((s) => s.seat === player.seat);
  const next = "Du bist bei der nächsten Partie dabei.";
  const face = () => {
    if (phase === "setup") return <Wait title={title} text={rules[game.mode]} />;
    if (phase === "finished" || phase === "roundEnd") {
      const won = winners.includes(player.seat);
      const own = !me ? next : rounds === 1 ? `Platz ${me.place}` : phase === "roundEnd" ? "Gleich kommt die nächste Runde." : "Der Endstand";
      return (
        <Wait title={won ? (winners.length > 1 ? "Geteilter Sieg!" : "Du hast gewonnen!") : verdict(game)} text={own}>
          {rounds > 1 && <Ranks scores={seats} />}
        </Wait>
      );
    }
    // Das Handy greift dem Fernseher nicht vor: Das Ergebnis kommt erst mit den roten Boxen.
    if (look && beat === "snap") return <Wait title="3!" text="Schau auf den Fernseher!" />;
    const mine = look?.seats.find((l) => l.seat === player.seat);
    if (look && mine)
      return (
        <Wait
          title={look.spared ? "Stechen!" : mine.caught ? "Erwischt!" : "Überlebt!"}
          text={look.spared ? "Alle erwischt, niemand scheidet aus." : mine.caught ? `Du wirst Platz ${me?.place}.` : "Weiter geht’s."}
        >
          <div className="la-mine" data-caught={mine.caught || undefined}>
            <Arrow dir={mine.dir} />
          </div>
          <p>{mine.auto ? `Zufällig nach ${dirNames[mine.dir].toLowerCase()} geschaut` : dirNames[mine.dir]}</p>
        </Wait>
      );
    // Der Fänger steht nicht in `look.seats`, seine Richtung ist die des Takts.
    if (look && game.catcher === player.seat) {
      const hits = look.seats.filter((l) => l.caught).length;
      return (
        <Wait title={hits ? `${hits} erwischt!` : "Niemand erwischt!"} text="Du warst der Fänger.">
          <div className="la-mine">
            <Arrow dir={look.caller} />
          </div>
          <p>{dirNames[look.caller]}</p>
        </Wait>
      );
    }
    if (me?.alive)
      return (
        <Cross key={game.step} game={game} beat={beat} seat={me.seat} locked={me.locked} online={online} send={send} />
      );
    return (
      <Wait title={me ? `Raus – Platz ${me.place}` : "Du schaust zu"} text={me ? "Drück den anderen die Daumen!" : next}>
        <p className="la-watch">{game.paused ? "Pause" : look ? news(game, beat) : "Noch dabei:"}</p>
        <Standing game={game} />
      </Wait>
    );
  };
  return (
    <>
      <PadHead
        player={player}
        note={phase === "choose" || phase === "reveal" ? "Takt " + game.takt : undefined}
        points={rounds > 1 && phase !== "setup" ? pointsOf(game, beat, player.seat) : undefined}
      />
      {face()}
    </>
  );
}
