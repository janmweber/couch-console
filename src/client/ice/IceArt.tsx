// Eisschollen-Arena: Zeichnungen als SVG für Vorbereitung, Endstand und Handy.
import type { ReactNode } from "react";

const ink = "#0d2740";

// Pinguin im Schwimmreifen auf seiner Scholle
export function PenguinArt() {
  return (
    <svg className="ic-art" viewBox="0 0 220 210" aria-hidden="true" stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <path d="M12 172L44 150H178L208 170L192 192L150 204H62L24 194Z" fill="#8fd6ee" />
      <path d="M12 172L44 150H178L208 170L186 180L142 186H70L30 182Z" fill="#fff" />
      <g className="ic-art-body">
        <path d="M66 96C40 92 30 72 26 54C42 58 62 66 74 78Z" fill="#33437a" />
        <path d="M154 96C180 92 190 72 194 54C178 58 158 66 146 78Z" fill="#33437a" />
        <ellipse cx="88" cy="166" rx="20" ry="9" fill="#ff9a2e" />
        <ellipse cx="132" cy="166" rx="20" ry="9" fill="#ff9a2e" />
        <path d="M110 12C76 12 64 38 64 66C52 88 52 162 110 162C168 162 168 88 156 66C156 38 144 12 110 12Z" fill="#33437a" />
        <path d="M110 46C100 30 76 38 78 62C80 76 86 82 82 96C72 128 84 154 110 154C136 154 148 128 138 96C134 82 140 76 142 62C144 38 120 30 110 46Z" fill="#fffaf0" stroke="none" />
        <g stroke="none" fill={ink}>
          <ellipse cx="94" cy="58" rx="6.5" ry="8.5" />
          <ellipse cx="126" cy="58" rx="6.5" ry="8.5" />
        </g>
        <g stroke="none">
          <circle cx="96" cy="54.5" r="2.6" fill="#fff" />
          <circle cx="128" cy="54.5" r="2.6" fill="#fff" />
          <ellipse cx="82" cy="72" rx="7" ry="4.5" fill="#ff9fb0" />
          <ellipse cx="138" cy="72" rx="7" ry="4.5" fill="#ff9fb0" />
        </g>
        <path d="M98 70Q110 62 122 70Q110 86 98 70Z" fill="#ff9a2e" strokeWidth="4" />
        <path d="M48 116C48 98 78 92 110 92C142 92 172 98 172 116C172 136 142 144 110 144C78 144 48 136 48 116ZM78 110C84 118 136 118 142 110C136 105 84 105 78 110Z" fill="#ff5d4a" fillRule="evenodd" />
        <g fill="#fffaf0" strokeWidth="4">
          <path d="M58 100L82 110L76 118L50 124Q46 108 58 100Z" />
          <path d="M162 100L138 110L144 118L170 124Q174 108 162 100Z" />
          <path d="M96 117H124L128 143Q110 146 92 143Z" />
        </g>
      </g>
    </svg>
  );
}

// Porträt im gestreiften Schwimmreifen, Farbe aus --seat
export function Ringed({ children }: { children: ReactNode }) {
  return (
    <div className="ic-ringed">
      <svg viewBox="0 0 100 100" aria-hidden="true" fill="none">
        <circle cx="50" cy="50" r="42" stroke={ink} strokeWidth="16" />
        <circle cx="50" cy="50" r="42" stroke="var(--seat)" strokeWidth="11" />
        <circle cx="50" cy="50" r="42" stroke="#fffaf0" strokeWidth="11" strokeDasharray="22 43.97" />
      </svg>
      {children}
    </div>
  );
}
