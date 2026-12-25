// Zeiten einer Runde, die genaueste zuerst. Gleich am Fernseher und am Handy.
import { offText, timeText, type SwResult, type SwSeat } from "../../shared/stopwatch.ts";
import { BotTag } from "../BotTag.tsx";
import { hue } from "../show/parts.tsx";

export function Results({
  results,
  seats,
  settled = true,
}: {
  results: SwResult[];
  seats: SwSeat[];
  settled?: boolean; // erst mit den Punkten erscheint auch das Abzeichen
}) {
  const distance = (r: SwResult) => (r.offMs === undefined ? Infinity : Math.abs(r.offMs));
  return (
    <ol className="show-ranks sw-results" aria-label="Ergebnisse">
      {[...results]
        .sort((a, b) => (distance(a) === distance(b) ? a.seat - b.seat : distance(a) - distance(b)))
        .map((r) => (
          <li key={r.seat} className={r.winner ? "first" : ""} style={hue(r.seat)}>
            <span className="show-name">{seats.find((s) => s.seat === r.seat)?.name}</span>
            <BotTag seat={r.seat} />
            {settled && r.exact && <span className="sw-exact">Punktlandung!</span>}
            <span className="sw-time">{r.stoppedMs !== undefined && timeText(r.stoppedMs)}</span>
            <span className="sw-off">{offText(r)}</span>
            <strong>+{r.points}</strong>
          </li>
        ))}
    </ol>
  );
}
