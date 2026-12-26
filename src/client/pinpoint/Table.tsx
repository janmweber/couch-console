// Punktlandung: Gesamtstand in der Kopfleiste. Nach dem Foto-Finish fliegen die Punkte von den Namensschildern hinein,
// danach sortiert er sich um (Spec 5.3).
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { PinTvView } from "../../shared/pinpoint.ts";
import { Avatar } from "../Character.tsx";
import { hue } from "../show/parts.tsx";

const flyMs = 700;
const bookMs = 1_100; // wenn auch die letzten Punkte angekommen sind

export function Table({ game }: { game: PinTvView }) {
  const root = useRef<HTMLDivElement>(null);
  const [booked, setBooked] = useState(false);
  const { seats, results = [] } = game;
  const gain = (seat: number) => results.find((r) => r.seat === seat)?.points ?? 0;
  const shown = seats.map((s) => ({ ...s, points: booked ? s.points : s.points - gain(s.seat) }));
  const order = [...shown].sort((a, b) => b.points - a.points || a.seat - b.seat).map((s) => s.seat);

  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setBooked(true);
    const middle = (e: Element | null | undefined) => {
      const box = e?.getBoundingClientRect();
      return box?.width ? `translate(${box.x + box.width / 2}px, ${box.y + box.height / 2}px) translate(-50%, -50%)` : undefined;
    };
    const flights = [...root.current!.querySelectorAll<HTMLElement>(".pp-flight")].flatMap((e, i) => {
      const { seat } = e.dataset;
      const from = middle(document.querySelector(`.pp-plate[data-seat="${seat}"]`));
      const to = middle(root.current!.querySelector(`li[data-seat="${seat}"]`));
      if (!from || !to) return [];
      return e.animate(
        [
          { transform: from + " scale(1.3)", opacity: 0 },
          { transform: from + " scale(1.3)", opacity: 1, offset: 0.2 },
          { transform: to + " scale(0.8)", opacity: 1, offset: 0.92 },
          { transform: to + " scale(0.8)", opacity: 0 },
        ],
        { duration: flyMs, delay: 150 + i * 30, easing: "ease-in-out", fill: "both" },
      );
    });
    const timer = setTimeout(() => setBooked(true), bookMs);
    return () => {
      clearTimeout(timer);
      flights.forEach((f) => f.cancel());
    };
  }, []);

  return (
    <div ref={root} className="pp-table" style={{ "--n": seats.length } as CSSProperties}>
      <ol aria-label="Gesamtstand">
        {shown.map((s) => (
          <li
            key={s.seat}
            data-seat={s.seat}
            data-first={(booked && s.points > 0 && s.points === Math.max(...shown.map((o) => o.points))) || undefined}
            aria-label={`${s.name}: ${s.points}`}
            style={{ ...hue(s.seat), "--at": order.indexOf(s.seat) } as CSSProperties}
          >
            <span>{1 + shown.filter((o) => o.points > s.points).length}.</span>
            <Avatar id={s.character} seat={s.seat} />
            <strong>{s.points.toLocaleString("de-DE")}</strong>
          </li>
        ))}
      </ol>
      {!booked &&
        seats
          .filter((s) => gain(s.seat) > 0)
          .map((s) => (
            <span key={s.seat} className="pp-flight" data-seat={s.seat} aria-hidden="true">
              +{gain(s.seat)}
            </span>
          ))}
    </div>
  );
}
