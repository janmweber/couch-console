import { appearance, streakTone, type Appearance } from "./appearance.ts";
import { rainbowStarBands } from "./rainbowStar.ts";
import { useId, type ReactNode } from "react";
import { defaultMii, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, miiAnchors, miiPalettes, miiSlots,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot,
} from "../../shared/miiCatalog.ts";

// Alles in der Ganzkörper-ViewBox 100 × 180. Das Porträt zeigt davon die oberen 96 Zeilen,
// deshalb reichen Hüte und Frisuren nie über y = 0 hinaus.
const ink = "#322439";
const black = "#24192c";
const star = "M0-8 2.4-2.7 8-2.4 3.8 1.5 5.2 7 0 4.2-5.2 7-3.8 1.5-8-2.4-2.4-2.7Z";
const gloss = "#fff8ef";
const white = "#fffaf3";

const rainbowStarPaths = rainbowStarBands.map(({ color, polygons }) => ({
  color,
  d: polygons.map((polygon) => `M${polygon.map(([x, y]) => `${x},${-y}`).join(" ")}Z`).join(""),
}));

function RainbowStar({ radius }: { radius: number }) {
  return (
    <g transform={`scale(${radius})`} stroke="none">
      {rainbowStarPaths.map(({ color, d }) => <path key={color} fill={color} d={d} />)}
    </g>
  );
}

export function fabricColor(id: ColorId<"fabric">) {
  return miiPalettes.fabric.find((color) => color.id === id)?.hex ?? miiPalettes.fabric[0].hex;
}

type Shapes<K extends "headShape" | "brows" | "nose"> = Record<FeatureId<K>, string>;

const headPaths: Shapes<"headShape"> = {
  round: "M50 17C74 17 85 32 85 55 85 76 69 84 50 84 31 84 15 76 15 55 15 32 26 17 50 17Z",
  oval: "M50 15C72 15 82 32 82 55 82 75 68 87 50 87 32 87 18 75 18 55 18 32 28 15 50 15Z",
  square: "M50 19C73 19 84 29 84 50L83 67Q82 83 63 84H37Q18 83 17 67L16 50C16 29 27 19 50 19Z",
  heart: "M50 18C70 13 87 27 86 49 85 66 68 81 50 88 32 81 15 66 14 49 13 27 30 13 50 18Z",
};
const eyebrowPaths: Shapes<"brows"> = {
  soft: "M-7 0Q0-5 7-1", straight: "M-7-1H7", bold: "M-7 0 0-5 7 0",
};
const nosePaths: Shapes<"nose"> = {
  dot: "M-1 0H1", round: "M-4 0Q0 5 4 0", angular: "M1-5 5 3H-3",
};
const mouthPaths: Record<FeatureId<"mouth">, { d: string; fill?: string }> = {
  smile: { d: "M-8 0Q0 9 8 0" },
  grin: { d: "M-10-1Q0 1 10-1Q8 9 0 9T-10-1Z", fill: "#fff6ee" },
  neutral: { d: "M-6 2Q0 1 6 2" },
  surprised: { d: "M0-3C7-3 7 9 0 9S-7-3 0-3Z", fill: "#8e3b4c" },
};

const mustache = "M0 0Q-7-7-12 0L-17 1Q-9 8 0 3 9 8 17 1L12 0Q7-7 0 0Z";
// Zeichnet um die Mitte zwischen Nase und Kinn. `at` ist deren Höhe in der Figur, sie folgt dem Mund.
type BeardProps = { color: string; skin: string; head: string; at: number; lips: number; id: string };

// Gepflegter 3-Tage-Bart: halbdurchsichtige Fläche mit klarer Wangenlinie, darauf dichte kurze Haare. Außen
// begrenzt ihn die Kopfform, um den Mund bleibt Haut frei.
function Stubble({ color, skin, head, at, lips, id }: BeardProps) {
  // Etwas dunkler als das Haar, damit auch ein blonder Bart auf heller Haut zu sehen ist.
  const hatch = "#" + [1, 3, 5].map((i) => {
    const [a, b] = [color, ink].map((hex) => parseInt(hex.slice(i, i + 2), 16));
    return Math.round(a * 0.66 + b * 0.34).toString(16).padStart(2, "0");
  }).join("");
  const area = "M-40-15-29.5-14Q-27.5-2-17.5-1.5-10-6.5-4-4.6 0-3.4 4-4.6 10-6.5 17.5-1.5 27.5-2 29.5-14L40-15V32H-40Z";
  return (
    <g stroke="none">
      <clipPath id={id + "jaw"}><path d={head} transform={`translate(-50 ${-at})`} /></clipPath>
      <pattern id={id + "hairs"} width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M.6.7.9 1.5M2.3.4 2.1 1.2M4.1.9 4.3 1.7M1.4 2.3 1.2 3.1M3.1 2.1 3.4 2.9M4.6 3.2 4.4 4M.5 3.9.8 4.6M2.4 3.7 2.3 4.5"
          stroke={hatch} strokeWidth=".6" strokeLinecap="round" fill="none" />
      </pattern>
      <g clipPath={`url(#${id}jaw)`}>
        <path d={area} fill={hatch} opacity=".3" />
        <path d={area} fill={`url(#${id}hairs)`} opacity=".75" />
      </g>
      {/* Die Kontur des Kopfs liegt über dem Bart. */}
      <path d={head} transform={`translate(-50 ${-at})`} fill="none" stroke={ink} strokeWidth="3" />
      <path d="M-11 1.2Q-5-2.4 0-1.6 5-2.4 11 1.2 8 10.5 0 10.5T-11 1.2Z" transform={`translate(0 1) scale(${lips}) translate(0 -1)`} fill={skin} />
    </g>
  );
}
const facialHair: Record<FeatureId<"facialHair">, (props: BeardProps) => ReactNode> = {
  none: () => null,
  stubble: (props) => <Stubble {...props} />,
  mustache: ({ color }) => <path d={mustache} transform="translate(0 -3) scale(.8)" fill={color} strokeWidth="1.5" />,
  goatee: ({ color }) => (
    <g fill={color} strokeWidth="1.5">
      <path d={mustache} transform="translate(0 -3) scale(.66)" />
      <path d="M-10 9Q0 14 10 9 11 19 0 22-11 19-10 9Z" />
    </g>
  ),
  beard: ({ color }) => (
    // Das zweite Teilstück spart den Mund aus.
    <path fill={color} fillRule="evenodd" strokeWidth="1.8"
      d="M-32-10Q-31 15-15 20 0 25 15 20 31 15 32-10 26-2 16-4 8-10 0-6-8-10-16-4-26-2-32-10ZM-12 4C-12 16 12 16 12 4S-12-8-12 4Z" />
  ),
};

