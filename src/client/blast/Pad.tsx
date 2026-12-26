// Bowser's Big Blast: Handy (Spec 4). Reines 2D, zeigt nur, was der Server meldet.
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { looks, nextSeat, openOf, type BlastAction, type BlastView } from "../../shared/blast.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import type { Clock } from "../eyes/clock.ts";
import { hue, PadHead, verdict, Wait } from "../show/parts.tsx";
import { BombArt } from "./BombArt.tsx";
import { Crown, lookOf, Mark, placeOf, rankOf, seatOf, solid, Soot } from "./parts.tsx";
import { useLeft } from "./time.ts";

type Props = { game: BlastView; player: Player; online: boolean; clock: Clock; send: (action: BlastAction) => void };

const guardMs = 250; // zu Beginn des Zugs, damit kein verirrter Tipp zählt
const paint = (look: number) => ({ "--look": looks[look].hex }) as CSSProperties;

export function BlastPad(props: Props) {
  const { game, player, online } = props;
  const mine = !!game.me && game.phase === "pick" && game.turn === player.seat;
  useBuzz(game, online, player.seat, mine);
  return (
    <>
      {!mine && <PadHead player={player} points={game.me && game.rounds > 1 ? seatOf(game, player.seat)?.points : undefined} />}
      {mine ? <Choose key={game.step} {...props} /> : <Idle {...props} />}
      {game.paused && online && (
        <div className="show-lost" role="status">
          {game.paused === "tv" ? "Pause – der Fernseher ist getrennt" : "Pause – kein Mitspieler verbunden"}
        </div>
      )}
    </>
  );
}

// Vibriert nur bei Übergängen, die dieses Handy miterlebt hat.
function useBuzz(game: BlastView, online: boolean, seat: number, mine: boolean) {
  const last = useRef<number>(undefined);
  useEffect(() => {
    const before = last.current;
    last.current = online ? game.step : undefined;
    if (before === undefined || before === game.step) return;
    if (mine) navigator.vibrate?.(60);
    else if (game.me && game.phase === "explode" && game.turn === seat) navigator.vibrate?.([80, 60, 200]);
  }, [game.step, online]);
}

