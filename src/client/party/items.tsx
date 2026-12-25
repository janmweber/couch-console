// Ebbe & Flut: Aussehen und Texte der Gegenstände, gleich auf Fernseher und Handy (Spec 1.8).
import type { ReactNode } from "react";
import { cursedMax, pocketMax, wishMax, type BoardId, type PartyItem, type PartySeat } from "../../shared/party.ts";

// Gezeichnet in 24 × 24
const barrel = (x: number, tone: string) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M3 5q-2 7 0 14h8q2-7 0-14z" fill={tone} stroke="#6b3f1e" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M2.2 9h9.6M2.2 15h9.6" stroke="#d8a02c" strokeWidth="1.6" />
  </g>
);
const itemLooks: Record<PartyItem, { name: string; icon: ReactNode }> = {
  double: {
    name: "Doppelfass",
    icon: (
      <>
        {barrel(-1, "#efc283")}
        {barrel(11, "#e2ae6b")}
      </>
    ),
  },
  wish: {
    name: "Wunschfass",
    icon: (
      <>
        {barrel(5, "#f7d79c")}
        <path d="M12 6.2l1.7 3.7 4 .5-3 2.7.8 4-3.5-2-3.5 2 .8-4-3-2.7 4-.5z" fill="#ffd23f" stroke="#a86a00" strokeWidth="1" strokeLinejoin="round" />
      </>
    ),
  },
  whirl: {
    name: "Strudel",
    icon: (
      <g fill="none" stroke="#ffc62e" strokeWidth="2.6" strokeLinecap="round">
        <path d="M21 9.5C20 4.5 5 3.5 3.5 9.5 2.5 15 18 16.5 17.5 11.5 17 8.5 8 8.5 8.5 11.5" />
        <path d="M6.5 18.5q5.5 3 11 0" />
      </g>
    ),
  },
  curse: {
    name: "Schnecken-Fluch",
    icon: (
      <>
        <path d="M2.5 19.5q0-3 4-3h9.5q2 0 2-3V10q0-2 1.8-2t1.7 2v5q0 4.5-5 4.5z" fill="#a7dc6a" stroke="#3f7a2a" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M19 8l-1-3M20.8 8l1.2-3" stroke="#3f7a2a" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="9.5" cy="11.5" r="6" fill="#b06bd8" stroke="#5a2a86" strokeWidth="1.3" />
        <path d="M9.5 11.5q1.5-1.5 2.5.3t-1.5 3-4-1 .5-5.3" fill="none" stroke="#5a2a86" strokeWidth="1.3" strokeLinecap="round" />
      </>
    ),
  },
  swap: {
    name: "Tausch-Handschuh",
    icon: (
      <>
        <path d="M6 21v-5l-2.5-4.5q0-2 2-1.8L8 12V4.5q0-1.5 1.3-1.5t1.3 1.5V9 3.5Q10.6 2 12 2t1.4 1.5V9 4.2q0-1.3 1.3-1.3T16 4.2V10 6.5q0-1.2 1.2-1.2t1.2 1.2V15q0 3-2 6z" fill="#fff6e2" stroke="#7a4a1c" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M8.5 14.5h6l-1.5-1.5M15.5 17.5h-6l1.5 1.5" fill="none" stroke="#e2521f" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  shield: {
    name: "Schutzschild",
    icon: (
      <>
        <path d="M12 2l8.5 3v6.5q0 7-8.5 10.5-8.5-3.5-8.5-10.5V5z" fill="#4db8e8" stroke="#125a88" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M12 5v13.5q-5.5-2.5-5.5-7V7z" fill="#bfeaff" />
      </>
    ),
  },
};

export const itemName = (item: PartyItem) => itemLooks[item].name;
export function itemHint(item: PartyItem, board: BoardId) {
  switch (item) {
    case "double":
      return "zweimal 1 bis 10";
    case "wish":
      return `genau 1 bis ${wishMax}`;
    case "whirl":
      return board === "harbor" ? "direkt vor einen Turm" : board === "volcano" ? "direkt vor den Gipfel" : "direkt vor die Perle";
    case "curse":
      return `Gegner würfelt nur 1 bis ${cursedMax}`;
    case "swap":
      return "Platz mit Gegner tauschen";
    case "shield":
      return "wehrt Klau oder Fluch ab";
  }
}

export function ItemIcon({ item }: { item: PartyItem }) {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      {itemLooks[item].icon}
    </svg>
  );
}

// Die drei Plätze einer Person, dahinter Schild und Fluch
export function Pocket({ seat: { items, shield, cursed } }: { seat: PartySeat }) {
  return (
    <span className="mp-pocket">
      {Array.from({ length: pocketMax }, (_, i) => (
        <span key={i} className="mp-slot" role="img" aria-label={items[i] ? itemName(items[i]) : "freier Platz"}>
          {items[i] && <ItemIcon item={items[i]} />}
        </span>
      ))}
      {shield && (
        <span className="mp-badge" data-kind="shield">
          <ItemIcon item="shield" /> Schild
        </span>
      )}
      {cursed && (
        <span className="mp-badge" data-kind="curse">
          <ItemIcon item="curse" /> 1–{cursedMax}
        </span>
      )}
    </span>
  );
}
