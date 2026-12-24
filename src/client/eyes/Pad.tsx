// Augen auf!: Handy (Spec 5). Reines 2D, ohne Bauplan und ohne die eigene Wahl anzuzeigen.
import { useEffect, useRef, useState } from "react";
import { rushMs, type EyesAction, type EyesView } from "../../shared/eyes.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { useLeft } from "./clock.ts";
import { isLong, OptionFace, ranking, seatStyle, tileOf } from "./parts.tsx";

const guardMs = 250; // so lange nach dem Erscheinen zählt kein Tipp

type Props = { game: EyesView; player: Player; online: boolean; send: (action: EyesAction) => void };

export function EyesPad(props: Props) {
  const { game, player, online } = props;
  const { me, phase, paused } = game;
  const own = game.seats.find((s) => s.seat === player.seat);
  return (
    <div className="ey-hand" style={seatStyle(player.seat)}>
      <div className="ey-bar">
        <Avatar id={player.character} />
        <strong>{player.name}</strong>
        <span>{!online ? "Offline" : me && own ? `${own.points} P.` : ""}</span>
      </div>
      {paused === "tv" ? (
        <Note title="Pause" text="Der Fernseher ist getrennt. Gleich geht es weiter." />
      ) : !me && phase !== "setup" ? (
        <Note title="Du schaust zu" text="Du bist bei der nächsten Partie dabei." />
      ) : phase === "answer" && game.ask ? (
        <Answer key={game.step} {...props} />
      ) : phase === "reveal" && game.reveal ? (
        <Result game={game} seat={player.seat} />
      ) : phase === "finished" ? (
        <Note title={placeOf(game, player.seat) === 1 ? "Gewonnen!" : `Platz ${placeOf(game, player.seat)}`} text="„Nochmal“ startet am Fernseher." />
      ) : phase === "setup" ? (
        <Note title="Augen auf!" text="Gleich geht es am Fernseher los." />
      ) : (
        <Note title="Schau auf den Fernseher!" />
      )}
    </div>
  );
}

function Note({ title, text, tone }: { title: string; text?: string; tone?: "right" | "wrong" }) {
  return (
    <div className="ey-note" data-tone={tone} role="status">
      <h1>{title}</h1>
      {text && <p>{text}</p>}
    </div>
  );
}

const placeOf = (game: EyesView, seat: number) => ranking(game).find((s) => s.seat === seat)?.place;

function Answer({ game, online, send }: Props) {
  const left = useLeft(game, online) ?? 0;
  const [sent, setSent] = useState(false);
  const since = useRef(performance.now());
  // Ging der Tipp mit der Verbindung verloren, kommen die Kacheln zurück. Nur `locked` vom Server zählt.
  useEffect(() => {
    if (!online) setSent(false);
  }, [online]);
  if (game.me?.locked) return <Note title="Eingeloggt" text="Warte auf die anderen." />;
  if (sent) return <Note title="Wird eingeloggt …" />;
  const options = game.ask!.options;
  const choose = (choice: number) => {
    if (!online || performance.now() - since.current < guardMs) return;
    navigator.vibrate?.(30);
    setSent(true);
    send({ type: "lock", choice });
  };
  return (
    <div className="ey-answer">
      <div className="ey-head">
        <h1>{game.ask!.text}</h1>
        <span className="ey-clock" role="timer" data-low={left <= rushMs || undefined}>
          {Math.ceil(left / 1000)}
        </span>
      </div>
      <div className="ey-tiles">
        {options.map((option, i) => (
          <button
            key={i}
            type="button"
            data-tile={tileOf(i, options)}
            data-long={isLong(option)}
            disabled={!online}
            onPointerDown={(e) => e.button === 0 && choose(i)}
            onClick={(e) => e.detail === 0 && choose(i)}
          >
            <OptionFace option={option} index={i} />
          </button>
        ))}
      </div>
    </div>
  );
}

function Result({ game, seat }: { game: EyesView; seat: number }) {
  const { ask, reveal } = game;
  const mine = reveal!.answers.find((a) => a.seat === seat);
  const place = `Platz ${placeOf(game, seat)}`;
  if (mine?.choice === reveal!.correct) return <Note tone="right" title={`Richtig! +${mine.points}`} text={place} />;
  return (
    <Note
      tone="wrong"
      title={mine?.choice === undefined ? "Zu langsam" : "Leider falsch"}
      text={`Richtig war: ${ask!.options[reveal!.correct].text} · ${place}`}
    />
  );
}
