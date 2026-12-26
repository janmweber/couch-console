// Augen auf!: Handy (Spec 5). Reines 2D, ohne Bauplan und ohne die eigene Wahl anzuzeigen.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { rushMs, type EyesAction, type EyesView } from "../../shared/eyes.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { useLeft } from "./clock.ts";
import { isLong, OptionFace, ranking, seatStyle, tileOf } from "./parts.tsx";

const guardMs = 250; // so lange nach dem Erscheinen zählt kein Tipp

type Props = { game: EyesView; player: Player; online: boolean; send: (action: EyesAction) => void };

export function EyesPad(props: Props) {
  const { game, player, online } = props;
  const { me, phase } = game;
  const own = game.seats.find((s) => s.seat === player.seat);
  return (
    <div className="ey-hand" style={seatStyle(player.seat)} data-phase={phase}>
      <div className="ey-bar">
        <Avatar id={player.character} seat={player.seat} />
        <strong>{player.name}</strong>
        <span role="status">{!online ? "Offline" : me && own ? `${own.points} P.` : ""}</span>
      </div>
      <Body {...props} />
    </div>
  );
}

const roundOf = (game: EyesView) => (game.finale ? "Finale · doppelte Punkte" : `Runde ${game.round} von ${game.rounds}`);
const placeOf = (game: EyesView, seat: number) => ranking(game).find((s) => s.seat === seat)?.place;

function Body(props: Props) {
  const { game, player } = props;
  const { me, phase, paused } = game;
  if (paused === "tv") return <Note title="Pause" text="Der Fernseher ist getrennt. Gleich geht es weiter." />;
  if (phase === "setup") return <Note art={<Watcher />} title="Augen auf!" text="Gleich geht es am Fernseher los." />;
  if (!me) return <Spectator game={game} />;
  if (phase === "answer" && game.ask) return <Answer key={game.step} {...props} />;
  if (phase === "reveal" && game.reveal) return <Result game={game} seat={player.seat} />;
  if (phase === "finished") {
    const place = placeOf(game, player.seat);
    const shared = (game.champions?.length ?? 0) > 1;
    return (
      <Note title={place === 1 ? (shared ? "Geteilter Sieg!" : "Gewonnen!") : `Platz ${place}`} tone={place === 1 ? "right" : undefined}>
        <Board game={game} seat={player.seat} />
        <p>„Nochmal“ startet am Fernseher.</p>
      </Note>
    );
  }
  return <Note art={<Watcher />} big title="Schau auf den Fernseher!" text={phase === "reveal" ? "Gleich kommt die Auflösung." : roundOf(game)} />;
}

