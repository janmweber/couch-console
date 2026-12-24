// Heiße Kartoffel: Handy (Spec 4.6). Reines 2D, zeigt nur, was der Server meldet.
import { useEffect, useRef } from "react";
import type { PotatoAction, PotatoView } from "../../shared/potato.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { PadHead, Wait } from "../show/parts.tsx";
import { HeatMeter, placeOf, seatOf, seatStyle, verdict, winnerOf } from "./parts.tsx";
import { Task, useGuard } from "./Tasks.tsx";

type Props = { game: PotatoView; player: Player; online: boolean; send: (action: PotatoAction) => void };

export function PotatoPad(props: Props) {
  const { game, player, online } = props;
  const { phase, me } = game;
  const coming = !!me && game.flight?.to === player.seat;
  const caught = !!me && (phase === "finished" || phase === "boom") && game.holder === player.seat;
  useBuzz(game, online, coming, caught);
  const usable = online && !game.paused;
  const mine = me?.task || me?.targets;
  const live = phase !== "setup" && phase !== "boom" && phase !== "finished";
  return (
    <>
      {/* Mit Kartoffel zählt jede Sekunde und jeder Zentimeter, dann bleibt nur die Hitze oben stehen. */}
      {!mine && !coming && <PadHead player={player} />}
      {live && <HeatMeter game={game} />}
      {coming ? (
        <div className="pt-catch" role="status">
          FANG!
        </div>
      ) : me?.task ? (
        <Task key={game.step} game={game} usable={usable} send={props.send} />
      ) : me?.targets ? (
        <Aim key={game.step} targets={me.targets} {...props} usable={usable} />
      ) : (
        <Idle {...props} />
      )}
      {game.paused && online && (
        <div className="show-lost" role="status">
          {game.paused === "tv" ? "Pause – der Fernseher ist getrennt" : "Pause – kein Mitspieler verbunden"}
        </div>
      )}
    </>
  );
}

// Vibriert nur bei Übergängen, die dieses Handy miterlebt hat.
function useBuzz(game: PotatoView, online: boolean, coming: boolean, caught: boolean) {
  const last = useRef<number>(undefined);
  useEffect(() => {
    const before = last.current;
    last.current = online ? game.step : undefined;
    if (before === undefined || before === game.step) return;
    if (coming) navigator.vibrate?.(60);
    else if (caught) navigator.vibrate?.([80, 60, 200]);
  }, [game.step, online]);
}

function Aim({ game, targets, usable, send }: Props & { targets: number[]; usable: boolean }) {
  const until = useGuard();
  const toss = (to: number) => {
    if (usable && performance.now() >= until.current) send({ type: "throw", to });
  };
  return (
    <div className="pt-task">
      <div className="pt-ask">
        <h1 role="status">Wohin damit?</h1>
      </div>
      <div className="pt-tiles pt-targets" data-size={targets.length}>
        {targets.map((seat) => {
          const target = seatOf(game, seat)!;
          return (
            <button
              key={seat}
              type="button"
              style={seatStyle(seat)}
              disabled={!usable}
              onPointerDown={(e) => e.button === 0 && toss(seat)}
              onClick={(e) => e.detail === 0 && toss(seat)}
            >
              <Avatar id={target.character} />
              <span className="show-name">{target.name}</span>
              <BotTag seat={seat} />
              {!target.online && <small>getrennt</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Idle({ game, player }: Props) {
  const { phase, me } = game;
  const next = "Du bist bei der nächsten Partie dabei.";
  if (phase === "setup")
    return <Wait title="Heiße Kartoffel" text="Löse deine Aufgabe und wirf die Kartoffel weiter, bevor sie explodiert." />;
  const gone = !!me && game.out.includes(player.seat);
  const place = `Platz ${placeOf(game, player.seat)} von ${game.seats.length}`;
  if (phase === "boom" || phase === "finished") {
    const hit = seatOf(game, game.holder)?.name;
    const over = phase === "finished";
    if (!me) return <Wait title={over ? verdict(game) : hit + " ist raus!"} text={next} />;
    if (game.holder === player.seat)
      return <Wait title="BUMM!" text={"Dich hat es erwischt." + (game.mode === "ko" ? " " + place + "." : "")} />;
    if (gone) return <Wait title={over ? verdict(game) : hit + " ist raus!"} text={"Du bist raus · " + place} />;
    if (over) return <Wait title={winnerOf(game) ? "Gewonnen!" : "Gerettet!"} text={"Erwischt hat es " + hit + "."} />;
    return <Wait title={hit + " ist raus!"} text="Gleich kommt die nächste Kartoffel." />;
  }
  const own = !!me && game.holder === player.seat;
  // Im Flug zu jemand anderem zählt schon, wer fängt.
  const holder = seatOf(game, game.holder ?? game.flight?.to);
  const title = own
    ? "Du fängst an!"
    : phase === "countdown"
      ? holder?.name + " fängt an"
      : game.flight
        ? "Unterwegs zu " + holder?.name
        : holder?.name + " hat die Kartoffel";
  return (
    <Wait title={title} text={!me ? next : gone ? "Du bist raus · " + place : own ? "Gleich kommt deine Aufgabe." : "Halt dich bereit!"}>
      {holder && (
        <div className="pt-holder" style={seatStyle(holder.seat)}>
          <Avatar id={holder.character} />
        </div>
      )}
    </Wait>
  );
}
