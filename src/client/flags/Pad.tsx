// Shy Guy Says am Handy: zwei große Tasten, immer nebeneinander. Das Handy verrät nie, dass oder was gerade kommt
// (Spec Kapitel 4): Zwischen den Takten ändert sich nichts, und die Flaggen sieht man nur am Fernseher.
import { useEffect, useRef, useState } from "react";
import { outTexts, sides, type FlagsAction, type FlagsPadView, type Side } from "../../shared/flags.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { hue, PadHead, Ranks, Wait } from "../show/parts.tsx";
import { FlagArt, sideTexts } from "./FlagArt.tsx";
import { title } from "./Screen.tsx";

function Keys({ game, online, send }: { game: FlagsPadView; online: boolean; send: (action: FlagsAction) => void }) {
  const live = online && !game.paused && game.phase === "play";
  const [down, setDown] = useState<Side>();
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const press = (side: Side) => {
    if (!live) return;
    send({ type: "press", side });
    navigator.vibrate?.(15);
    // Eigener Finger, sofort und immer gleich, egal ob der Server den Druck wertet.
    setDown(side);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDown(undefined), 180);
  };
  return (
    <>
      <div className="fl-keys">
        {sides.map((side) => (
          <button
            key={side}
            className="fl-key"
            data-side={side}
            data-down={down === side || undefined}
            data-sent={(live && game.me?.press === side) || undefined}
            aria-disabled={!live}
            onPointerDown={(e) => e.button === 0 && press(side)}
            onClick={(e) => e.detail === 0 && press(side)}
          >
            <FlagArt side={side} />
            <span>{sideTexts[side].side}</span>
            <small>{sideTexts[side].color}</small>
          </button>
        ))}
      </div>
      <p className="show-status fl-hint" role="status">
        {!online
          ? "Verbindung unterbrochen"
          : game.paused
            ? "Pause: Der Fernseher ist getrennt."
            : "Schau auf den Fernseher!"}
      </p>
    </>
  );
}

// Für Zuschauer: wer noch steht, bei mehreren Runden mit Gesamtstand.
function Crowd({ game }: { game: FlagsPadView }) {
  return (
    <ul className="fl-crowd" aria-label="Wer noch steht">
      {game.seats.map((s) => (
        <li key={s.seat} style={hue(s.seat)} data-out={!s.alive || undefined}>
          <Avatar id={s.character} seat={s.seat} />
          <span className="show-name">{s.name}</span>
          <BotTag seat={s.seat} />
          <small>{s.place ? `Platz ${s.place}` : s.alive ? "steht noch" : "setzt aus"}</small>
          {game.rounds > 1 && <strong>{s.points}</strong>}
        </li>
      ))}
    </ul>
  );
}

export function FlagsPad({
  game,
  player,
  online,
  send,
}: {
  game: FlagsPadView;
  player: Player;
  online: boolean;
  send: (action: FlagsAction) => void;
}) {
  const { phase, me, seats, winners, rounds } = game;
  const own = seats.find((s) => s.seat === player.seat);
  const out = me && own?.out;
  const before = useRef(out);
  useEffect(() => {
    if (out && !before.current) navigator.vibrate?.(120);
    before.current = out;
  }, [out]);
  const standing = seats.filter((s) => s.alive).length;
  const still = `${standing} von ${seats.length} stehen noch`;

  const face = () => {
    if (phase === "setup") return <Wait title={title} text="Sobald der Gastgeber startet, geht es los." />;
    if (phase === "finished") {
      const first = game.champions ?? [];
      const mine = first.includes(player.seat);
      return (
        <Wait
          title={!mine ? "Das war’s!" : first.length > 1 ? "Geteilter Sieg!" : "Du hast gewonnen!"}
          text={me ? (own?.place && rounds === 1 ? `Platz ${own.place} von ${seats.length}` : "Der Endstand") : "Bei der nächsten Partie bist du dabei."}
        >
          {rounds > 1 && <Ranks scores={seats} />}
        </Wait>
      );
    }
    if (!me)
      return (
        <Wait
          title={game.paused ? "Kurze Pause" : winners ? "Runde vorbei" : still}
          text="Du bist bei der nächsten Partie dabei."
        >
          <Crowd game={game} />
        </Wait>
      );
    if (winners)
      return (
        <Wait
          title={winners.includes(player.seat) ? "Runde gewonnen!" : own?.place ? `Platz ${own.place}` : "Runde vorbei"}
          text={rounds > 1 ? `+${own?.gain ?? 0} in dieser Runde` : "Schau auf den Fernseher!"}
        >
          {phase === "roundEnd" && <Ranks scores={seats} />}
        </Wait>
      );
    if (me.alive) return <Keys game={game} online={online} send={send} />;
    return (
      <Wait
        title={out ? "Raus!" : "Kurze Pause"}
        text={out ? outTexts[out] : "Du bist in der nächsten Runde wieder dabei."}
      >
        {out && own?.place && <p className="fl-place">Platz {own.place}</p>}
        <p>{still}</p>
      </Wait>
    );
  };
  return (
    <>
      <PadHead player={player} points={me && rounds > 1 ? own?.points : undefined} />
      {face()}
    </>
  );
}