function Note({
  title,
  text,
  tone,
  art,
  big,
  children,
}: {
  title: string;
  text?: string;
  tone?: "right" | "wrong";
  art?: ReactNode;
  big?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="ey-note" data-tone={tone} data-big={big || undefined}>
      {art}
      <div className="ey-say">
        <div role="status">
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

// Fernseher mit großen Augen
const Watcher = () => (
  <svg className="ey-art" viewBox="0 0 120 92" aria-hidden="true">
    <path d="M42 6l18 15L78 6M34 84h52" fill="none" stroke="#ffca53" strokeWidth="6" strokeLinecap="round" />
    <rect x="6" y="20" width="108" height="60" rx="14" fill="#ffca53" />
    <rect x="15" y="29" width="90" height="42" rx="8" fill="#2a0f1c" />
    {[42, 78].map((x) => (
      <g key={x}>
        <circle cx={x} cy="50" r="15" fill="#fff6e6" />
        <circle cx={x + 2} cy="47" r="7.5" fill="#2a0f1c" />
        <circle cx={x + 5} cy="44" r="2.4" fill="#fff" />
      </g>
    ))}
  </svg>
);
// Geschlossener Vorhang vor den Antworten
const Lid = () => (
  <svg className="ey-art" viewBox="0 0 120 92" aria-hidden="true">
    {[34, 86].map((x) => (
      <g key={x} fill="none" stroke="#fff6e6" strokeWidth="6" strokeLinecap="round">
        <path d={`M${x - 20} 42q20 22 40 0`} />
        <path d={`M${x - 14} 53l-5 9M${x} 56v11M${x + 14} 53l5 9`} />
      </g>
    ))}
  </svg>
);

function Answer({ game, online, send }: Props) {
  const left = useLeft(game, online) ?? 0;
  const [sent, setSent] = useState(false);
  const since = useRef(performance.now());
  // Ging der Tipp mit der Verbindung verloren, kommen die Kacheln zurück. Nur `locked` vom Server zählt.
  useEffect(() => {
    if (!online) setSent(false);
  }, [online]);
  // Deckt alles ab und nennt die Wahl nicht, damit niemand spicken kann.
  if (game.me?.locked || sent) {
    const open = game.seats.filter((s) => s.online && !s.locked).length;
    const wait = open ? ` ${open === 1 ? "Eine Antwort fehlt" : `${open} Antworten fehlen`} noch.` : "";
    return (
      <div className="ey-cover">
        <Note
          art={<Lid />}
          title={game.me?.locked ? "Eingeloggt" : "Wird eingeloggt …"}
          text={!game.me?.locked ? undefined : online ? "Warte auf die anderen." + wait : "Offline – deine Antwort zählt trotzdem."}
        />
      </div>
    );
  }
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

// Die richtige Antwort als Kachel, gleich gefärbt wie am Fernseher.
function Solution({ game }: { game: EyesView }) {
  const { ask, reveal } = game;
  const option = ask!.options[reveal!.correct];
  return (
    <div className="ey-tiles ey-solution">
      <div data-tile={tileOf(reveal!.correct, ask!.options)} data-long={isLong(option)}>
        <OptionFace option={option} index={reveal!.correct} />
      </div>
    </div>
  );
}

function Result({ game, seat }: { game: EyesView; seat: number }) {
  const { reveal } = game;
  const mine = reveal!.answers.find((a) => a.seat === seat);
  const right = mine?.choice === reveal!.correct;
  return (
    <Note
      tone={right ? "right" : "wrong"}
      big
      title={right ? `Richtig! +${mine!.points}` : mine?.choice === undefined ? "Zu langsam" : "Leider falsch"}
    >
      {!right && <p>Richtig war:</p>}
      <Solution game={game} />
      <p>
        Platz {placeOf(game, seat)} von {game.seats.length}
      </p>
    </Note>
  );
}

function Board({ game, seat }: { game: EyesView; seat?: number }) {
  return (
    <ol className="ey-board">
      {ranking(game).map((s) => (
        <li key={s.seat} style={seatStyle(s.seat)} data-own={s.seat === seat || undefined} data-off={!s.online || undefined}>
          <span>{s.place}.</span>
          <Avatar id={s.character} seat={s.seat} />
          <strong>{s.name}</strong>
          <BotTag seat={s.seat} />
          <span>{s.points}</span>
        </li>
      ))}
    </ol>
  );
}

// Wer später dazukam: nur, was ohnehin alle am Fernseher sehen.
function Spectator({ game }: { game: EyesView }) {
  const { phase, ask, reveal, paused } = game;
  const over = phase === "finished";
  const now = paused
    ? "Pause: Gerade ist kein Mitspieler verbunden."
    : phase === "answer"
      ? "Gerade wird getippt."
      : phase === "reveal"
        ? reveal
          ? "Das war richtig:"
          : "Gleich kommt die Auflösung."
        : "Schau auf den Fernseher!";
  return (
    <div className="ey-guest">
      <div className="ey-guest-now">
        <div role="status">
          <h1>{over ? "Partie vorbei" : "Du schaust zu"}</h1>
          {!over && <p className="ey-guest-round">{roundOf(game)}</p>}
          {!over && <p>{now}</p>}
        </div>
        {phase === "answer" && ask && <p className="ey-guest-ask">{ask.text}</p>}
        {phase === "reveal" && ask && reveal && <Solution game={game} />}
        <p className="ey-guest-next">Du bist bei der nächsten Partie dabei.</p>
      </div>
      <Board game={game} />
    </div>
  );
}
