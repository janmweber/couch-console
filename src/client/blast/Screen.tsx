// Bowser's Big Blast: Fernseher mit Vorbereitung, HUD über der Bühne, Rundenstand und Endkarte (Spec 3).
import { isTight, openOf, roundOptions, type BlastAction, type BlastView } from "../../shared/blast.ts";
import type { Player } from "../../shared/protocol.ts";
import type { CSSProperties } from "react";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import type { Clock } from "../eyes/clock.ts";
import { champions, countPoints, Encore, hue, Ranks, Setup, verdict } from "../show/parts.tsx";
import { BombArt } from "./BombArt.tsx";
import { Crown, lookOf, Mark, rankOf, seatOf, solid } from "./parts.tsx";
import { Stage } from "./Stage.tsx";
import { useLeft } from "./time.ts";

type Props = {
  game: BlastView;
  players: Player[];
  online: boolean;
  clock: Clock;
  send: (action: BlastAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

export function BlastScreen(props: Props) {
  const { game, players, online, clock, send } = props;
  const { phase } = game;
  if (phase === "setup")
    return (
      <Setup
        title="Bowser's Big Blast"
        tagline="Reihum drückt jeder einen Zünder. Genau einer ist scharf. Wer bleibt übrig?"
        players={players}
        online={online}
        back={props.back}
        begin={() => send({ type: "begin" })}
      >
        <BombArt />
        <div className="show-group" role="group" aria-label="Runden">
          <h2>Runden</h2>
          {roundOptions.map((rounds) => (
            <button
              key={rounds}
              className="show-chip"
              aria-pressed={game.rounds === rounds}
              disabled={!online}
              onClick={() => send({ type: "setup", rounds })}
            >
              {rounds}
            </button>
          ))}
        </div>
      </Setup>
    );
  if (phase === "finished") return <Finale {...props} />;
  return (
    <>
      <Stage game={game} clock={clock} />
      <div className="bb-top">
        <span>{game.rounds > 1 && `Runde ${game.round}/${game.rounds}`}</span>
        {game.seats.length - game.out.length > 1 && <span>Noch {game.seats.length - game.out.length} im Spiel</span>}
      </div>
      {isTight(game) && phase !== "safe" && (
        <p key={openOf(game)} className="bb-tight" role="status">
          {openOf(game) === 1 ? "Der letzte Zünder!" : "Nur noch 2 Zünder!"}
        </p>
      )}
      {phase === "roundEnd" ? <RoundEnd {...props} /> : <Now game={game} clock={clock} online={online} />}
      {game.guests > 0 && (
        <p className="bb-guests">{game.guests === 1 ? "Eine Person schaut" : game.guests + " Personen schauen"} zu</p>
      )}
      {game.paused && (
        <div className="show-lost" role="status">
          {game.paused === "players" ? "Pause – kein Handy verbunden" : "Pause"}
        </div>
      )}
    </>
  );
}

function Now({ game, clock, online }: { game: BlastView; clock: Clock; online: boolean }) {
  const left = useLeft(game, clock, online);
  const who = seatOf(game, game.turn);
  if (!who) return null;
  const { phase } = game;
  const look = lookOf(game, game.pressed);
  const opening = game.round > 1 && !game.out.length && game.plungers.every((p) => !p.used);
  const seconds = left === undefined ? undefined : Math.ceil(left / 1000);
  return (
    <div className="bb-now" style={hue(who.seat)} data-phase={phase}>
      <div role="status">
        <strong className="show-name">{who.name}</strong>
        {phase === "pick" && <span>{!who.online ? "ist getrennt …" : opening ? `beginnt Runde ${game.round}` : "wählt einen Zünder"}</span>}
        {phase === "suspense" && look && (
          <span>
            {game.auto === "away" ? "ist weg. Der Zufall drückt" : game.auto ? "Zeit um! Der Zufall drückt" : "drückt"} {look.name}
            <Mark look={game.plungers[game.pressed!].look} />
          </span>
        )}
        {phase === "safe" && <span>Pffft! Glück gehabt.</span>}
        {phase === "explode" && <span>ist raus!</span>}
      </div>
      {seconds !== undefined && (
        <span className="bb-clock" role="timer" data-low={seconds <= 3 || undefined}>
          {seconds}
        </span>
      )}
    </div>
  );
}

// Schnipsel hinter dem Endstand. Bei weniger Bewegung bleiben sie weg (CSS).
function Confetti() {
  return (
    <div className="bb-confetti" aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => (
        <span
          key={i}
          style={
            {
              ...hue(1 + (i % 8)),
              left: `${(i * 61.8) % 100}%`,
              "--late": `${-((i * 1.37) % 7)}s`,
              "--long": `${5 + ((i * 0.77) % 4)}s`,
              "--sway": `${((i * 29) % 13) - 6}vh`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function RoundEnd({ game, players }: Props) {
  const winner = game.seats.find((s) => !game.out.includes(s.seat));
  return (
    <div className="bb-card" role="status">
      {winner && (
        <div className="bb-hero" style={hue(winner.seat)}>
          <Crown />
          <Avatar id={winner.character} seat={winner.seat} />
        </div>
      )}
      <h1>
        Runde {game.round} geht an {solid(winner?.name)}!
      </h1>
      <Ranks scores={game.seats} players={players} />
    </div>
  );
}

function Finale({ game, players, online, again, lobby }: Props) {
  const heroes = champions(game.seats).map((c) => seatOf(game, c.seat)!);
  const order = [...game.seats].sort((a, b) => b.points - a.points);
  return (
    <div className="bb-final" aria-live="polite">
      <Confetti />
      <div className="bb-heroes">
        {heroes.map((h) => (
          <div key={h.seat} className="bb-hero" style={hue(h.seat)}>
            <Crown />
            <Avatar id={h.character} seat={h.seat} />
          </div>
        ))}
      </div>
      <h1>{verdict(game.seats)}</h1>
      <ol>
        {order.map((s) => (
          <li key={s.seat} className={"show-plate" + (rankOf(game, s.points) === 1 ? " first" : "")} style={hue(s.seat)}>
            <strong>{rankOf(game, s.points)}.</strong>
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
            {/* In einer einzelnen Runde sagt der Platz schon alles. */}
            {game.rounds > 1 && <small>{countPoints(s.points)}</small>}
          </li>
        ))}
      </ol>
      <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
    </div>
  );
}
