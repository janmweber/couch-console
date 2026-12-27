import { createContext, useContext } from "react";
import type { MiiConfig } from "../shared/mii.ts";
import { characters, isCharacter } from "../shared/protocol.ts";
import { seated } from "./mii/appearance.ts";
import { MiiDrawing } from "./mii/svgParts.tsx";

export const AvatarLooks = createContext<Partial<Record<number, MiiConfig>>>({});
const ink = "#201835";
const cream = "#fff5db";
export const coats = [
  "#ff843d",
  "#fff8e4",
  "#f3bfd8",
  "#b899ff",
  "#92b6d2",
  "#81db78",
  "#bb7047",
  "#34335a",
];
export const shirts = [
  "#39d6bf",
  "#fc658e",
  "#7871ee",
  "#ffbc48",
  "#f36d50",
  "#5984fe",
  "#ed86ce",
  "#52dfae",
];

export function Face({ id, seat, side = false }: { id: number; seat?: number; side?: boolean }) {
  const miis = useContext(AvatarLooks);
  const mii = seat === undefined ? undefined : miis[seat];
  if (mii) {
    return (
      <svg width="100" height="96" viewBox="0 0 100 96" overflow="hidden">
        <MiiDrawing mii={mii} side={side} options={side ? seated : undefined} />
      </svg>
    );
  }
  return <AnimalFace id={isCharacter(id) ? id : 0} side={side} />;
}

function AnimalFace({ id, side }: { id: number; side: boolean }) {
  const coat = coats[id];
  const x = side ? 8 : 0;
  return (
    <g
      stroke={ink}
      strokeWidth="3"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill={coat}
    >
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(100 0) scale(-1 1)" : ""}>
          {id === 0 || id === 3 ? (
            <>
              <path d="M12 52 Q2 5 13 10 L42 32Z" />
              <path fill="#ffb5ad" stroke="none" d="M15 39L13 19L29 32Z" />
            </>
          ) : id === 2 ? (
            <>
              <ellipse
                cx="30"
                cy="27"
                rx="11"
                ry="25"
                transform="rotate(-18 30 27)"
              />
              <ellipse
                cx="29"
                cy="25"
                rx="5"
                ry="16"
                stroke="none"
                fill="#fd87ac"
                transform="rotate(-18 29 25)"
              />
            </>
          ) : id !== 7 && id !== 5 ? (
            <>
              <circle
                cx="20"
                cy="35"
                r={id === 4 ? 18 : 14}
                fill={id === 1 ? ink : coat}
              />
              <circle
                cx="20"
                cy="35"
                r="9"
                stroke="none"
                fill={id === 1 ? "#51456d" : "#ffc7bc"}
              />
            </>
          ) : null}
        </g>
      ))}
      <path d="M9 61C9 35 27 25 50 25S91 35 91 61Q91 91 50 91T9 61Z" />
      <path
        fill={ink}
        opacity=".13"
        stroke="none"
        d="M10 60Q21 85 51 84T90 60Q91 90 50 90T10 60"
      />
      {id === 0 && (
        <path
          d="M11 60 Q29 49 51 71Q70 49 89 60Q89 89 50 89T11 60"
          fill={cream}
          stroke="none"
        />
      )}
      {id === 3 && (
        <path
          d="M38 28l4 12m8-13v15m10-14-2 12"
          stroke="#6747ad"
          strokeWidth="5"
        />
      )}
      {id === 7 && (
        <path
          d="M17 63Q18 32 50 46Q82 32 84 63Q83 87 50 87T17 63"
          stroke="none"
          fill={cream}
        />
      )}
      {/* Augen, Nase und Mund; „Look Away“ verschiebt sie per CSS zur Blickrichtung. */}
      <g className="face-turn" transform={"translate(" + x + " 0)"}>
        {(id === 4 || id === 6 || id === 2) && (
          <ellipse cx="50" cy="70" rx="17" ry="12" fill={cream} stroke="none" />
        )}
        {[31, 69].map((cx) => (
          <g key={cx}>
            {id === 1 && (
              <ellipse
                cx={cx}
                cy="57"
                rx="12"
                ry="15"
                fill={ink}
                transform={"rotate(" + (cx < 50 ? 26 : -26) + " " + cx + " 57)"}
              />
            )}
            {id === 5 && <circle cx={cx} cy="37" r="16" />}
            <g className="eyes" transform={id === 5 ? "translate(0 -20)" : ""}>
              <ellipse cx={cx} cy="57" rx="5" ry="7" stroke="none" fill={ink} />
              <circle cx={cx + 1.6} cy="54" r="2" fill="white" stroke="none" />
            </g>
            <ellipse
              cx={cx}
              cy={id === 5 ? 58 : 70}
              rx="6"
              ry="3"
              fill="#ff8f99"
              opacity=".8"
              stroke="none"
            />
          </g>
        ))}
        {id === 7 ? (
          <path d="M39 64Q50 56 61 64L50 74Z" fill="#ffba36" />
        ) : id === 5 ? (
          <path d="M34 65Q50 82 66 65" fill="none" />
        ) : (
          <>
            <path
              d="M42 70Q46 76 50 69Q54 76 58 70"
              fill="none"
              strokeWidth="2"
            />
            <ellipse
              cx="50"
              cy={id === 4 ? 60 : 64}
              rx={id === 4 ? 7 : 4}
              ry={id === 4 ? 10 : 2.5}
              fill={ink}
            />
          </>
        )}
      </g>
    </g>
  );
}
export function Avatar({
  id, seat, mii: preview, full = false, compact = false,
}: {
  id: number;
  seat?: number;
  mii?: MiiConfig;
  full?: boolean;
  compact?: boolean;
}) {
  const miis = useContext(AvatarLooks);
  const mii = preview ?? (seat === undefined ? undefined : miis[seat]);
  const animal = isCharacter(id) ? id : 0;
  const fullBody = !!mii && full;
  return (
    <svg
      className={fullBody ? "avatar avatar--full" : "avatar"}
      viewBox={fullBody ? "0 0 100 180" : "0 0 100 96"}
      role="img"
      aria-label={mii ? "Eigener Mii" : characters[animal]}
    >
      {mii ? <MiiDrawing mii={mii} full={fullBody} options={compact ? seated : undefined} /> : <AnimalFace id={animal} side={false} />}
    </svg>
  );
}
export function Picker({
  id,
  choose,
}: {
  id?: number;
  choose: (id: number) => void;
}) {
  return (
    <fieldset className="picker">
      <legend>
        Deine Figur · {id === undefined ? "Automatisch" : characters[id]}
      </legend>
      {characters.map((name, i) => (
        <button
          type="button"
          key={name}
          title={name}
          aria-pressed={i === id}
          onClick={() => choose(i)}
        >
          <Avatar id={i} />
        </button>
      ))}
    </fieldset>
  );
}
