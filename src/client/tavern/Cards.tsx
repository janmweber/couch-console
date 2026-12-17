import type { DeckRank, Suit } from "../../shared/tavern/deck.ts";
import { rankLetters, rankNames, redSuit, suitNames, suitSymbols } from "../../shared/tavern/text.ts";

// Eigene Kartengestaltung (Handy und HUD). Die 3D-Texturen folgen demselben Entwurf.
// Echtes Deck: Farbe kommt von der Kartenfarbe (rot/schwarz), siehe `suitColor`.
const plain = "#1d1a17";
export const cardColors: Record<DeckRank, string> = {
  "2": plain,
  "3": plain,
  "4": plain,
  "5": plain,
  "6": plain,
  "7": plain,
  "8": plain,
  "9": plain,
  "10": plain,
  jack: plain,
  ace: "#a3262f",
  king: "#27406f",
  queen: "#6a2a73",
  joker: "#1f6b4f",
  devil: "#8c1010",
  master: "#8a6414",
  chaos: "#3a3a3a",
};

export function CardBack() {
  return (
    <svg className="card-svg" viewBox="0 0 60 84" aria-hidden="true">
      <defs>
        <pattern id="lattice" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="#5b1518" />
          <path d="M0 0h8M0 0v8" stroke="#c8963f" strokeWidth="0.8" opacity=".55" />
        </pattern>
      </defs>
      <rect x="1" y="1" width="58" height="82" rx="6" fill="#2a0c0e" stroke="#c8963f" strokeWidth="1.5" />
      <rect x="5" y="5" width="50" height="74" rx="3" fill="url(#lattice)" />
      <circle cx="30" cy="42" r="9" fill="#2a0c0e" stroke="#c8963f" strokeWidth="1.2" />
      <path d="M30 36l2 4.5 4.8.4-3.7 3.1 1.2 4.7L30 46.1l-4.3 2.6 1.2-4.7-3.7-3.1 4.8-.4Z" fill="#c8963f" />
    </svg>
  );
}

function Mark({ rank }: { rank: DeckRank }) {
  const c = cardColors[rank];
  if (rank === "joker")
    return (
      <g fill={c}>
        <path d="M17 50 Q20 30 30 28 Q40 30 43 50Z" />
        <path d="M17 50 Q10 36 14 30 Q20 36 22 44Z M43 50 Q50 36 46 30 Q40 36 38 44Z" />
        <circle cx="14" cy="29" r="2.6" fill="#d9a441" />
        <circle cx="46" cy="29" r="2.6" fill="#d9a441" />
        <circle cx="30" cy="26" r="2.6" fill="#d9a441" />
        <rect x="16" y="49" width="28" height="4" rx="2" />
      </g>
    );
  // Teufel: Hörnerkopf mit Dreizackschwanz – eigener Entwurf.
  if (rank === "devil")
    return (
      <g fill={c}>
        <path d="M19 30 Q16 20 21 16 Q22 24 26 27Z M41 30 Q44 20 39 16 Q38 24 34 27Z" />
        <ellipse cx="30" cy="38" rx="11" ry="12" />
        <path d="M24 35 l4 2 M36 35 l-4 2" stroke="#f4ead2" strokeWidth="2" strokeLinecap="round" />
        <path d="M25 43 Q30 47 35 43" stroke="#f4ead2" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M30 50 Q30 56 37 57" stroke={c} strokeWidth="1.6" fill="none" />
        <path d="M36 54 l3 3 -4 1Z" />
      </g>
    );
  // Meister: Stern über einem Siegelring.
  if (rank === "master")
    return (
      <g fill={c}>
        <path d="M30 18l3.2 7.3 7.9.7-6 5.2 1.8 7.8L30 34.9l-6.9 4.1 1.8-7.8-6-5.2 7.9-.7Z" />
        <circle cx="30" cy="48" r="8" fill="none" stroke={c} strokeWidth="3" />
        <circle cx="30" cy="48" r="2.5" />
      </g>
    );
  // Chaos: Spirale aus gegenläufigen Bögen.
  if (rank === "chaos")
    return (
      <g fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round">
        <path d="M30 40 a3 3 0 1 1 3 3 a6 6 0 1 1 -6 -6 a9 9 0 1 1 9 9 a12 12 0 1 1 -12 -12" />
        <path d="M15 22 l5 3 M45 22 l-5 3 M15 56 l5 -3 M45 56 l-5 -3" strokeWidth="2" />
      </g>
    );
  return (
    <text x="30" y="52" textAnchor="middle" fontSize="30" fontWeight="900" fill={c} fontFamily="Georgia, serif">
      {rankLetters[rank]}
    </text>
  );
}

export const suitColor = (suit: Suit) => (redSuit(suit) ? "#a3262f" : plain);

// Karte des echten Decks: Wert und Farbsymbol in den Ecken, großes Symbol in der Mitte.
function SuitFace({ rank, suit }: { rank: DeckRank; suit: Suit }) {
  const c = suitColor(suit);
  const letter = rankLetters[rank];
  const sym = suitSymbols[suit];
  const wide = letter.length > 1;
  return (
    <svg className="card-svg" viewBox="0 0 60 84" role="img" aria-label={suitNames[suit] + " " + rankNames[rank]}>
      <rect x="1" y="1" width="58" height="82" rx="6" fill="#f4ead2" stroke="#3b2a1a" strokeWidth="1.5" />
      <rect x="4.5" y="4.5" width="51" height="75" rx="3.5" fill="none" stroke={c} strokeWidth="0.8" opacity=".5" />
      <g fill={c} fontFamily="Georgia, serif" fontWeight="900">
        <text x="8.5" y="15" fontSize={wide ? 9.5 : 11} textAnchor="middle">{letter}</text>
        <text x="8.5" y="24" fontSize="9" textAnchor="middle">{sym}</text>
        <g transform="rotate(180 30 42)">
          <text x="8.5" y="15" fontSize={wide ? 9.5 : 11} textAnchor="middle">{letter}</text>
          <text x="8.5" y="24" fontSize="9" textAnchor="middle">{sym}</text>
        </g>
        <text x="31" y="44" fontSize={wide ? 22 : 26} textAnchor="middle">{letter}</text>
        <text x="31" y="66" fontSize="20" textAnchor="middle">{sym}</text>
      </g>
    </svg>
  );
}

export function CardFace({ rank, suit }: { rank: DeckRank; suit?: Suit | null }) {
  if (suit) return <SuitFace rank={rank} suit={suit} />;
  const c = cardColors[rank];
  return (
    <svg className="card-svg" viewBox="0 0 60 84" role="img" aria-label={rankNames[rank]}>
      <rect x="1" y="1" width="58" height="82" rx="6" fill="#f4ead2" stroke="#3b2a1a" strokeWidth="1.5" />
      <rect x="4.5" y="4.5" width="51" height="75" rx="3.5" fill="none" stroke={c} strokeWidth="0.8" opacity=".6" />
      <text x="8" y="16" fontSize="11" fontWeight="900" fill={c} fontFamily="Georgia, serif">
        {rankLetters[rank]}
      </text>
      <text x="52" y="76" fontSize="11" fontWeight="900" fill={c} fontFamily="Georgia, serif" textAnchor="end">
        {rankLetters[rank]}
      </text>
      <Mark rank={rank} />
      <text x="30" y="68" textAnchor="middle" fontSize="7" fontWeight="700" fill="#3b2a1a" letterSpacing=".5">
        {rankNames[rank].toUpperCase()}
      </text>
    </svg>
  );
}
