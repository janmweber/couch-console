import { useState, type CSSProperties } from "react";
import type { TavernView } from "../../shared/tavern/types.ts";
import { Avatar } from "../Character.tsx";
import { odds } from "./Drum.tsx";
import { TriggerPad } from "./TriggerPad.tsx";
import { seatColor } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

// Chaos: Ziel antippen, dann gedrückt halten. Das Ziel bleibt bis zur Auflösung geheim.
export function AimPad({
  game,
  targets,
  pulls,
  enabled,
  fire,
}: {
  game: TavernView;
  targets: number[];
  pulls: number;
  enabled: boolean;
  fire: (target: number) => void;
}) {
  const [target, setTarget] = useState<number>();
  const chosen = target !== undefined && targets.includes(target) ? target : undefined;
  return (
    <div className="aim-pad">
      <p className="aim-hint">Auf wen zielst du? Niemand sieht deine Wahl vor dem Schuss.</p>
      <div className="aim-targets" role="radiogroup" aria-label="Ziel wählen">
        {targets.map((seat) => {
          const s = game.seats.find((x) => x.seat === seat)!;
          return (
            <button
              key={seat}
              role="radio"
              aria-checked={chosen === seat}
              className="aim-target"
              disabled={!enabled}
              style={{ "--hue": seatColor(game, seat) } as CSSProperties}
              onClick={() => setTarget(seat)}
            >
              <Avatar id={s.character} seat={s.seat} />
              <span>
                {s.name}
                <BotTag seat={seat} />
              </span>
            </button>
          );
        })}
      </div>
      <TriggerPad
        pulls={pulls}
        enabled={enabled && chosen !== undefined}
        caption={"Dein Revolver: Kammer " + Math.min(6, pulls + 1) + " von 6 · Trefferchance " + odds(pulls)}
        label={chosen === undefined ? "Erst ein Ziel wählen" : "Gedrückt halten zum Schießen"}
        fire={() => chosen !== undefined && fire(chosen)}
      />
    </div>
  );
}
