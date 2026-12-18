import { useEffect, useRef, useState } from "react";
import { matches, type TableRank } from "../../shared/tavern/deck.ts";
import type { Card } from "../../shared/tavern/types.ts";
import { CardBack, CardFace } from "./Cards.tsx";

// Hold-to-Peek: Karten sind verdeckt, solange kein Finger auf dem Fächer liegt.
// Antippen ohne Ziehen wählt eine Karte, Streichen spickt nur. Gewählte Karten sind auch verdeckt erkennbar.
// Große Hände (echtes Deck, 7–27 Karten): Kachelraster statt Fächer, ohne Scrollen. Treffer auf den Tischwert
// bekommen beim Ansehen einen goldenen Rahmen – nur aufgedeckt, damit verdeckt nichts verraten wird.
export function Fan({
  hand,
  selected,
  toggle,
  enabled,
  table,
  hint,
  idle,
}: {
  hand: Card[];
  selected: string[];
  toggle: (id: string) => void;
  enabled: boolean;
  table?: TableRank;
  hint?: string; // Text beim Ansehen (z. B. Kombination im Kugelpoker) – nur sichtbar, solange der Finger aufliegt
  idle?: string; // Text im verdeckten Zustand
}) {
  const compact = hand.length > 6;
  const rows = Math.ceil(hand.length / 7);
  const cols = Math.ceil(hand.length / rows);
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
      className={"fan" + (peek ? " open" : "") + (compact ? " compact" : "")}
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
      <div
        className="fan-row"
        style={compact ? ({ "--cols": cols, "--rows": rows } as React.CSSProperties) : undefined}
      >
      {hand.map((c, i) => (
        <button
          key={c.id}
          data-card={c.id}
          className={
            "fan-card" +
            (selected.includes(c.id) ? " chosen" : "") +
            (peek && compact && table && matches(c.rank, table) ? " hit" : "")
          }
          style={{ "--i": i - (hand.length - 1) / 2 } as React.CSSProperties}
          aria-pressed={selected.includes(c.id)}
          // Nicht `disabled`: Spicken soll auch außerhalb des eigenen Zugs gehen.
          aria-disabled={!enabled}
          // Tastatur: Enter/Leertaste wählen (Zeigereingaben laufen über den Fächer).
          onClick={(e) => {
            if (e.detail === 0 && enabled) toggle(c.id);
          }}
        >
          {peek ? <CardFace rank={c.rank} suit={c.suit} /> : <CardBack />}
        </button>
      ))}
      </div>
      <p className="fan-hint" aria-hidden="true">
        {peek && hint
          ? hint
          : !peek && idle
            ? idle
            : peek
          ? compact
            ? "Gold = passt zum Tisch · loslassen verdeckt"
            : "Loslassen verdeckt die Karten"
          : compact
            ? hand.length + " Karten · halten = ansehen · tippen = wählen"
            : "Daumen auflegen zum Ansehen · antippen zum Wählen"}
      </p>
    </div>
  );
}
