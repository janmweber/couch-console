// HTML-Overlay über dem Ring: Lebens- und Ausdauerbalken, Runde und Uhr.
import type { CSSProperties } from "react";
import type { BoxingView, FighterView } from "../../shared/boxing.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";

export function color(f: FighterView) {
  return f.seat < 0 ? "#d9dce6" : colors[(f.seat - 1) % colors.length];
}

export function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export function FighterBar({ f, side }: { f: FighterView; side: "left" | "right" }) {
  const hp = Math.max(0, Math.min(100, f.hp));
  const tone = hp > 50 ? "#3bd67d" : hp > 25 ? "#ffcd3c" : "#ff4b5c";
  return (
    <div
      className={"box-fighter " + side + (f.tired ? " tired" : "")}
      style={{ "--hue": color(f) } as CSSProperties}
    >
      <Avatar id={f.character} />
      <div className="box-bars">
        <strong>
          {f.name}
          {!f.online && <span className="box-off"> · offline</span>}
        </strong>
        <div
          className="box-hp"
          role="meter"
          aria-label={"Leben " + f.name}
          aria-valuenow={hp}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span className="trail" style={{ width: hp + "%" }} />
          <span className="fill" style={{ width: hp + "%", background: tone }} />
        </div>
        <div className="box-stamina" aria-label={"Ausdauer " + f.stamina}>
          <span style={{ width: Math.max(0, Math.min(100, f.stamina)) + "%" }} />
        </div>
        {f.rounds > 0 && (
          <small className="box-rounds" aria-label={f.rounds + " Runden gewonnen"}>
            {"Runden " + "●".repeat(f.rounds)}
          </small>
        )}
      </div>
    </div>
  );
}

export function RoundClock({ game }: { game: BoxingView }) {
  const left = game.endsAt !== undefined ? game.endsAt - game.now : game.options.seconds * 1000;
  return (
    <div className="box-clock">
      <small>
        Runde {game.round}/{game.options.rounds}
      </small>
      <strong className={game.phase === "fight" && left <= 10000 ? "urgent" : ""}>
        {clock(left)}
      </strong>
    </div>
  );
}
