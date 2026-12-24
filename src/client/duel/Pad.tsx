import { duelRounds, type DuelState, type Player } from "../../shared/protocol.ts";
import { PadHead, Wait } from "../show/parts.tsx";
import { headline, seconds } from "./util.ts";

export function DuelPad({
  game,
  player,
  online,
  press,
}: {
  game: DuelState;
  player: Player;
  online: boolean;
  press: () => void;
}) {
  const { phase, winner, elapsedMs } = game;
  const me = game.scores.find((s) => s.seat === player.seat);
  const live = phase === "waiting" || phase === "go";
  const time = elapsedMs === undefined ? undefined : seconds(elapsedMs);
  const face = () => {
    if (phase === "setup")
      return <Wait title="Reaktionsduell" text="Sobald der Fernseher „JETZT“ zeigt, drückst du als Erstes." />;
    if (!me) return <Wait title="Du schaust zu" text="Du bist bei der nächsten Partie dabei." />;
    if (!live)
      return winner === player.seat ? (
        <Wait title={phase === "finished" ? "Du hast gewonnen!" : "Du warst am schnellsten!"} text="Deine Zeit">
          <div className="duel-time">{time}</div>
        </Wait>
      ) : (
        <Wait
          title={headline(game)}
          text={me.early ? "Du hast zu früh gedrückt." : time ? "Siegerzeit " + time : "Niemand hat rechtzeitig gedrückt."}
        />
      );
    return (
      <div className="duel-hand">
        <button
          className="duel-buzzer"
          disabled={!online || me.early}
          onPointerDown={(e) => {
            if (e.button === 0) press();
          }}
          onClick={(e) => {
            if (e.detail === 0) press();
          }}
        >
          <span>{me.early ? "Zu früh!" : phase === "go" ? "JETZT!" : "Bereit?"}</span>
        </button>
        <p className="show-status" role="status">
          {me.early ? "Diese Runde setzt du aus." : "Drück erst, wenn der Fernseher „JETZT“ zeigt."}
        </p>
      </div>
    );
  };
  return (
    <>
      <PadHead player={player} points={duelRounds > 1 && phase !== "setup" ? me?.points : undefined} />
      {face()}
    </>
  );
}