type Hair = {
  front: string;
  flat?: string;
  back?: string;
  split?: string; // statt back, wenn etwas auf dem Rücken sitzt
  shaved?: string; // kurz rasierte Fläche unter dem Schopf
  shine?: string;
  behind?: (color: string) => ReactNode; // wie back, aber aus mehreren Teilen
  top?: (color: string, skin: string) => ReactNode; // Zeichnung auf dem Oberkopf, entfällt unter einem Hut
  extra?: (color: string) => ReactNode;
};
const braid = (x: number) => [58, 66, 74, 82].map((y, i) => (
  <ellipse key={y} cx={x + (i % 2 ? 1.4 : -1.4)} cy={y} rx={7 - i * 0.6} ry="5.6" />
));
const metal = "#e3e7f0", metalShade = "#8f95ab";
// Dicker Flechtzopf: Blattförmige Stränge greifen abwechselnd von links und rechts ineinander, unten Hülse und Quaste.
function Plait({ x, y, count, color, lean = 0, size = 1 }: { x: number; y: number; count: number; color: string; lean?: number; size?: number }) {
  const step = 4.1, end = count * step + 2.5;
  return (
    <g transform={`translate(${x} ${y}) rotate(${lean}) scale(${size})`} fill={color} strokeWidth="1.5">
      <path d={`M-2.4 ${end + 2}Q-4.6 ${end + 7} 0 ${end + 11} 4.6 ${end + 7} 2.4 ${end + 2}Z`} />
      {Array.from({ length: count }, (_, i) => (
        <path key={i} d="M3.2-1.6C-1.4-3.6-6.4-1-5.8 3.6-3.2 7 1.6 6.6 3.8 3.2 4.6 1.4 4.4-.4 3.2-1.6Z"
          transform={`translate(0 ${i * step}) scale(${i % 2 ? -1 : 1} 1)`} />
      ))}
      <rect x="-4.2" y={end - 1.6} width="8.4" height="4.8" rx="1.8" fill={metal} strokeWidth="1.3" />
      <path d={`M-2.2 ${end + 0.4}h2.6`} stroke="#fff" strokeWidth="1.1" />
    </g>
  );
}
// Scheitel zwischen den Flechtbahnen, von der Stirn zum Wirbel.
const partings = ["M25 38.5Q25 25 35.5 17.6", "M35 32.8Q35 21.5 42.4 15", "M45 30.7Q45.4 20 48 14.4", "M55 30.7Q54.6 20 52 14.4", "M65 32.8Q65 21.5 57.6 15", "M75 38.5Q75 25 64.5 17.6"];
const rows = ["M20 41Q19 29 28 21.5", "M30 35.2Q30 23.5 38.8 16.6", "M40 31.8Q40.4 21 45.2 15", "M50 30.6V14.8", "M60 31.8Q59.6 21 54.8 15", "M70 35.2Q70 23.5 61.2 16.6", "M80 41Q81 29 72 21.5"];
const hair: Record<FeatureId<"hairStyle">, Hair | null> = {
  bald: null,
  short: {
    front: "M16 53C8 27 28 13 45 14Q66 9 79 25 89 33 84 52L76 48 73 35Q62 39 52 28 40 41 22 38L21 50Z",
    flat: "M17 51V32H83L84 51 77 48 73 37Q50 42 25 37L22 49Z",
    shine: "M25 29Q36 20 48 22",
  },
  part: {
    front: "M15 54C8 38 14 19 31 17 43 8 76 11 84 31Q89 40 83 54L77 50Q79 39 68 33 55 38 38 27 29 43 23 43L20 53Z",
    flat: "M15 53 16 32H84V53L77 50Q77 36 62 37 47 39 37 33 28 45 20 46L20 53Z",
    shine: "M45 20Q62 16 74 28",
  },
  curls: {
    front: "M16 51Q4 44 14 34 8 22 23 20 23 8 38 12 48 1 58 11 73 4 77 17 93 17 88 31 97 41 84 51L78 45Q79 33 68 36 57 42 49 34 37 42 26 35L23 45Z",
    flat: "M15 48Q9 38 17 33H83Q91 37 85 48L78 45Q78 34 68 38 57 44 49 36 36 44 26 37L23 46Z",
    shine: "M23 27Q27 21 34 24M48 18Q54 15 59 20",
  },
  bob: {
    back: "M14 41Q14 15 50 15T86 41L91 79Q78 98 50 86 22 98 9 79Z",
    front: "M13 68 12 47C12 19 27 13 50 13S88 19 88 47L87 68 80 74Q82 39 67 34 43 43 27 33L21 46 21 74Z",
    flat: "M13 68V32H87V68L80 74Q80 44 72 37L26 37 21 46 21 74Z",
    shine: "M25 29Q37 19 54 21",
  },
  long: {
    back: "M13 46Q13 12 50 12T87 46L96 112Q82 126 68 112L62 80H38L32 112Q18 126 4 112Z",
    split: "M18 36Q4 70 3 104 14 118 25 104L30 56ZM82 36Q96 70 97 104 86 118 75 104L70 56Z",
    front: "M14 70C8 28 23 12 50 12S92 28 86 70L79 74Q82 42 70 31 55 46 26 40L21 48 21 73Z",
    flat: "M14 70 15 32H85L86 70 79 74Q80 46 70 37 50 42 30 37 21 46 21 73Z",
    shine: "M26 26Q38 17 54 19",
  },
  ponytail: {
    back: "M72 26Q97 20 98 47 100 68 86 84 87 66 80 55Z",
    front: "M16 52C10 24 30 14 50 14S90 25 84 52L78 45Q76 31 66 30 50 42 24 40L21 50Z",
    flat: "M16 51 17 33H83L84 52 78 45Q75 37 62 37 45 43 24 40L21 50Z",
    shine: "M28 26Q42 18 62 22",
    extra: () => <circle cx="81" cy="31" r="5" fill="#f47779" />,
  },
  braids: {
    front: "M15 55C9 26 28 14 50 14S91 26 85 55L79 45Q75 33 62 31 55 36 50 30 45 36 38 31 25 33 21 46Z",
    flat: "M15 54 16 33H84L85 55 79 45Q74 36 62 37L50 35 38 37Q24 36 21 46Z",
    shine: "M27 27Q35 20 45 21",
    extra: (color) => (
      <>
        <g fill={color}>{braid(13)}{braid(87)}</g>
        <path d="M8 87h10M82 87h10" stroke="#f47779" strokeWidth="5" />
        <path d="M13 90 10 97H16ZM87 90 84 97H90Z" fill={color} />
      </>
    ),
  },
  undercut: {
    shaved: "M16 53C12 29 27 18 50 18S88 29 84 53L79 45Q78 33 66 30 42 32 22 39L20 50Z",
    front: "M22 36C16 20 34 4 58 7 76 4 88 17 80 31 72 24 68 27 60 31 46 39 34 37 22 36Z",
    flat: "M22 37Q28 25 50 25T78 36Q64 33 52 37 36 41 22 37Z",
    shine: "M34 18Q48 9 68 13",
  },
  mohawk: {
    shaved: "M17 51C14 30 28 18 50 18S86 30 83 51L78 43Q73 31 50 30 27 31 22 43Z",
    front: "M39 31 33 13 43 17 45 2 54 12 64 1 62 17 73 16 62 33Q50 28 39 31Z",
    flat: "M42 31Q42 19 50 18T58 31Q50 28 42 31Z",
  },
  cornrows: {
    behind: (color) => (
      <>
        <Plait x={31} y={72} count={5} color={color} lean={7} />
        <Plait x={69} y={72} count={5} color={color} lean={-7} />
        <Plait x={20.5} y={62} count={8} color={color} lean={5} />
        <Plait x={79.5} y={62} count={8} color={color} lean={-5} />
      </>
    ),
    front: "M15.5 51C10 26 28 13.5 50 13.5S90 26 84.5 51L80 43Q74 31 50 30 26 31 20 43Z",
    flat: "M15.5 51 16 33H84L84.5 51 80 43Q74 33 50 32 26 33 20 43Z",
    top: (_, skin) => (
      <g fill="none">
        {/* Kurze Winkel deuten die Flechtung an, dazwischen bleibt die Kopfhaut frei. */}
        {rows.map((d) => <path key={d} d={d} strokeWidth="5.4" strokeDasharray=".9 2.5" strokeLinecap="butt" opacity=".3" />)}
        {partings.map((d) => <path key={d} d={d} stroke={skin} strokeWidth="1.7" />)}
      </g>
    ),
    extra: (color) => (
      <>
        <Plait x={10.5} y={48} count={7} color={color} lean={2} size={1.12} />
        <Plait x={89.5} y={48} count={7} color={color} lean={-2} size={1.12} />
      </>
    ),
  },
  waves: {
    back: "M13 46Q13 12 50 12T87 46C96 56 86 66 93 76S88 92 95 100Q92 112 80 106 72 118 62 108L62 80H38L38 108Q28 118 20 106 8 112 5 100 12 92 7 76S4 56 13 46Z",
    split: "M18 36C8 48 14 58 6 68S12 86 3 100Q8 116 18 108 28 112 28 98L30 56ZM82 36C92 48 86 58 94 68S88 86 97 100Q92 116 82 108 72 112 72 98L70 56Z",
    front: "M14 74C8 28 24 12 50 12S92 28 86 74Q80 80 76 72 84 62 77 54T76 40Q62 36 50 24 38 36 24 40 21 46 23 54T24 72Q20 80 14 74Z",
    flat: "M14 74 15 32H85L86 74Q80 80 76 72 84 62 77 54T76 40Q50 36 24 40 21 46 23 54T24 72Q20 80 14 74Z",
    shine: "M27 27Q37 18 46 19",
  },
  "long-curls": {
    back: "M15 42Q4 34 16 27 14 14 30 17 34 5 50 11 66 5 70 17 86 14 84 27 96 34 85 42 98 50 89 60 100 70 90 79 99 90 88 97 92 110 78 108 72 118 62 108L62 80H38L38 108Q28 118 22 108 8 110 12 97 1 90 10 79 0 70 11 60 2 50 15 42Z",
    split: "M18 36Q4 44 11 54 0 64 10 73 1 84 11 92 6 106 18 105 28 114 29 98L30 56ZM82 36Q96 44 89 54 100 64 90 73 99 84 89 92 94 106 82 105 72 114 71 98L70 56Z",
    front: "M15 72Q7 68 13 60 5 52 14 45 5 34 18 30 14 16 29 19 33 7 49 13 65 6 70 18 86 15 84 30 95 35 86 45 95 53 87 60 93 69 84 72 74 70 79 61 72 54 78 45 70 34 60 40 50 32 40 40 30 34 22 45 28 54 21 61 26 70 22 76 18 78 15 72Z",
    flat: "M15 72Q7 68 13 60 5 52 14 45L15 32H85L86 45Q95 53 87 60 93 69 84 72 74 70 79 61 72 54 78 45 60 36 50 36 32 34 22 45 28 54 21 61 26 70 22 76 18 78 15 72Z",
    shine: "M23 29Q27 22 34 24M48 18Q54 15 59 20",
  },
  "wavy-bob": {
    back: "M14 41Q14 15 50 15T86 41C95 50 86 58 93 66S90 80 92 82Q82 96 70 86 50 92 30 86 18 96 8 82C10 80 0 74 7 66S5 50 14 41Z",
    front: "M13 66C6 58 16 52 12 44 12 18 28 13 50 13S88 18 88 44C84 52 94 58 87 66Q92 76 82 78 74 76 78 68 84 60 77 52T76 40Q60 40 44 28 36 40 24 42 21 48 23 54T22 68Q26 78 18 78 8 76 13 66Z",
    flat: "M13 66C6 58 16 52 12 44L14 32H86L88 44C84 52 94 58 87 66Q92 76 82 78 74 76 78 68 84 60 77 52T76 40Q50 36 24 42 21 48 23 54T22 68Q26 78 18 78 8 76 13 66Z",
    shine: "M25 29Q37 19 52 19",
  },
  bangs: {
    back: "M13 46Q13 12 50 12T87 46L92 110Q78 116 66 108L62 80H38L34 108Q22 116 8 110Z",
    split: "M18 36Q8 70 8 108 18 114 27 108L30 56ZM82 36Q92 70 92 108 82 114 73 108L70 56Z",
    front: "M13 80C10 26 24 12 50 12S90 26 87 80Q81 83 77 78L78 46Q74 35 66 36 58 38 50 35 40 38 32 35 24 36 22 46L23 78Q19 83 13 80Z",
    flat: "M13 80 15 32H85L87 80Q81 83 77 78L78 46Q74 35 66 36 50 34 32 35 24 36 22 46L23 78Q19 83 13 80Z",
    shine: "M26 26Q38 17 54 19",
  },
  bun: {
    front: "M15 54C9 28 24 17 50 17S91 28 85 54L79 47Q78 32 62 30 50 40 38 30 22 32 21 47Z",
    flat: "M15 54 16 33H84L85 54 79 47Q76 37 50 36 24 37 21 47Z",
    shine: "M28 28Q37 21 47 22",
    top: (color) => (
      <>
        <circle cx="50" cy="13" r="11.5" fill={color} />
        <path d="M43 15Q42 6 51 6T57 14Q54 19 49 17M40 20Q50 25 60 20" fill="none" strokeWidth="1.4" opacity=".55" />
      </>
    ),
    extra: (color) => <path d="M19 44C13 56 22 62 17 76M81 44C87 56 78 62 83 76" fill="none" stroke={color} strokeWidth="3" />,
  },
  "space-buns": {
    front: "M15 55C9 27 25 15 50 15S91 27 85 55L79 46Q74 30 50 22 26 30 21 46Z",
    flat: "M15 55 16 33H84L85 55 79 46Q74 36 50 34 26 36 21 46Z",
    shine: "M38 24Q42 20 47 19",
    top: (color) => (
      <>
        <circle cx="24" cy="19" r="12" fill={color} />
        <circle cx="76" cy="19" r="12" fill={color} />
        <path d="M18 21Q17 12 25 12T31 19M82 21Q83 12 75 12T69 19" fill="none" strokeWidth="1.4" opacity=".55" />
        <path d="M27 30 33 26M73 30 67 26" stroke="#f47779" strokeWidth="4" />
      </>
    ),
    extra: (color) => <path d="M19 45C15 55 22 62 18 72M81 45C85 55 78 62 82 72" fill="none" stroke={color} strokeWidth="3" />,
  },
  pixie: {
    front: "M15 58C7 32 18 13 44 14 56 6 66 12 68 14 84 16 89 30 87 42Q89 52 84 60L79 50Q80 40 72 36 66 44 58 44 62 40 60 36 46 48 24 46L22 52Q22 58 19 62Z",
    flat: "M15 56 16 32H84L85 56 79 48Q76 37 62 38 46 44 24 44L20 60Z",
    shine: "M30 25Q44 17 62 21",
  },
};

