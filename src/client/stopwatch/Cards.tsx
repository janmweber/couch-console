// Blinde Stoppuhr: Spielerkarten am unteren Rand. Mit den Punkten der Runde fliegt der Gewinn von den Markern hierher.
import { useLayoutEffect, useRef, useState } from "react";
import type { SwTvView } from "../../shared/stopwatch.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { hue } from "../show/parts.tsx";

const flyMs = 700;
const bookMs = 900; // dann sind auch die letzten Punkte angekommen

export function Cards({ game }: { game: SwTvView }) {
  const root = useRef<HTMLDivElement>(null);
  const { seats, results = [], phase } = game;
  const settled = phase === "reveal" && !!game.settled;
  // Wer erst nach der Buchung dazukommt, etwa nach dem Neuladen, sieht gleich den neuen Stand.
  const [booked, setBooked] = useState(settled);
  const flying = settled && !booked;
  const gain = (seat: number) => results.find((r) => r.seat === seat)?.points ?? 0;

  useLayoutEffect(() => {
    if (!settled) return setBooked(false);
    if (booked) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setBooked(true);
    const middle = (e: Element | null) => {
      const box = e?.getBoundingClientRect();
      return box?.width ? `translate(${box.x + box.width / 2}px, ${box.y + box.height / 2}px) translate(-50%, -50%)` : undefined;
    };
    const flights = [...root.current!.querySelectorAll<HTMLElement>(".sw-flight")].flatMap((e, i) => {
      const from = middle(document.querySelector(`.sw-mark[data-seat="${e.dataset.seat}"]`));
      const to = middle(root.current!.querySelector(`li[data-seat="${e.dataset.seat}"]`));
      if (!from || !to) return [];
      return e.animate(
        [
          { transform: from + " scale(1.2)", opacity: 0 },
          { transform: from + " scale(1.2)", opacity: 1, offset: 0.2 },
          { transform: to + " scale(0.8)", opacity: 1, offset: 0.92 },
          { transform: to + " scale(0.8)", opacity: 0 },
        ],
        { duration: flyMs, delay: i * 25, easing: "ease-in-out", fill: "both" },
      );
    });
    const timer = setTimeout(() => setBooked(true), bookMs);
    return () => {
      clearTimeout(timer);
      flights.forEach((f) => f.cancel());
    };
  }, [settled]);

  return (
    <div ref={root}>
      <ul className="sw-cards" aria-label="Mitspieler">
        {seats.map((s) => (
          <li key={s.seat} data-seat={s.seat} style={hue(s.seat)} data-off={!s.online || undefined}>
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <span className="sw-line">
              <strong>{s.online ? (flying ? s.points - gain(s.seat) : s.points).toLocaleString("de-DE") : "offline"}</strong>
              <BotTag seat={s.seat} />
            </span>
            {/* Der Stempel sieht für alle gleich aus und verrät weder Zeit noch Reihenfolge. */}
            {phase === "run" && s.stopped && <span className="sw-stamp">Gestoppt!</span>}
          </li>
        ))}
      </ul>
      {flying &&
        results
          .filter((r) => r.points > 0)
          .map((r) => (
            <span key={r.seat} className="sw-flight" data-seat={r.seat} aria-hidden="true">
              +{r.points}
            </span>
          ))}
    </div>
  );
}
