// Heiße Kartoffel: Fernseher mit Vorbereitung, HUD über der Bühne und Endkarte (Spec 4.4).
import { useEffect, useRef } from "react";
import { countdownMs, modes, type PotatoMode, type PotatoView, type TaskKind } from "../../shared/potato.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Encore, Setup } from "../show/parts.tsx";
import { HeatMeter, placeOf, seatOf, seatStyle, verdict, winnerOf } from "./parts.tsx";
import { Crown, PotatoArt } from "./PotatoArt.tsx";
import { Stage } from "./Stage.tsx";

type Props = {
  game: PotatoView;
  players: Player[];
  online: boolean;
  back: () => void;
  choose: (mode: PotatoMode) => void;
  begin: () => void;
  again: () => void;
  lobby: () => void;
};

const busy: Record<TaskKind, string> = {
  color: "sucht die Farbe",
  math: "rechnet",
  swipe: "wischt",
  order: "tippt die Symbole",
  bar: "stoppt den Balken",
  item: "sucht das Bild",
};
const modeTexts: Record<PotatoMode, { title: string; text: string }> = {
  single: { title: "1 Runde", text: "Eine Explosion entscheidet alles." },
  ko: { title: "K.O.", text: "Wen es erwischt, der ist raus. Wer übrig bleibt, gewinnt." },
};

export function PotatoScreen(props: Props) {
  const { game } = props;
  const { phase, elapsed } = game;
  useEffect(() => {
    void import("./scene/scene.ts").catch(() => undefined); // schon laden, während sich alle verbinden
  }, []);
  // Die Endkarte wartet nur dann auf die Explosion, wenn sie hier auch zu sehen war.
  const watched = useRef(false);
  if (phase !== "finished") watched.current = true;
  if (phase === "setup")
    return (
      <Setup
        title="Heiße Kartoffel"
        tagline="Aufgabe am Handy lösen, Kartoffel weiterwerfen. Wer sie hat, wenn es knallt, verliert."
        {...props}
      >
        <PotatoArt heat={game.mode === "ko" ? 2 : 0} />
        <div className="show-group" role="group" aria-label="Modus">
          {modes.map((mode) => (
            <button
              key={mode}
              className="show-chip"
              aria-pressed={game.mode === mode}
              disabled={!props.online}
              onClick={() => props.choose(mode)}
            >
              {modeTexts[mode].title}
            </button>
          ))}
          <p className="pt-mode">{modeTexts[game.mode].text}</p>
        </div>
      </Setup>
    );
  const left = game.seats.length - game.out.length;
  return (
    <>
      <Stage game={game} />
      {game.mode === "ko" && phase !== "finished" && (
        <p className="pt-round">
          K.O. · Kartoffel {game.out.length + (phase === "boom" ? 0 : 1)} <strong>Noch {left} im Spiel</strong>
        </p>
      )}
      {phase === "boom" && (
        <div className="pt-gone" role="status">
          {seatOf(game, game.holder)?.name} ist raus!
        </div>
      )}
      {phase === "countdown" && (
        <div key={Math.floor(elapsed / 1000)} className="pt-count" role="status">
          {Math.max(1, Math.ceil((countdownMs - elapsed) / 1000))}
        </div>
      )}
      {game.guests > 0 && phase !== "finished" && (
        <p className="pt-guests">
          {game.guests === 1 ? "Eine Person schaut" : game.guests + " Personen schauen"} zu
        </p>
      )}
      {phase !== "finished" && phase !== "boom" && (
        <div className="pt-hud">
          <Status game={game} />
          <HeatMeter game={game} />
        </div>
      )}
      {phase === "finished" && <Finale late={watched.current} {...props} />}
      {game.paused && (
        <div className="show-lost" role="status">
          {game.paused === "players" ? "Pause – kein Handy verbunden" : "Pause"}
        </div>
      )}
    </>
  );
}

function Status({ game }: { game: PotatoView }) {
  const { phase, doing, flight } = game;
  const holder = seatOf(game, game.holder ?? flight?.to);
  if (!holder) return null;
  const title = phase === "countdown" ? "fängt an" : flight ? "ist dran!" : "hat sie!";
  const text = game.auto
    ? "Autopilot übernimmt"
    : doing
    ? busy[doing.kind] + (doing.total > 1 ? ` ${doing.done + 1}/${doing.total}` : "")
    : phase === "aim"
      ? "zielt …"
      : "";
  return (
    <div className="pt-now" style={seatStyle(holder.seat)} role="status">
      <Avatar id={holder.character} seat={holder.seat} />
      <div>
        <strong className="show-name">
          {holder.name} {title}
        </strong>
        <span>{text}</span>
      </div>
    </div>
  );
}

function Finale({ game, late, ...rest }: Props & { late: boolean }) {
  // Je früher es jemanden erwischt hat, desto weiter hinten.
  const order = [...game.seats].sort((a, b) => game.out.indexOf(b.seat) - game.out.indexOf(a.seat));
  if (order.some((s) => !game.out.includes(s.seat))) order.sort((a, b) => Number(game.out.includes(a.seat)) - Number(game.out.includes(b.seat)));
  const ranked = game.mode === "ko" && game.seats.length > 2;
  const winner = winnerOf(game);
  const hero = winner ?? seatOf(game, game.holder);
  return (
    <div className="pt-end" data-late={late || undefined} aria-live="polite">
      {hero && (
        <div className="pt-hero" data-won={!!winner || undefined} style={seatStyle(hero.seat)}>
          {winner && <Crown />}
          <Avatar id={hero.character} seat={hero.seat} />
        </div>
      )}
      <h1>{verdict(game)}</h1>
      <p>{winner ? "Zuletzt erwischt: " + seatOf(game, game.holder)?.name : "Alle anderen sind gerettet."}</p>
      <ul>
        {order.map((s) => (
          <li key={s.seat} className="show-plate" style={seatStyle(s.seat)} data-caught={(!ranked && s.seat === game.holder) || undefined}>
            {ranked && <strong>{game.out.includes(s.seat) ? placeOf(game, s.seat) : 1}.</strong>}
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
            <small>
              {s.throws} {s.throws === 1 ? "Wurf" : "Würfe"}
            </small>
          </li>
        ))}
      </ul>
      <Encore label="Nochmal" {...rest} />
    </div>
  );
}