// Hals samt Ausschnitt in Hautfarbe. Oben verschwindet er unter dem Kinn, unten schließt ihn der Kragen ab.
const necklines = {
  crew: "M42 76V82Q41.6 85 39.5 85.6 50 96 60.5 85.6 58.4 85 58 82V76Z",
  vee: "M42 76V82Q41.6 85 39.2 85.4L50 96.5 60.8 85.4Q58.4 85 58 82V76Z",
  collar: "M42 76V82L47 90H53L58 82V76Z",
  // Unten offen: Hals und Brust gehen ohne Kante ineinander über.
  bare: "M39.5 85.6Q41.6 85 42 82V76H58V82Q58.4 85 60.5 85.6",
};
const crewEdge = "M39.5 85.6Q50 96 60.5 85.6";
// Bündchen mit eigener Kontur, liegt genau auf der Kante des Ausschnitts.
function Trim({ d, color, width = 3.4 }: { d: string; color: string; width?: number }) {
  return (
    <g fill="none">
      <path d={d} strokeWidth={width + 2.6} />
      <path d={d} stroke={color} strokeWidth={width} />
    </g>
  );
}

type OutfitColors = { primary: string; secondary: string; pants: string; skin: string };
type OutfitPart = {
  draw: (colors: OutfitColors) => ReactNode;
  neck?: keyof typeof necklines; // sonst runder Ausschnitt
  collar?: (colors: OutfitColors) => ReactNode; // über dem Hals, entfällt unter Schal und Halstuch
  over?: (colors: OutfitColors) => ReactNode; // über dem Hals, immer sichtbar
  motif: readonly [x: number, y: number, scale: number];
  print?: "primary"; // Motivfarbe, sonst der Akzent
  long?: boolean; // lange Ärmel
  bare?: boolean; // ohne Ärmel, Schultern und Arme bleiben frei
  waist?: readonly [y: number, half: number]; // Höhe und halbe Breite des Gürtels
  cuffs?: boolean;
};
const tank = "M38.8 84.6Q39.6 101 50 101T61.2 84.6L65.4 88.2Q64.2 99 69.7 105L69 129Q50 136 31 129L30.3 105Q35.8 99 34.6 88.2Z";
// Höhe und halbe Breite, wenn ein Outfit nichts anderes nennt.
const waistline = [miiAnchors.waist[1], 19.8] as const;
const outfits: Record<FeatureId<"outfitStyle">, OutfitPart> = {
  tee: {
    motif: [50, 109, 1],
    draw: ({ primary }) => <path d="M37 84Q50 79 63 84L70 96 69 129Q50 136 31 129L30 96Z" fill={primary} />,
    collar: ({ secondary }) => <Trim d={crewEdge} color={secondary} />,
  },
  hoodie: {
    motif: [50, 110, 0.95],
    waist: [130, 21.4],
    long: true,
    draw: ({ primary, secondary }) => (
      <>
        <path d="M31 92Q27 78 50 78 73 78 69 92Z" fill={secondary} />
        <path d="M35 85Q50 82 65 85L71 98 71 131Q50 137 29 131L29 98Z" fill={primary} />
        <path d="M41 119H59L63 126H37Z" stroke={secondary} fill="none" />
      </>
    ),
    collar: ({ primary, secondary }) => (
      <>
        <Trim d={crewEdge} color={primary} width={5} />
        <path d="M44 94v7.5M56 94v7.5" stroke={secondary} strokeWidth="2.6" fill="none" />
      </>
    ),
  },
  shirt: {
    motif: [62, 108, 0.6],
    neck: "collar",
    long: true,
    draw: ({ primary }) => <path d="M37 84Q50 80 63 84L71 98 70 129Q50 136 30 129L29 98Z" fill={primary} />,
    over: ({ secondary }) => (
      <>
        <path d="M48 95 43 119 50 127 57 119 52 95Z" fill={secondary} />
        <path d="M45.6 89.5H54.4L52.4 96.5H47.6Z" fill={secondary} />
      </>
    ),
    collar: () => <path d="M41.6 81.5 49.2 90.2 43.6 98 36.8 87.4ZM58.4 81.5 50.8 90.2 56.4 98 63.2 87.4Z" fill={white} />,
  },
  jacket: {
    motif: [50, 111, 0.68],
    print: "primary",
    waist: [130, 21.6],
    long: true,
    draw: ({ primary, secondary }) => (
      <>
        <path d="M36 84Q50 80 64 84L72 98 71 131Q50 137 29 131L28 98Z" fill={primary} />
        <path d="M41 84H59L59 133Q50 135 41 133Z" fill={secondary} />
        <path d="M33 117h5M62 117h5" opacity=".55" />
      </>
    ),
    // Das Revers liegt ganz auf der Jacke und endet an ihrer Vorderkante.
    collar: ({ primary }) => (
      <path d="M39.4 83.6 34.4 94 40 95.6 46 103Q47 94 42.4 87.4ZM60.6 83.6 65.6 94 60 95.6 54 103Q53 94 57.6 87.4Z" fill={primary} />
    ),
  },
  dress: {
    motif: [50, 101, 0.7],
    waist: [111, 16.4],
    draw: ({ primary, secondary }) => (
      <>
        <path d="M37 84Q50 80 63 84L69 98 64 111 80 141Q50 152 20 141L36 111 31 98Z" fill={primary} />
        <path d="M35 109H65L67 116H33Z" fill={secondary} />
        <path d="M24 139Q50 149 76 139" fill="none" stroke={secondary} strokeWidth="4" />
      </>
    ),
    collar: ({ secondary }) => <Trim d={crewEdge} color={secondary} width={3} />,
  },
  jersey: {
    motif: [50, 113, 1.1],
    neck: "vee",
    draw: ({ primary, secondary }) => (
      <>
        <path d="M36 84Q50 80 64 84L71 96 69 130Q50 135 31 130L29 96Z" fill={primary} />
        <path d="M34 95 35 128M66 95 65 128" stroke={secondary} strokeWidth="4.4" />
      </>
    ),
    collar: ({ secondary }) => <Trim d="M39.2 85.4 50 96.5 60.8 85.4" color={secondary} width={3.8} />,
  },
  overalls: {
    motif: [50, 114, 0.75],
    draw: ({ primary, pants }) => (
      <>
        <path d="M37 84Q50 79 63 84L70 96 69 129Q50 136 31 129L30 96Z" fill={primary} />
        <path d="M38 100H62V114L69 115V130Q50 136 31 130V115L38 114Z" fill={pants} />
      </>
    ),
    over: ({ secondary, pants }) => (
      <>
        <path d="M35.8 88.6 40.6 88 44 103H38.6ZM64.2 88.6 59.4 88 56 103H61.4Z" fill={pants} strokeWidth="1.6" />
        <circle cx="41.4" cy="103" r="2.6" fill={secondary} strokeWidth="1.2" />
        <circle cx="58.6" cy="103" r="2.6" fill={secondary} strokeWidth="1.2" />
      </>
    ),
  },
  sweater: {
    motif: [50, 110, 1],
    waist: [129.5, 21.6],
    long: true,
    cuffs: true,
    draw: ({ primary, secondary }) => (
      <>
        <path d="M35 84Q50 80 65 84L72 98 71 131H29L28 98Z" fill={primary} />
        <path d="M31 128H69" stroke={secondary} strokeWidth="6" />
      </>
    ),
    collar: ({ secondary }) => <Trim d={crewEdge} color={secondary} width={5} />,
  },
  ribbedTank: {
    motif: [50, 115, 0.8],
    neck: "bare",
    bare: true,
    draw: ({ primary, skin }) => (
      <>
        <path d="M37 84Q50 79 63 84L70 96 69 112H31L30 96Z" fill={skin} />
        <path d={tank} fill={primary} />
        <g fill="none">
          <path d="M34 106.5V128.6M37 101V130M40 100V130.8M43 103V131.4M46 104.6V131.8M50 105.2V132M54 104.6V131.8M57 103V131.4M60 100V130.8M63 101V130M66 106.5V128.6" strokeWidth="1" opacity=".2" />
          {/* Schmale Einfassung an Ausschnitt und Armlöchern */}
          <path d="M36.6 88Q37.6 103.6 50 103.6T63.4 88" strokeWidth="1.1" opacity=".42" />
        </g>
      </>
    ),
  },
};

