import { Avatar } from "../Character.tsx";

const ink = "#201835";

// Im Modus „1 vs. Alle“ steht der Fänger des Takts auf der Bühne. Die Platzfarbe kommt aus `--hue`.
export function Catcher({ character, seat }: { character: number; seat: number }) {
  return (
    <div className="la-catcher">
      <Avatar id={character} seat={seat} />
    </div>
  );
}

// Der Ansager: eine Eule im Glitzersakko. Das Gesicht (`face-turn`) dreht sich per CSS zur Blickrichtung.
export function Owl() {
  return (
    <svg className="la-owl" viewBox="0 0 200 210" role="img" aria-label="Der Ansager">
      <g stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        {/* Sakko mit Revers, Fliege und Pailletten */}
        <path d="M30 210Q30 138 100 138T170 210Z" fill="#d93a8c" />
        <path d="M78 141 100 190 122 141Z" fill="#fff5db" />
        <path d="M78 141 62 168 100 206 138 168 122 141 100 190Z" fill="#8d1f63" />
        <path d="M100 152 78 141V165ZM100 152 122 141V165Z" fill="#ffd23f" />
        <g fill="#ffd9ef" stroke="none">
          {[
            [48, 178],
            [56, 198],
            [152, 178],
            [144, 198],
            [44, 200],
            [156, 200],
          ].map(([cx, cy]) => (
            <circle key={cx + "-" + cy} cx={cx} cy={cy} r="3.5" />
          ))}
        </g>
        <g className="la-owl-head">
          <path d="M40 34 34 4 74 22Q100 14 126 22L166 4 160 34Q174 60 168 92 160 140 100 142 40 140 32 92 26 60 40 34Z" fill="#9a6b43" />
          <g className="face-turn">
            <path d="M100 52Q52 30 46 78 46 118 100 124 154 118 154 78 148 30 100 52Z" fill="#f6dfb8" />
            {[74, 126].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy="78" r="22" fill="#fff" />
                <g className="la-pupil">
                  <circle cx={cx} cy="78" r="12" fill={ink} stroke="none" />
                  <circle cx={cx + 4} cy="73" r="4" fill="#fff" stroke="none" />
                </g>
              </g>
            ))}
            <path d="M88 94H112L100 114Z" fill="#ffae2e" />
          </g>
        </g>
      </g>
    </svg>
  );
}
