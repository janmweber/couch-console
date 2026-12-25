// Ebbe & Flut: Farben, Zeichen und Texte, gleich auf Fernseher und Handy.
import type { CSSProperties } from "react";
import type { FieldKind, PartyView } from "../../shared/party.ts";
import { colors } from "../duel/Booths.tsx";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatStyle = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: PartyView, seat?: number) => game.seats.find((s) => s.seat === seat);

// Jeder Feldtyp hat Farbe und Zeichen. Pfade liegen in einem Quadrat von 100 × 100, gezeichnet als Linie.
export const fieldLooks: Record<FieldKind, { color: string; text?: string; path?: string }> = {
  blue: { color: "#2a78dc", path: "M18 44q16-18 32 0t32 0M18 64q16-18 32 0t32 0" },
  red: { color: "#e2463f", path: "M32 62a18 14 0 0 0 36 0a18 14 0 0 0-36 0M34 52L22 40m0 0q-6-14 8-16m36 28 12-12m0 0q6-14-8-16M36 74l-8 8m36-8 8 8" },
  event: { color: "#2a9d57", text: "?" },
  shop: { color: "#f5901c", path: "M26 42h48l-5 38H31zM38 42q0-20 12-20t12 20" },
  steal: { color: "#7646c4", text: "K" },
  versus: { color: "#cf3f8c", text: "VS" },
  bank: { color: "#ecb524", path: "M50 78L20 46q2-22 30-24 28 2 30 24zM50 78V24M50 78L34 27M50 78l16-51" },
};

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export const coinText = (n: number) => n + (n === 1 ? " Münze" : " Münzen");
export const pearlText = (n: number) => n + (n === 1 ? " Perle" : " Perlen");
export const tideName = { ebb: "Ebbe", flood: "Flut" } as const;

// Was gerade passiert, in einer Zeile.
export function headline(game: PartyView): string {
  const { phase, effect, roll, asking } = game;
  const name = seatOf(game, game.active)?.name;
  switch (phase) {
    case "round":
      return game.round === game.rounds ? "Letzte Runde!" : "Runde " + game.round;
    case "turn":
      return name + " ist dran!";
    case "roll":
      return name + " stößt das Fass an …";
    case "move":
      return effect?.kind === "toll" ? `${name} zahlt ${coinText(effect.amount)} Zoll` : `${name} läuft ${roll} Felder`;
    case "ask":
      return asking === "pearl" ? name + " steht vor der Leuchtperle" : name + " wählt den Weg";
    case "pearl":
      return name + " hat eine Leuchtperle!";
    case "field":
      if (effect?.kind !== "coins") return name + " ist angekommen";
      return `${name} ${effect.amount < 0 ? "verliert" : "bekommt"} ${coinText(Math.abs(effect.amount))}`;
    case "tide": {
      if (effect?.kind !== "tide" || !effect.washed.length)
        return game.tide === "ebb" ? "Ebbe! Die Sandbank ist frei" : "Die Flut kommt! Die Sandbank ist weg";
      const names = effect.washed.map((w) => seatOf(game, w.seat)!.name);
      return `Flut! ${listed.format(names)} ${names.length > 1 ? "werden" : "wird"} an Land gespült`;
    }
    default:
      return "";
  }
}

export function Coin() {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#ffd23f" stroke="#a86a00" strokeWidth="2" />
      <path d="M6 10q3-3.4 6 0t6 0M6 15q3-3.4 6 0t6 0" fill="none" stroke="#a86a00" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function Pearl() {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 22L2 12Q2 3 12 2q10 1 10 10z" fill="#ff9fb8" stroke="#b34468" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="5.6" fill="#f2fffd" stroke="#4fbfb8" strokeWidth="1.6" />
      <circle cx="10.4" cy="11.4" r="1.5" fill="#fff" />
    </svg>
  );
}