const chestPatterns: Record<FeatureId<"chestPattern">, (color: string) => ReactNode> = {
  plain: () => null,
  stripes: (color) => <path d="M-13-5H13M-13 4H13" stroke={color} strokeWidth="4" />,
  star: () => <RainbowStar radius={11.5} />,
  bolt: (color) => <path d="M2-12-8 3H-1L-4 13 9-4H1L6-12Z" fill={color} stroke="none" />,
  heart: (color) => <path d="M0 10C-18-3-7-15 0-5 7-15 18-3 0 10Z" fill={color} stroke="none" />,
  number: (color) => <path d="M-7-9H8L-2 11" stroke={color} strokeWidth="5" fill="none" />,
};

const skinColor = (mii: MiiConfig) => miiPalettes.skin.find((color) => color.id === mii.skin)?.hex ?? miiPalettes.skin[3].hex;

// Rumpf, Hals und Kragen in dieser Reihenfolge, damit nichts durchscheint.
export function Shirt({ mii, pattern = true, collar = true }: { mii: MiiConfig; pattern?: boolean; collar?: boolean }) {
  const { outfit } = mii;
  const part = outfits[outfit.outfitStyle];
  const colors = {
    primary: fabricColor(outfit.outfitPrimary), secondary: fabricColor(outfit.outfitSecondary), pants: fabricColor(outfit.pantsColor),
    skin: skinColor(mii),
  };
  const [x, y, scale] = part.motif;
  return (
    <>
      {part.draw(colors)}
      <path d={necklines[((collar || part.bare) && part.neck) || "crew"]} fill={colors.skin} />
      {part.over?.(colors)}
      {collar && part.collar?.(colors)}
      {pattern && (
        <g transform={`translate(${x} ${collar ? y : y + 4}) scale(${scale})`}>
          {chestPatterns[outfit.chestPattern ?? defaultMii.outfit.chestPattern](colors[part.print ?? "secondary"])}
        </g>
      )}
    </>
  );
}

type EyeProps = { iris: string; id: string; side: number };
// Offene Augen: Alles im Auge ist auf die Lidform beschnitten, die dunkle Kontur liegt zuletzt darüber.
function OpenEye({ iris, id, side, lid, lash }: EyeProps & { lid: string; lash: string }) {
  // Der äußere Augenwinkel zeigt auf beiden Seiten nach außen, die Glanzpunkte bleiben links und rechts gleich.
  const flip = side < 0 ? "scale(-1 1)" : undefined;
  return (
    <>
      <clipPath id={id}><path d={lid} transform={flip} /></clipPath>
      <g clipPath={`url(#${id})`} stroke="none">
        <path d={lid} transform={flip} fill="#fff" />
        <g className="eyes">
          <ellipse rx="4.9" ry="6.1" fill={iris} />
          <ellipse rx="4.9" ry="6.1" fill={black} opacity=".28" />
          <ellipse cy=".3" rx="4" ry="5.2" fill={iris} />
          <ellipse cy="3" rx="2.6" ry="1.9" fill="#fff" opacity=".28" />
          <ellipse rx="2.6" ry="3.6" fill={black} />
          <circle cx="1.8" cy="-2.2" r="1.6" fill="#fff" />
          <circle cx="-1.6" cy="2.1" r=".7" fill="#fff" opacity=".9" />
        </g>
      </g>
      <path d={lid} transform={flip} fill="none" strokeWidth="1.6" />
      <path d={lash} transform={flip} fill="none" strokeWidth="2.6" />
    </>
  );
}

const eyeStyles: Record<FeatureId<"eyeStyle">, (props: EyeProps) => ReactNode> = {
  dot: () => (
    <g className="eyes" stroke="none">
      <ellipse rx="3.8" ry="5.2" fill={black} />
      <circle cx="1" cy="-1.9" r="1.4" fill="#fff" />
    </g>
  ),
  round: (props) => <OpenEye {...props} lid="M-8 0A8 9 0 0 1 8 0 8 9 0 0 1-8 0Z" lash="M-7.6-2.8A8 9 0 0 1 7.6-2.8" />,
  almond: (props) => <OpenEye {...props} lid="M-9.5 1.8Q-3-11 9.5-2.6 3 9.5-9.5 1.8Z" lash="M-9.5 1.8Q-3-11 9.5-2.6" />,
  happy: () => <path d="M-7 1Q0-8 7 1" strokeWidth="2.8" fill="none" />,
};

