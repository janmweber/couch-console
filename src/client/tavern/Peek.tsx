import { useEffect, useState } from "react";
import { matches, type TableRank } from "../../shared/tavern/deck.ts";
import type { Card } from "../../shared/tavern/types.ts";
import { CardBack, CardFace } from "./Cards.tsx";

// Aufgedeckt oder verdeckt: gehört ins Pad, damit die Wahl über Züge und Runden bestehen bleibt.
// Beim App-Wechsel oder Sperren des Handys werden die Karten verdeckt.
export function useOpenHand() {
  const state = useState(false);
  const [, setOpen] = state;
  useEffect(() => {
    const hide = () => {
      if (document.hidden) setOpen(false);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  return state;
}

// Handkarten mit Knopf zum Auf- und Zudecken. Antippen wählt eine Karte, auch verdeckt.
// Große Hände (echtes Deck, 7–51 Karten): Kachelraster statt Fächer, ohne Scrollen. Treffer auf den Tischwert
// bekommen beim Ansehen einen goldenen Rahmen – nur aufgedeckt, damit verdeckt nichts verraten wird.
export function Fan({
  hand,
  selected,
  toggle,
  enabled,
  table,
  hint,
  pick = "Antippen zum Wählen",
  open,
  setOpen,
}: {
  hand: Card[];
  selected: string[];
  toggle: (id: string) => void;
  enabled: boolean;
  table?: TableRank;
  hint?: string; // Text bei offenen Karten (z. B. Kombination im Kugelpoker)
  pick?: string; // Hinweis, solange eine Karte gewählt werden darf
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const compact = hand.length > 6;
  const rows = Math.ceil(hand.length / (hand.length > 35 ? 9 : hand.length > 28 ? 8 : 7));
  const cols = Math.ceil(hand.length / rows);
  const text = [
    compact && hand.length + " Karten",
    open && compact && table && "Gold = passt zum Tisch",
    open && hint,
    // Offene Karten: eine Zeile muss reichen, sonst fehlt auf niedrigen Bildschirmen der Platz.
    enabled && !(open && (compact || hint)) && pick,
  ].filter(Boolean);
  return (
    <div className={"fan" + (open ? " open" : "") + (compact ? " compact" : "")}>
      <div
        className="fan-row"
        style={compact ? ({ "--cols": cols, "--rows": rows } as React.CSSProperties) : undefined}
      >
        {hand.map((c, i) => (
          <button
            key={c.id}
            className={
              "fan-card" +
              (selected.includes(c.id) ? " chosen" : "") +
              (open && compact && table && matches(c.rank, table) ? " hit" : "")
            }
            style={{ "--i": i - (hand.length - 1) / 2 } as React.CSSProperties}
            aria-label={open ? undefined : "Karte " + (i + 1) + ", verdeckt"}
            aria-pressed={selected.includes(c.id)}
            // Nicht `disabled`: Außerhalb des eigenen Zugs sollen die Karten nicht ausgegraut sein.
            aria-disabled={!enabled}
            onClick={() => {
              if (enabled) toggle(c.id);
            }}
          >
            {open ? <CardFace rank={c.rank} suit={c.suit} /> : <CardBack />}
          </button>
        ))}
      </div>
      <p className="fan-hint">{text.join(" · ") || "\u00a0"}</p>
      <button className="fan-toggle" disabled={!hand.length} onClick={() => setOpen(!open)}>
        {open ? "Karten verdecken" : "Karten zeigen"}
      </button>
    </div>
  );
}
