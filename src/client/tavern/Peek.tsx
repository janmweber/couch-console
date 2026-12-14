import { useEffect, useRef, useState } from "react";
import type { Card } from "../../shared/tavern/types.ts";
import { CardBack, CardFace } from "./Cards.tsx";

// Hold-to-Peek: Karten sind verdeckt, solange kein Finger auf dem Fächer liegt.
// Antippen ohne Ziehen wählt eine Karte, Streichen spickt nur. Gewählte Karten sind auch verdeckt erkennbar.
export function Fan({
  hand,
  selected,
  toggle,
  enabled,
}: {
  hand: Card[];
  selected: string[];
  toggle: (id: string) => void;
  enabled: boolean;
}) {
  const [peek, setPeek] = useState(false);
  const press = useRef<{ card?: HTMLElement; x: number; y: number; moved: boolean }>(undefined);
  useEffect(() => {
    const hide = () => setPeek(false);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = undefined;
    setPeek(false);
    if (!p || p.moved || !p.card || !enabled) return;
    // Nur wählen, wenn der Finger noch auf derselben Karte liegt.
    const r = p.card.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
      toggle(p.card.dataset.card!);
  };
  return (
    <div
      className={"fan" + (peek ? " open" : "")}
      onPointerDown={(e) => {
        const card = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
        press.current = { card: card ?? undefined, x: e.clientX, y: e.clientY, moved: false };
        setPeek(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) p.moved = true;
      }}
      onPointerUp={up}
      onPointerCancel={() => {
        press.current = undefined;
        setPeek(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="fan-row">
      {hand.map((c, i) => (
        <button
          key={c.id}
          data-card={c.id}
          className={"fan-card" + (selected.includes(c.id) ? " chosen" : "")}
          style={{ "--i": i - (hand.length - 1) / 2 } as React.CSSProperties}
          aria-pressed={selected.includes(c.id)}
          // Nicht `disabled`: Spicken soll auch außerhalb des eigenen Zugs gehen.
          aria-disabled={!enabled}
          // Tastatur: Enter/Leertaste wählen (Zeigereingaben laufen über den Fächer).
          onClick={(e) => {
            if (e.detail === 0 && enabled) toggle(c.id);
          }}
        >
          {peek ? <CardFace rank={c.rank} /> : <CardBack />}
        </button>
      ))}
      </div>
      <p className="fan-hint" aria-hidden="true">
        {peek ? "Loslassen verdeckt die Karten" : "Daumen auflegen zum Ansehen · antippen zum Wählen"}
      </p>
    </div>
  );
}