const heartLens = "M0 10C-20-2-9-17 0-6 9-17 20-2 0 10Z";
const glassesBridge = "M-5-1Q0-4 5-1M-28-1l-6-4m62 4 6-4";

// `scale` braucht nur, was sich nicht um den eigenen Ursprung vergrößern lässt.
// `portrait`: nur Kopf und Schultern sind zu sehen, unter dem Kinn bleiben wenige Zeilen.
type SvgPart = (color: string, secondary: string, scale: number, portrait?: boolean) => ReactNode;

// Glieder entlang der U-Kurve: x, y und Neigung. Links und rechts gespiegelt, unten in der Mitte eines.
const cubanLinks = (() => {
  const at = (t: number, a: number, b: number, c: number, d: number) =>
    (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  const half = [0, 0.15, 0.3, 0.45, 0.6, 0.77].map((t) => {
    const x = at(t, -19, -18, -10, 0), y = at(t, 2, 14, 20, 20);
    const angle = Math.atan2(at(t + 0.01, 2, 14, 20, 20) - y, at(t + 0.01, -19, -18, -10, 0) - x) * 180 / Math.PI;
    return [x, y, angle] as const;
  });
  return [...half, ...half.map(([x, y, angle]) => [-x, y, -angle] as const), [0, 20, 0] as const];
})();
const dollar = "M6.5-5.6C5.5-8.6 2.8-9.6-.2-9.6-4.2-9.6-6.8-7.8-6.8-5-6.8-1.7-3-.9 0 0 3 .9 6.8 1.7 6.8 5 6.8 7.8 4.2 9.6.2 9.6-3 9.6-5.7 8.6-6.6 5.6";
const glint = "M0-4.6.9-.9 4.6 0 .9.9 0 4.6-.9.9-4.6 0-.9-.9Z";

function IcedChain({ color, portrait }: { color: string; portrait?: boolean }) {
  return (
    <g>
      <g transform={portrait ? "translate(0 1) scale(1 .5)" : undefined}>
        {cubanLinks.map(([x, y, angle], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${angle + (i % 2 ? 24 : -24)})`}>
            <ellipse rx="4.2" ry="3" fill={color} strokeWidth="1.5" />
            <path d="M-1.9 0H1.9" strokeWidth="1.3" opacity=".6" />
            <circle cx="-1.2" cy="-1.5" r=".65" fill="white" stroke="none" />
          </g>
        ))}
      </g>
      {/* Öse und Anhänger. Im Porträt kleiner und direkt unter dem Kinn. */}
      <g transform={portrait ? "translate(0 12) scale(.5)" : "translate(0 35)"}>
        <path d="M0-18.5 3.6-14.5 0-10.5-3.6-14.5Z" fill={color} strokeWidth="1.6" />
        <circle cy="-14.5" r=".9" fill="white" stroke="none" />
        {/* Zwei durchlaufende Balken, darüber das fette S, jeweils erst die Kontur */}
        <g fill="none" strokeLinecap="butt">
          <path d="M-3-13.5V13.5M3-13.5V13.5" strokeWidth="5" />
          <path d="M-3-12.4V12.4M3-12.4V12.4" stroke={color} strokeWidth="2.6" />
          <path d={dollar} strokeWidth="8.6" strokeLinecap="round" />
          <path d={dollar} stroke={color} strokeWidth="5.4" strokeLinecap="round" />
        </g>
        <g fill="white" stroke="none">
          {[[5.6, -6.6], [1.6, -9.6], [-3.6, -8.8], [-6.6, -5], [-3.8, -1.6], [0, 0], [3.8, 1.6], [6.6, 5], [3.6, 8.8], [-1.6, 9.6], [-5.6, 6.8], [-3, -11.4], [3, 11.4]].map(([x, y]) => (
            <path key={x + " " + y} d="M0-1.2 1.2 0 0 1.2-1.2 0Z" transform={`translate(${x} ${y})`} />
          ))}
          <path d={glint} transform="translate(7.5 -10)" />
          <path d={glint} transform="translate(-8 7) scale(.75)" />
        </g>
      </g>
      <path d={glint} transform={portrait ? "translate(-15 5) scale(.6)" : "translate(-15 13) scale(.8)"} fill="white" stroke="none" />
    </g>
  );
}

function LvBelt() {
  const gold = useId();
  const logo = "M-6-5H-1L-1.3-4H-2.5L-4.5 4H1L3 2H4L2.5 6H-8L-7.7 5H-6.7L-4.5-4H-6ZM-3-6H2V-5H.6L2.5.6 6-5H4.6V-6H9V-5H8L2 4H1L-2-5H-3Z";
  return (
    <g>
      <defs>
        <linearGradient id={gold} x2="25%" y2="100%">
          <stop stopColor="#ffba25" /><stop offset=".32" stopColor="#fffbd8" />
          <stop offset=".48" stopColor="#ffdc57" /><stop offset=".7" stopColor="#e69112" />
          <stop offset="1" stopColor="#fff3a2" />
        </linearGradient>
      </defs>
      <path d="M-20-5Q0 1 20-5V4Q0 10-20 4Z" fill="#432114" />
      <g stroke="none" fill="#efb95b">
        {[-1, 1].map(s => (
          <g key={s} transform={`translate(${s * 13} 1) rotate(${-s * 12})`}>
            <path d={logo} transform="scale(.36)" />
            <path transform={`translate(${s * 4.7} 0)`} d="M0-2.5.7-.7 2 0 .7.7 0 2.5-.7.7-2 0-.7-.7Z" />
          </g>
        ))}
      </g>
      <g transform="translate(0 2.5)">
        <path d={logo} transform="translate(0 .8)" fill="#995213" strokeWidth="1.5" />
        <path d={logo} fill={`url(#${gold})`} stroke="#ffdf77" strokeWidth=".35" />
        {[-6, -4, -2, 0, 2].map(x => <circle key={x} cx={x} cy="5" r=".55" fill="white" stroke="none" />)}
        <path d="M6-9 6.5-6 9-5.5 6.5-5 6-2 5.5-5 3-5.5 5.5-6Z" fill="white" stroke="none" />
      </g>
    </g>
  );
}
// Die Ankerkoordinaten kommen für jeden Slot aus dem gemeinsamen Katalog.
const svgAccessories: { [S in MiiSlot]: Record<AccessoryId<S>, SvgPart> } = {
  hat: {
    cap: (color, secondary) => (
      <>
        <path d="M-36 11Q-36-14-2-15 27-16 32 8L20 16Z" fill={color} />
        <path d="M-35 11Q-5 4 23 10 54 8 42 18 17 25-35 14Z" fill={secondary} />
        <path d="M-22 1Q-16-8-7-9" stroke={gloss} fill="none" opacity=".55" />
      </>
    ),
    beanie: (color) => (
      <>
        <circle cy="-12" r="6" fill={color} />
        <path d="M-34 11Q-32-14 0-14 29-14 35 11Z" fill={color} />
        <rect x="-36" y="6" width="72" height="13" rx="6" fill={color} />
        <path d="M-24 10v5m8-5v5m8-5v5m8-5v5m8-5v5m8-5v5m8-5v5" opacity=".3" strokeWidth="1.6" />
      </>
    ),
    "top-hat": (color, secondary) => (
      <>
        <ellipse cy="10" rx="40" ry="7" fill={color} />
        <path d="M-22 10-24-18Q0-24 24-18L22 10Q0 15-22 10Z" fill={color} />
        <path d="M-22.5 1Q0 6 22.5 1L22 10Q0 15-22 10Z" fill={secondary} />
        <path d="M-17-15V-3" stroke={gloss} opacity=".4" />
      </>
    ),
    crown: (color, secondary) => (
      <>
        <path d="M-27 13-31-16-14-3 0-20 14-3 31-16 27 13Q0 19-27 13Z" fill={color} />
        <g fill={secondary} strokeWidth="1.3">
          <circle cy="6" r="4.5" /><circle cx="-16" cy="7" r="3" /><circle cx="16" cy="7" r="3" />
        </g>
      </>
    ),
    headband: (color, secondary) => (
      <>
        <path d="M-37 13Q0-1 37 13L36 23Q0 10-36 23Z" fill={color} />
        <path d="M-35 18Q0 5 35 18" fill="none" stroke={secondary} strokeWidth="2.6" />
        <path d="M35 17 47 11 44 20 49 29 36 23Z" fill={color} />
      </>
    ),
    headphones: (color, secondary) => (
      <>
        <path d="M-38 30Q-42-17 0-17T38 30" fill="none" strokeWidth="9" />
        <path d="M-38 30Q-42-17 0-17T38 30" fill="none" stroke={color} strokeWidth="5" />
        {[-45, 31].map((x) => (
          <rect key={x} x={x} y="20" width="14" height="26" rx="6" fill={color} />
        ))}
        <path d="M-36 25v16M36 25v16" stroke={secondary} strokeWidth="5" />
      </>
    ),
    cowboy: (color, secondary) => (
      <>
        <path d="M-48 3Q-42 22 0 17 42 22 48 3 42 0 33 8 0 4-33 8-42 0-48 3Z" fill={color} />
        <path d="M-23 9Q-27-19-10-17 0-10 10-17 27-19 23 9Q0 14-23 9Z" fill={color} />
        <path d="M-23.5 2Q0 7 23.5 2L23 9Q0 14-23 9Z" fill={secondary} />
      </>
    ),
    durag: (color) => (
      <>
        <path d="M37 17 47 24 43.5 28 36 22ZM36 18 44 33 38.5 34 34 22Z" fill={color} strokeWidth="1.8" />
        <ellipse cx="37" cy="18.5" rx="4.2" ry="4.8" fill={color} />
        <path d="M-37 27C-41-2-24-10 0-10S41-2 37 27L33.5 28Q29 11.5 0 11-29 11.5-33.5 28Z" fill={color} />
        {/* Seidiger Glanz, Stirnband und Mittelnaht */}
        <g fill="none">
          <path d="M-28 6Q-24-4-12-6.4M11-6.6Q17-5.6 21-3" stroke={gloss} strokeWidth="2.8" opacity=".5" />
          <path d="M-35.4 21Q-30 5.4 0 4.8T35.4 21" stroke={gloss} strokeWidth="1.1" opacity=".5" />
          <path d="M0-9V4.4" stroke={gloss} strokeWidth="1.2" strokeDasharray="2 1.8" opacity=".7" />
        </g>
      </>
    ),
  },
  eyewear: {
    "round-glasses": (color) => (
      <g fill="none" stroke={color} strokeWidth="3.6">
        <circle cx="-16" r="11.5" /><circle cx="16" r="11.5" />
        <path d={glassesBridge} />
      </g>
    ),
    "square-glasses": (color) => (
      <g fill="none" stroke={color} strokeWidth="3.6">
        <rect x="-28" y="-10" width="23" height="20" rx="5" />
        <rect x="5" y="-10" width="23" height="20" rx="5" />
        <path d={glassesBridge} />
      </g>
    ),
    "heart-glasses": (color) => (
      <g stroke={color} strokeWidth="3.6" fill="none">
        <path d={heartLens} transform="translate(-16 2)" />
        <path d={heartLens} transform="translate(16 2)" />
        <path d={glassesBridge} />
      </g>
    ),
    sunglasses: (color) => (
      <g stroke={color} strokeWidth="3">
        <path d="M-30-8H-4V0Q-6 12-17 12T-30 0ZM4-8H30V0Q28 12 17 12T4 0Z" fill="#221c36" />
        <path d="M-5-6H5M-29-6l-5-2m63 2 5-2" fill="none" />
        <path d="M-24-3-19-4M10-3l5-1" stroke="#fff" strokeWidth="2.4" opacity=".75" />
      </g>
    ),
    monocle: (color) => (
      <g fill="none" stroke={color}>
        <circle cx="16" r="12.5" strokeWidth="3.6" />
        <path d="M27 6Q36 19 27 34" strokeWidth="1.8" strokeDasharray="2 2.6" />
      </g>
    ),
  },
  neck: {
    "bow-tie": (color) => (
      <g transform="translate(0 11)" fill={color}>
        <path d="M-2 0-12-5Q-16-6-16 0V5Q-16 9-12 8L-2 4H2L12 8Q16 9 16 5V0Q16-6 12-5L2 0Z" />
        <rect x="-3.5" y="-1.5" width="7" height="7" rx="2.5" />
      </g>
    ),
    scarf: (color, secondary) => (
      <>
        <path d="M5 13 19 11 25 42 11 45Z" fill={color} />
        <path d="M10 31 23 29M12 38 24 36" stroke={secondary} strokeWidth="3" />
        <path d="M-22 1Q0 13 22 1L25 11Q0 27-25 11Z" fill={color} />
      </>
    ),
    chain: (color) => (
      <>
        <path d="M-17 6Q-13 26 0 27 13 26 17 6" fill="none" strokeWidth="6" />
        <path d="M-17 6Q-13 26 0 27 13 26 17 6" fill="none" stroke={color} strokeWidth="3.4" />
        <circle cy="31" r="6" fill={color} />
      </>
    ),
    bandana: (color, secondary) => (
      <>
        <path d="M-21 3Q0 13 21 3L0 33Z" fill={color} />
        <path d="M-9 14h.1M9 14h.1M0 22h.1" stroke={secondary} strokeWidth="4" />
      </>
    ),
    icedDollarChain: (color, _, __, portrait) => <IcedChain color={color} portrait={portrait} />,
    dogCollar: (color) => (
      <>
        <path d="M-12.6 1.5Q0 9.5 12.6 1.5L14 9.5Q0 19-14 9.5Z" fill={color} />
        <path d="M-12.4 3.6Q0 11.4 12.4 3.6" fill="none" stroke={gloss} strokeWidth="1" opacity=".35" />
        {[[-10.6, 7.6], [-6.2, 10], [6.2, 10], [10.6, 7.6]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.7" fill={metal} strokeWidth=".9" />
        ))}
        {/* D-Ring mit Marke */}
        <path d="M-4.4 11.6H4.4V13.4A4.4 4.6 0 0 1-4.4 13.4Z" fill="none" strokeWidth="4" />
        <path d="M-4.4 11.6H4.4V13.4A4.4 4.6 0 0 1-4.4 13.4Z" fill="none" stroke={metal} strokeWidth="1.9" />
        <circle cy="23.4" r="4.6" fill={metal} strokeWidth="1.5" />
        <path d="M-1.8 22.8H1.8M-1.2 25H1.2" stroke={metalShade} strokeWidth="1" />
      </>
    ),
  },
  back: {
    backpack: (color, secondary) => (
      <>
        <path d="M-34 7Q-34-10-18-10H18Q34-10 34 7L42 25Q44 36 32 38H-32Q-44 36-42 25Z" fill={color} />
        <path d="M-41 24H-30V34H-36Q-42 33-41 24ZM41 24H30V34H36Q42 33 41 24Z" fill={secondary} />
      </>
    ),
    cape: (color, secondary) => (
      <>
        <path d="M-24-11H24L46 54Q0 70-46 54Z" fill={color} />
        <path d="M-25-4-39 51M25-4 39 51" stroke={secondary} strokeWidth="5" />
      </>
    ),
    wings: (color, secondary) => (
      <>
        {[1, -1].map((s) => (
          <g key={s} transform={`scale(${s} 1)`}>
            <path d="M12-4Q30-34 49-30 46-18 49-14 42-8 46 0 38 3 39 12 28 12 24 20 16 18 12 10Z" fill={color} />
            <path d="M20-4Q32-18 44-24M22 4Q32-2 41-6" stroke={secondary} fill="none" strokeWidth="2.6" />
          </g>
        ))}
      </>
    ),
    guitar: (color, secondary) => (
      <>
        <path d="M-12 10 42-44" strokeWidth="10" />
        <path d="M-12 10 42-44" stroke={secondary} strokeWidth="6" />
        <path d="M37-44 44-51 50-45 43-38Z" fill={secondary} />
        <circle cx="-15" cy="11" r="13" fill={color} />
        <circle cx="-29" cy="27" r="19" fill={color} />
        <circle cx="-24" cy="21" r="6" fill={secondary} />
      </>
    ),
    sword: (color, secondary) => (
      <>
        <path d="M-44 46 24-20" strokeWidth="11" />
        <path d="M-44 46 24-20" stroke={color} strokeWidth="7" />
        <path d="M24-20 40-36" strokeWidth="9" />
        <path d="M24-20 40-36" stroke={secondary} strokeWidth="5" />
        <path d="M15-29 33-11" strokeWidth="9" />
        <path d="M15-29 33-11" stroke={secondary} strokeWidth="5" />
        <circle cx="42" cy="-38" r="5" fill={secondary} />
      </>
    ),
  },
  faceExtra: {
    "star-sticker": () => <RainbowStar radius={6.7} />,
    plaster: (color) => (
      <g transform="rotate(-24)" strokeWidth="1.5">
        <rect x="-10" y="-4.5" width="20" height="9" rx="4.5" fill={color} />
        <rect x="-4" y="-4.5" width="8" height="9" fill="#e8ab8c" />
      </g>
    ),
    // Am Ohr-Anker: beide Seiten von der Kopfmitte aus.
    earrings: (color, _, scale) => (
      <>
        {[-36, 36].map((x) => (
          <g key={x} transform={`translate(${x} 13) scale(${scale})`} fill="none">
            <circle r="5.5" strokeWidth="5" />
            <circle r="5.5" stroke={color} strokeWidth="2.8" />
          </g>
        ))}
      </>
    ),
    ballGag: (color) => (
      <g stroke="none">
        <path d="M-34-9Q0 4 34-9V-5Q0 9-34-5Z" fill="#16141c" />
        {[-9, 9].map((x) => <circle key={x} cx={x} cy="-.9" r="1" fill="#c3c5d6" />)}
        <circle r="7" fill={color} stroke="#16141c" strokeWidth="1.4" />
        <path d="M-6 0Q0 8 6 0A6 6 0 0 1-6 0" fill="#000" opacity=".26" />
        <ellipse cx="-2.5" cy="-3" rx="2.1" ry="1.2" fill="white" transform="rotate(-32 -2.5 -3)" />
      </g>
    ),
    // Sitzt anstelle des Mundes: Lippen, Stiel und Bonbon.
    lollipop: (color, secondary) => (
      <>
        <ellipse rx="4.5" ry="3.5" fill="#8e3b4c" />
        <path d="M0 0 11 8" strokeWidth="5" />
        <path d="M0 0 11 8" stroke={secondary} strokeWidth="2.4" />
        <circle cx="15" cy="11" r="7.5" fill={color} />
        <path d="M15 11q3 0 2-3t-5-1q-2 4 1 7t8 0" fill="none" stroke={secondary} strokeWidth="1.8" />
      </>
    ),
  },
  // Um den Griff bei (0, 0); den Daumen legt MiiDrawing darüber.
  hand: {
    hennessy: () => (
      <g transform="rotate(12)" strokeWidth="1.2">
        <path d="M-3-13H3V5C3 10 10 9 10 17V26Q10 29 7 29H-7Q-10 29-10 26V17C-10 9-3 10-3 5Z" fill="#692607" />
        <path d="M-8 25V16Q-8 11-2 10H2Q8 11 8 16V25Z" fill="#bc530c" stroke="none" />
        <rect x="-3.6" y="-16" width="7.2" height="7" rx="1" fill="#e6a438" />
        <path d="M-3-14H3M-3-6H3M-7 27H7" stroke="#ffe590" />
        <path d="M-1.5-9V6Q-1.5 9-6 11" fill="none" stroke="#fff5c3" opacity=".7" />
        <g transform="translate(0 18) rotate(-12)" stroke="#d89a2e">
          <path d="M-9-5Q0-9 9-5V3Q8 6 0 8-8 6-9 3Z" fill="#fff1cd" strokeWidth=".8" />
          <path d="M-2-5 0-4 2-5V-3L0-1-2-3Z" fill="#8b3020" strokeWidth=".55" />
          <path d="M-6-3Q-3-3-2-1M6-3Q3-3 2-1M-4 4H4" fill="none" strokeWidth=".55" />
          <text y="2.4" textAnchor="middle" textLength="16" lengthAdjust="spacingAndGlyphs" fontFamily="serif" fontSize="3.4" fontWeight="bold" stroke="none" fill="#391909">HENNESSY</text>
        </g>
      </g>
    ),
    blackDildo: () => (
      <g transform="rotate(-23)" fill="#15141c" stroke="#090910" strokeWidth="1.3">
        <rect x="-4.5" y="-25" width="9" height="34" rx="4.5" />
        <path d="M-5-17C-6-29 6-29 5-17Q0-15-5-17Z" />
        <rect x="-7" y="6" width="14" height="4" rx="2" />
        <path d="M-2.6-20Q-2.4-23 0-23M-2.6-14V-6M-4 7.5H0" stroke="white" opacity=".86" fill="none" />
      </g>
    ),
    mic: (color, secondary) => (
      <>
        <path d="M2 10-5-12" strokeWidth="9" />
        <path d="M2 10-5-12" stroke={color} strokeWidth="5.5" />
        <circle cx="-7" cy="-19" r="8.5" fill={secondary} />
        <path d="M-13-21-6-13M-10-25-2-17" strokeWidth="1.2" opacity=".45" />
      </>
    ),
    wand: (color, secondary) => (
      <>
        <path d="M3 9-9-24" strokeWidth="6.5" />
        <path d="M3 9-9-24" stroke={color} strokeWidth="3.4" />
        <path d={star} transform="translate(-11 -30) scale(1.2)" fill={secondary} strokeWidth="1.4" />
      </>
    ),
    mug: (color, secondary) => (
      <>
        <path d="M-2-7Q8-7 8-1T-2 5" fill="none" strokeWidth="6" />
        <path d="M-2-7Q8-7 8-1T-2 5" fill="none" stroke={color} strokeWidth="3" />
        <path d="M-18-12H-1V5Q-1 10-6 10H-13Q-18 10-18 5Z" fill={color} />
        <path d="M-18-7H-1" stroke={secondary} strokeWidth="3.4" />
      </>
    ),
  },
  // Um die Taille bei (0, 0). MiiDrawing passt Höhe und Breite an das Outfit an.
  belt: {
    lvBelt: () => <LvBelt />,
    classicBelt: (color) => (
      <>
        <path d="M-20-3.6Q0 3.2 20-3.6V3.4Q0 10.2-20 3.4Z" fill={color} />
        <path d="M-19-1.4Q0 5.2 19-1.4" fill="none" stroke={gloss} strokeWidth="1" opacity=".4" />
        <path d="M-13.6-2.2V5.2M13.6-2.2V5.2" strokeWidth="3" />
        <path d="M-13.6-2.2V5.2M13.6-2.2V5.2" stroke={color} strokeWidth="1.2" />
        <rect x="-5" y="-1.2" width="10" height="9" rx="2.2" fill={color} strokeWidth="4.2" />
        <rect x="-5" y="-1.2" width="10" height="9" rx="2.2" fill="none" stroke="#ffd36b" strokeWidth="2.2" />
        <path d="M-4.4 3.3H2.4" stroke="#ffd36b" strokeWidth="1.8" />
      </>
    ),
  },
};

// Was ein Hut hinter Kopf und Rumpf fallen lässt.
const hatBacks: Partial<Record<AccessoryId<"hat">, SvgPart>> = {
  durag: (color) => (
    <>
      <path d="M-33 26Q-37 50-42 75-22 84 0 80 22 84 42 75 37 50 33 26Z" fill={color} />
      <path d="M-31 47-35 74M31 47 35 74" fill="none" stroke={gloss} strokeWidth="1.6" opacity=".35" />
    </>
  ),
};

// Vorderseite von Rückenteilen: Träger und Verschlüsse auf dem Rumpf.
const strap = (color: string) => <path d="M66 89Q53 108 36 127" fill="none" stroke={color} strokeWidth="4.5" />;
const backFronts: Record<AccessoryId<"back">, SvgPart> = {
  backpack: (color) => <path d="M34 90Q39 98 37 113M66 90Q61 98 63 113" fill="none" stroke={color} strokeWidth="4" />,
  cape: (_, secondary) => (
    <>
      <path d="M36 89Q50 96 64 89" fill="none" stroke={secondary} strokeWidth="2.6" />
      <circle cx="35" cy="89" r="4" fill={secondary} /><circle cx="65" cy="89" r="4" fill={secondary} />
    </>
  ),
  wings: () => null,
  guitar: (_, secondary) => strap(secondary),
  sword: (_, secondary) => strap(secondary),
};

function colorsOf<S extends MiiSlot>(mii: MiiConfig, slot: S) {
  const part = mii.accessories[slot];
  if (part === "none") return null;
  const item = accessoryItem(slot, part.id);
  if (!item) return null;
  return {
    id: part.id,
    item,
    color: fabricColor(part.color ?? item.color ?? "navy"),
    secondary: fabricColor(part.secondaryColor ?? item.secondaryColor ?? "cream"),
  };
}

function Accessory<S extends MiiSlot>({ mii, slot, y: up = 0, scale = 1, portrait }: {
  mii: MiiConfig; slot: S; y?: number; scale?: number; portrait?: boolean;
}) {
  const worn = colorsOf(mii, slot);
  if (!worn) return null;
  const anchor = worn.item.anchor ?? miiSlots[slot].anchor;
  // Das Ohrenpaar wird von der Kopfmitte aus gezeichnet und wächst deshalb je Ohr.
  const pair = anchor === "ears";
  const [x, y] = pair ? [50, miiAnchors.ears[1]] : miiAnchors[anchor];
  const [dx, dy] = worn.item.offset ?? [0, 0];
  const draw: SvgPart = svgAccessories[slot][worn.id];
  return (
    <g transform={`translate(${x + dx} ${y + dy - up})${pair || scale === 1 ? "" : ` scale(${scale})`}`}>
      {draw(worn.color, worn.secondary, scale, portrait)}
    </g>
  );
}

export function MiiDrawing({ mii, full = false, side = false, options }: {
  mii: MiiConfig; full?: boolean; side?: boolean; options?: Appearance;
}) {
  const { accessories, places, layout, flattenHair: flatten, hairWrapped, width, collarCovered, backTaken, mouthCovered } = appearance(mii, options);
  // Mehrere Figuren stehen auf derselben Seite, jede braucht eigene Namen für Beschnitt und Muster.
  const id = "mii" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const skin = skinColor(mii);
  const hairColor = miiPalettes.hair.find((color) => color.id === mii.hairColor)?.hex ?? miiPalettes.hair[0].hex;
  const iris = miiPalettes.eyes.find((color) => color.id === mii.eyes.color)?.hex ?? miiPalettes.eyes[0].hex;
  const { outfit } = mii;
  const primary = fabricColor(outfit.outfitPrimary);
  const clothes = outfits[outfit.outfitStyle];
  const haircut = hair[mii.hairStyle];
  // Strähnen sind ein Wellenmuster in der Haarfarbe, so bekommt sie jede Frisur.
  const hairFill = mii.streaks ? `url(#${id}-streaks)` : hairColor;
  const behind = backTaken ? haircut?.split ?? haircut?.back : haircut?.back;
  const mouth = mouthPaths[mii.mouth];
  const back = colorsOf(mii, "back");
  const hat = colorsOf(mii, "hat");
  const hatBack = hat && hatBacks[hat.id];
  const [waistY, waistHalf] = clothes.waist ?? waistline;
  const extra = colorsOf(mii, "faceExtra");
  const onEars = extra?.item.anchor === "ears";
  const beardAt = 68 - layout.mouth.y;
  const extraAt = { y: layout.faceExtra.y - (places.faceExtra === "low" ? 5 : 0), scale: layout.faceExtra.scale };
  return (
    <g stroke={ink} strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
      {full && <ellipse cx="50" cy="167" rx="33" ry="5" fill={ink} opacity=".13" stroke="none" />}
      {mii.streaks && haircut && (
        <pattern id={`${id}-streaks`} patternUnits="userSpaceOnUse" width="21" height="30">
          <rect width="21" height="30" fill={hairColor} stroke="none" />
          <path d="M4 0Q7.5 7.5 4 15T4 30" fill="none" stroke={streakTone(mii)} strokeWidth="3" />
          <path d="M14 0Q17 7.5 14 15T14 30" fill="none" stroke={streakTone(mii)} strokeWidth="1.2" />
        </pattern>
      )}
      <Accessory mii={mii} slot="back" />
      {hat && hatBack && <g transform={`translate(${miiAnchors.headTop.join(" ")})`}>{hatBack(hat.color, hat.secondary, 1)}</g>}
      {behind && <path d={behind} fill={hairFill} />}
      {haircut?.behind?.(hairFill)}
      {full && (
        <g>
          <path d="M32 126H68L70 153H54L50 140 46 153H30Z" fill={fabricColor(outfit.pantsColor)} />
          <path d="M31 151H46L47 162Q47 165 44 165H24Q21 164 22 159 24 154 31 151ZM69 151H54L53 162Q53 165 56 165H76Q79 164 78 159 76 154 69 151Z" fill={fabricColor(outfit.shoeColor)} />
          <path d="M25 160h17m16 0h17" opacity=".18" />
        </g>
      )}
      <g transform={`translate(${50 - 50 * width} 0) scale(${width} 1)`}>
        <path d="M32 87Q23 88 20 99L15 124Q15 132 22 132 28 131 29 124L38 102Z" fill={skin} />
        <path d="M68 87Q77 88 80 99L85 124Q85 132 78 132 72 131 71 124L62 102Z" fill={skin} />
        {!clothes.bare && <path d={clothes.long
          ? "M34 87Q21 85 19 101L16 119 28 122 39 101ZM66 87Q79 85 81 101L84 119 72 122 61 101Z"
          : "M34 87Q22 86 18 104L31 110 40 98ZM66 87Q78 86 82 104L69 110 60 98Z"} fill={primary} />}
        {clothes.cuffs && <path d="M17 117 28 120M83 117 72 120" stroke={fabricColor(outfit.outfitSecondary)} strokeWidth="5" />}
        <Shirt mii={mii} pattern={full} collar={!collarCovered} />
        {full && (
          <g transform={`translate(50 ${waistY - miiAnchors.waist[1]}) scale(${waistHalf / waistline[1]} 1) translate(-50 0)`}>
            <Accessory mii={mii} slot="belt" />
          </g>
        )}
        {back && backFronts[back.id](back.color, back.secondary, 1)}
        {/* Nur die Ganzkörperfigur hat Hände, das Porträt zeigt kein Stück. */}
        {full && accessories.hand !== "none" && (
          <>
            <Accessory mii={mii} slot="hand" />
            <ellipse cx="23" cy="126" rx="5.5" ry="4" fill={skin} />
          </>
        )}
      </g>
      <Accessory mii={mii} slot="neck" portrait={!full} />
      <ellipse cx="15" cy="56" rx="7" ry="9" fill={skin} />
      <ellipse cx="85" cy="56" rx="7" ry="9" fill={skin} />
      <path d={headPaths[mii.headShape]} fill={skin} />
      <g transform={side ? "translate(5 0)" : undefined}>
        <g className="face-turn">
          {[-1, 1].map((s) => (
            <g key={s}>
              <path d={eyebrowPaths[mii.brows]} transform={`translate(${50 + s * layout.eyes.x} ${38 - layout.brows.y}) scale(${layout.brows.scale})`}
                fill="none" strokeWidth={mii.brows === "bold" ? 3.4 : 2.3} />
              {mii.blush && <ellipse cx={50 + s * 22} cy="63" rx="6.8" ry="3.8" stroke="none" fill="#ed747c" opacity=".6" />}
              {mii.freckles && <path d="M-4 10h.2M0 12h.2M4 10h.2" transform={`translate(${50 + s * 16} 52)`} strokeWidth="2" opacity=".5" />}
              <g transform={`translate(${50 + s * layout.eyes.x} ${52 - layout.eyes.y}) scale(${layout.eyes.scale})`}>
                {eyeStyles[mii.eyes.style]({ iris, id: `${id}eye${s < 0 ? "a" : "b"}`, side: s })}
              </g>
            </g>
          ))}
          <g transform={`translate(50 ${beardAt})`}>
            {facialHair[mii.facialHair]({ color: hairColor, skin, head: headPaths[mii.headShape], at: beardAt, lips: layout.mouth.scale, id })}
          </g>
          <path d={nosePaths[mii.nose]} transform={`translate(50 ${60 - layout.nose.y}) scale(${layout.nose.scale})`} fill="none" opacity=".68" />
          {!mouthCovered && (
            <path d={mouth.d} transform={`translate(50 ${69 - layout.mouth.y}) scale(${layout.mouth.scale})`} fill={mouth.fill ?? "none"} />
          )}
          {!onEars && <Accessory mii={mii} slot="faceExtra" {...extraAt} />}
          <Accessory mii={mii} slot="eyewear" {...layout.eyewear} />
        </g>
      </g>
      {haircut?.shaved && !hairWrapped && <path d={haircut.shaved} fill={hairColor} fillOpacity=".45" stroke="none" />}
      {haircut && !hairWrapped && <path d={flatten ? haircut.flat ?? haircut.front : haircut.front} fill={hairFill} />}
      {haircut?.shine && !flatten && <path d={haircut.shine} stroke={gloss} fill="none" opacity=".32" />}
      {!flatten && haircut?.top?.(hairFill, skin)}
      {haircut?.extra?.(hairFill)}
      {onEars && <Accessory mii={mii} slot="faceExtra" {...extraAt} />}
      <Accessory mii={mii} slot="hat" />
    </g>
  );
}
