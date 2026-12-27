// Punktlandung: Treppchen für die ersten drei Ränge, darunter alle Übrigen. Bei Gleichstand teilt man sich eine Stufe.
import type { PinSeat } from "../../shared/pinpoint.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { hue } from "../show/parts.tsx";

export function Podium({ seats }: { seats: PinSeat[] }) {
  const place = (s: PinSeat) => 1 + seats.filter((o) => o.points > s.points).length;
  // Ohne einen einzigen Punkt steht niemand oben.
  const honoured = (s: PinSeat) => s.points > 0 && place(s) <= 3;
  const rest = seats.filter((s) => !honoured(s)).sort((a, b) => b.points - a.points || a.seat - b.seat);
  return (
    <>
      <div className="pp-podium">
        {[2, 1, 3].map((n) => {
          const on = seats.filter((s) => honoured(s) && place(s) === n);
          if (!on.length) return null;
          return (
            <div key={n} className="pp-step" data-place={n}>
              <ul>
                {on.map((s) => (
                  <li key={s.seat} style={hue(s.seat)}>
                    <span className="pp-hero">
                      <Avatar id={s.character} seat={s.seat} />
                    </span>
                    <span className="pp-who">
                      <span className="show-name">{s.name}</span>
                      <BotTag seat={s.seat} />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="pp-block">
                <span>{n}.</span>
                <strong>{on[0].points.toLocaleString("de-DE")}</strong>
              </div>
            </div>
          );
        })}
      </div>
      {rest.length > 0 && (
        <ol className="show-ranks pp-rest" aria-label="Weitere Plätze">
          {rest.map((s) => (
            <li key={s.seat} style={hue(s.seat)}>
              <span className="show-place">{place(s)}.</span>
              <Avatar id={s.character} seat={s.seat} />
              <span className="show-name">{s.name}</span>
              <BotTag seat={s.seat} />
              <strong>{s.points.toLocaleString("de-DE")}</strong>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