function Choose({ game, online, clock, send }: Props) {
  const until = useRef(0);
  useLayoutEffect(() => void (until.current = performance.now() + guardMs), []);
  const left = useLeft(game, clock, online);
  const seconds = Math.ceil((left ?? 0) / 1000);
  const usable = online && !!game.me?.canPress;
  const press = (plunger: number) => {
    if (usable && performance.now() >= until.current) send({ type: "press", plunger });
  };
  const open = game.plungers.filter((p) => !p.used).length;
  return (
    <div className="bb-turn">
      <div className="bb-ask">
        <div role="status">
          <h1>Du bist dran!</h1>
          <p>{open === 1 ? "Nur noch einer. Viel Glück …" : "Welchen Zünder drückst du?"}</p>
        </div>
        <span className="bb-clock" role="timer" data-low={seconds <= 3 || undefined}>
          {seconds}
        </span>
      </div>
      <div className="bb-keys" data-size={game.plungers.length}>
        {game.plungers.map(({ look, used }, i) => (
          <button
            key={i}
            type="button"
            style={paint(look)}
            data-used={used || undefined}
            disabled={used || !usable}
            aria-label={`${looks[look].name}, ${looks[look].symbol}${used ? ", schon gedrückt" : ""}`}
            onPointerDown={(e) => e.button === 0 && press(i)}
            onClick={(e) => e.detail === 0 && press(i)}
          >
            <Mark look={look} />
            <span>{used ? "gedrückt" : looks[look].name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Alle Zünder klein, in derselben Reihenfolge wie am Fernseher.
function Row({ game }: { game: BlastView }) {
  const open = game.plungers.filter((p) => !p.used).length;
  return (
    <div className="bb-row" role="img" aria-label={`${open} von ${game.plungers.length} Zündern noch frei`}>
      {game.plungers.map(({ look, used }, i) => (
        <span key={i} style={paint(look)} data-used={used || undefined} data-now={i === game.pressed || undefined}>
          <Mark look={look} />
        </span>
      ))}
    </div>
  );
}

function Face({ who, crown, soot }: { who?: { seat: number; character: number }; crown?: boolean; soot?: boolean }) {
  return (
    who && (
      <div className="bb-hero" style={hue(who.seat)} data-out={soot || undefined}>
        {crown && <Crown />}
        <Avatar id={who.character} seat={who.seat} />
        {soot && <Soot />}
      </div>
    )
  );
}

// Alle Figuren klein: wer noch drin ist, wer gerade drückt, wer schon rußig ist.
function Crew({ game }: { game: BlastView }) {
  const left = game.seats.length - game.out.length;
  return (
    <div className="bb-crew" role="img" aria-label={`Noch ${left} von ${game.seats.length} im Spiel`}>
      {game.seats.map((s) => {
        const out = game.out.includes(s.seat);
        return (
          <span key={s.seat} style={hue(s.seat)} data-out={out || undefined} data-off={!s.online || undefined} data-turn={(!out && s.seat === game.turn) || undefined}>
            <Avatar id={s.character} seat={s.seat} />
          </span>
        );
      })}
    </div>
  );
}

function Idle({ game, player }: Props) {
  const { phase, me } = game;
  if (phase === "setup")
    return (
      <Wait title="Bowser's Big Blast" text="Drückt reihum einen Zünder. Genau einer ist scharf, und niemand weiß welcher.">
        <BombArt />
      </Wait>
    );
  const guest = "Du bist bei der nächsten Partie dabei.";
  if (phase === "finished") {
    const own = seatOf(game, player.seat);
    const place = own && rankOf(game, own.points);
    const first = game.seats.find((s) => rankOf(game, s.points) === 1);
    return (
      <Wait
        title={me && place === 1 ? "Gewonnen!" : verdict(game.seats)}
        text={!me ? guest : place === 1 ? verdict(game.seats) : `Du bist auf Platz ${place} von ${game.seats.length}.`}
      >
        <Face who={me && place === 1 ? player : first} crown />
      </Wait>
    );
  }
  const winner = game.seats.find((s) => !game.out.includes(s.seat));
  if (phase === "roundEnd")
    return (
      <Wait
        title={winner?.seat === player.seat ? "Runde gewonnen!" : `Runde ${game.round} geht an ${solid(winner?.name)}!`}
        text={me ? "Gleich geht es weiter." : guest}
      >
        <Face who={winner} crown />
      </Wait>
    );

  const own = !!me && game.turn === player.seat;
  const out = !!me && game.out.includes(player.seat);
  const who = seatOf(game, game.turn);
  const name = own ? "Du" : who?.name;
  const look = lookOf(game, game.pressed);
  const title =
    phase === "pick"
      ? `${solid(name)} wählt …`
      : phase === "suspense"
        ? "Zisch …"
        : phase === "safe"
          ? "Pffft!"
          : "KA-BLAMM!";
  const news =
    phase === "suspense"
      ? own && game.auto
        ? `${game.auto === "away" ? "Du warst getrennt." : "Zeit um!"} Gedrückt wird ${look?.name}.`
        : `${name} ${own ? "drückst" : "drückt"} ${look?.name}.`
      : phase === "safe"
        ? own
          ? "Glück gehabt!"
          : `${name} hat Glück gehabt.`
        : phase === "explode"
          ? own
            ? "Dich hat es erwischt."
            : `${name} ist raus.`
          : own || openOf(game) > 2
            ? ""
            : openOf(game) === 1
              ? "Nur noch ein Zünder. Autsch."
              : "Nur noch 2 Zünder!";
  const following = nextSeat(game.seats.map((s) => s.seat), game.out, game.turn!);
  const active = game.seats.length - game.out.length;
  const status = !me
    ? guest
    : out
      ? `Du bist raus · Platz ${placeOf(game, player.seat)} von ${game.seats.length}`
      : !own && active > 1 && following === player.seat
        ? "Du bist als Nächstes dran!"
        : "";
  return (
    <Wait title={title} text={news}>
      {own && phase === "suspense" && look ? (
        <div className="bb-big" style={paint(game.plungers[game.pressed!].look)}>
          <Mark look={game.plungers[game.pressed!].look} />
        </div>
      ) : (
        <Face who={own ? player : who} soot={phase === "explode"} />
      )}
      <div className="bb-live">
        <Row game={game} />
        <Crew game={game} />
        <p className="bb-status">{status}</p>
      </div>
    </Wait>
  );
}
