import type { CSSProperties } from "react";
import type { ScaleAward, ScaleView } from "../../shared/scale.ts";
import { objectOf } from "../../shared/scaleCatalog.ts";
import { Portrait } from "./Stage.tsx";
import { awardTitle, deviationText, nameOf, seatColor } from "./util.ts";

// Auszeichnung als Museumsschild, am Fernseher und am Handy. Im Solo heißt das Laser-Auge schlicht „Bester Tipp“.
export function Plaque({ game, award, named }: { game: ScaleView; award: ScaleAward; named?: boolean }) {
  const solo = game.seats.length === 1;
  return (
    <li className="sg-plaque" style={{ "--hue": seatColor(award.seat) } as CSSProperties}>
      <Portrait id={award.target} />
      <div>
        <strong>{solo && award.kind === "laser" ? "Bester Tipp" : awardTitle[award.kind]}</strong>
        {named && !solo && <span className="sg-plaque-name">{nameOf(game, award.seat)}</span>}
        <span>
          {game.rounds > 1 && `Runde ${award.round} · `}
          {objectOf(award.target).name} · {deviationText(award.factor, award.ratio)}
        </span>
      </div>
    </li>
  );
}
