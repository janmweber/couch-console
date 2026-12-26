import { appearance, type Appearance } from "./appearance.ts";
import type { ReactNode } from "react";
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
const stubbleDots = "M-23 1h.1M-18 8h.1M-12 12h.1M-5 15h.1M2 16h.1M9 14h.1M16 10h.1M22 3h.1M-26-6h.1M26-5h.1" +
  "M-20 0h.1M-13 6h.1M13 6h.1M20-1h.1M-6 10h.1M6 10h.1M0 11h.1M-9 2h.1M9 2h.1";
// Ursprung in der Mitte zwischen Nase und Kinn.
const facialHair: Record<FeatureId<"facialHair">, (color: string) => ReactNode> = {
  none: () => null,
  stubble: (color) => <path d={stubbleDots} stroke={color} strokeWidth="1.9" fill="none" opacity=".75" />,
  mustache: (color) => <path d={mustache} transform="translate(0 -3) scale(.8)" fill={color} strokeWidth="1.5" />,
  goatee: (color) => (
    <g fill={color} strokeWidth="1.5">
      <path d={mustache} transform="translate(0 -3) scale(.66)" />
      <path d="M-10 9Q0 14 10 9 11 19 0 22-11 19-10 9Z" />
    </g>
  ),
  beard: (color) => (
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
  extra?: (color: string) => ReactNode;
};
const braid = (x: number) => [58, 66, 74, 82].map((y, i) => (
  <ellipse key={y} cx={x + (i % 2 ? 1.4 : -1.4)} cy={y} rx={7 - i * 0.6} ry="5.6" />
));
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
};

type OutfitColors = { primary: string; secondary: string; pants: string; collar: boolean };
type OutfitPart = {
  draw: (colors: OutfitColors) => ReactNode;
  motif: readonly [x: number, y: number, scale: number];
  print?: "primary"; // Motivfarbe, sonst der Akzent
  long?: boolean; // lange Ärmel
  cuffs?: boolean;
};
const outfits: Record<FeatureId<"outfitStyle">, OutfitPart> = {
  tee: {
    motif: [50, 108, 1],
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M37 84Q50 79 63 84L70 96 69 129Q50 136 31 129L30 96Z" fill={primary} />
        {collar && <path d="M40 84Q50 93 60 84" fill="none" stroke={secondary} strokeWidth="4" />}
      </>
    ),
  },
  hoodie: {
    motif: [50, 108, 1],
    long: true,
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M30 90Q27 76 50 78 73 76 70 90" fill={secondary} />
        <path d="M35 85Q50 90 65 85L71 98 71 131Q50 137 29 131L29 98Z" fill={primary} />
        {collar && <path d="M43 89v10m14-10v10" stroke={secondary} fill="none" />}
        <path d="M41 119H59L63 126H37Z" stroke={secondary} fill="none" />
      </>
    ),
  },
  shirt: {
    motif: [62, 107, 0.6],
    long: true,
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M37 84Q50 80 63 84L71 98 70 129Q50 136 30 129L29 98Z" fill={primary} />
        <path d="M46 90H54L52 97 57 119 50 127 43 119 48 97Z" fill={secondary} />
        {collar && <path d="M40 83 50 91 43 99 36 86ZM60 83 50 91 57 99 64 86Z" fill={white} />}
      </>
    ),
  },
  jacket: {
    motif: [50, 108, 0.68],
    print: "primary",
    long: true,
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M36 84Q50 80 64 84L72 98 71 131Q50 137 29 131L28 98Z" fill={primary} />
        <path d="M39 84Q50 89 61 84L59 133Q50 135 41 133Z" fill={secondary} />
        {collar && <path d="M39 83 29 98 41 101 46 89ZM61 83 71 98 59 101 54 89Z" fill={primary} />}
        <path d="M33 117h6M61 117h6" opacity=".55" />
      </>
    ),
  },
  dress: {
    motif: [50, 99, 0.75],
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M37 84Q50 80 63 84L69 98 64 111 80 141Q50 152 20 141L36 111 31 98Z" fill={primary} />
        <path d="M35 109H65L67 116H33Z" fill={secondary} />
        <path d="M24 139Q50 149 76 139" fill="none" stroke={secondary} strokeWidth="4" />
        {collar && <path d="M40 84Q50 93 60 84" fill="none" stroke={secondary} strokeWidth="4" />}
      </>
    ),
  },
  jersey: {
    motif: [50, 110, 1.15],
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M36 84Q50 80 64 84L71 96 69 130Q50 135 31 130L29 96Z" fill={primary} />
        <path d="M33 95 35 128M67 95 65 128" stroke={secondary} strokeWidth="5" />
        {collar && <path d="M39 83 50 95 61 83" fill="none" stroke={secondary} strokeWidth="5" />}
      </>
    ),
  },
  overalls: {
    motif: [50, 113, 0.75],
    draw: ({ primary, secondary, pants, collar }) => (
      <>
        <path d="M37 84Q50 79 63 84L70 96 69 129Q50 136 31 129L30 96Z" fill={primary} />
        <path d="M38 100H62V114L69 115V130Q50 136 31 130V115L38 114Z" fill={pants} />
        <path d={collar ? "M39 84 41 101M61 84 59 101" : "M39 90 41 101M61 90 59 101"} stroke={pants} strokeWidth="6" />
        <circle cx="42" cy="102" r="2.6" fill={secondary} strokeWidth="1.2" />
        <circle cx="58" cy="102" r="2.6" fill={secondary} strokeWidth="1.2" />
      </>
    ),
  },
  sweater: {
    motif: [50, 108, 1],
    long: true,
    cuffs: true,
    draw: ({ primary, secondary, collar }) => (
      <>
        <path d="M35 84Q50 80 65 84L72 98 71 131H29L28 98Z" fill={primary} />
        <path d="M31 128H69" stroke={secondary} strokeWidth="6" />
        {collar && <path d="M39 83Q50 93 61 83" fill="none" stroke={secondary} strokeWidth="6" />}
      </>
    ),
  },
};

const chestPatterns: Record<FeatureId<"chestPattern">, (color: string) => ReactNode> = {
  plain: () => null,
  stripes: (color) => <path d="M-13-5H13M-13 4H13" stroke={color} strokeWidth="4" />,
  star: (color) => <path d={star} fill={color} stroke="none" transform="scale(1.25)" />,
  bolt: (color) => <path d="M2-12-8 3H-1L-4 13 9-4H1L6-12Z" fill={color} stroke="none" />,
  heart: (color) => <path d="M0 10C-18-3-7-15 0-5 7-15 18-3 0 10Z" fill={color} stroke="none" />,
  number: (color) => <path d="M-7-9H8L-2 11" stroke={color} strokeWidth="5" fill="none" />,
};

export function Shirt({ mii, pattern = true, collar = true }: { mii: MiiConfig; pattern?: boolean; collar?: boolean }) {
  const { outfit } = mii;
  const part = outfits[outfit.outfitStyle];
  const primary = fabricColor(outfit.outfitPrimary), secondary = fabricColor(outfit.outfitSecondary);
  const [x, y, scale] = part.motif;
  return (
    <>
      {part.draw({ primary, secondary, pants: fabricColor(outfit.pantsColor), collar })}
      {pattern && (
        <g transform={`translate(${x} ${collar ? y : y + 5}) scale(${scale})`}>
          {chestPatterns[outfit.chestPattern ?? defaultMii.outfit.chestPattern](part.print ? primary : secondary)}
        </g>
      )}
    </>
  );
}

type EyeProps = { iris: string };
function Shine({ iris }: EyeProps) {
  return (
    <g className="eyes" stroke="none">
      <ellipse cx="1" cy="0" rx="4.3" ry="5.6" fill={iris} />
      <ellipse cx="1.5" cy="0.5" rx="2.8" ry="4" fill={black} />
      <circle cx="2.6" cy="-2.4" r="1.5" fill="#fff" />
    </g>
  );
}

const eyeStyles: Record<FeatureId<"eyeStyle">, (props: EyeProps) => ReactNode> = {
  dot: () => (
    <g className="eyes" stroke="none">
      <ellipse rx="3.8" ry="5.2" fill={black} />
      <circle cx="1.3" cy="-2" r="1.4" fill="#fff" />
    </g>
  ),
  round: (props) => <><ellipse rx="8" ry="9" fill="#fff" strokeWidth="1.6" /><Shine {...props} /></>,
  almond: (props) => <><path d="M-9 1Q-2-11 9-2 2 9-9 1Z" fill="#fff" strokeWidth="1.6" /><Shine {...props} /></>,
  happy: () => <path d="M-7 1Q0-8 7 1" strokeWidth="2.8" fill="none" />,
};

const heartLens = "M0 10C-20-2-9-17 0-6 9-17 20-2 0 10Z";
const glassesBridge = "M-5-1Q0-4 5-1M-28-1l-6-4m62 4 6-4";

type SvgPart = (color: string, secondary: string) => ReactNode;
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
    "star-sticker": (color) => <path d={star} transform="scale(.68)" fill={color} strokeWidth="1.7" />,
    plaster: (color) => (
      <g transform="rotate(-24)" strokeWidth="1.5">
        <rect x="-10" y="-4.5" width="20" height="9" rx="4.5" fill={color} />
        <rect x="-4" y="-4.5" width="8" height="9" fill="#e8ab8c" />
      </g>
    ),
    // Am Ohr-Anker: beide Seiten von der Kopfmitte aus.
    earrings: (color) => (
      <>
        {[-36, 36].map((x) => (
          <g key={x} transform={`translate(${x} 13)`} fill="none">
            <circle r="5.5" strokeWidth="5" />
            <circle r="5.5" stroke={color} strokeWidth="2.8" />
          </g>
        ))}
      </>
    ),
  },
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

function Accessory<S extends MiiSlot>({ mii, slot }: { mii: MiiConfig; slot: S }) {
  const worn = colorsOf(mii, slot);
  if (!worn) return null;
  const anchor = worn.item.anchor ?? miiSlots[slot].anchor;
  // Das Ohrenpaar wird von der Kopfmitte aus gezeichnet.
  const [x, y] = anchor === "ears" ? [50, miiAnchors.ears[1]] : miiAnchors[anchor];
  const [dx, dy] = worn.item.offset ?? [0, 0];
  const draw: SvgPart = svgAccessories[slot][worn.id];
  return <g transform={`translate(${x + dx} ${y + dy})`}>{draw(worn.color, worn.secondary)}</g>;
}

export function MiiDrawing({ mii: source, full = false, side = false, options }: {
  mii: MiiConfig; full?: boolean; side?: boolean; options?: Appearance;
}) {
  const { accessories, flattenHair: flatten, width, collarCovered, backTaken } = appearance(source, options);
  const mii = { ...source, accessories };
  const skin = miiPalettes.skin.find((color) => color.id === mii.skin)?.hex ?? miiPalettes.skin[3].hex;
  const hairColor = miiPalettes.hair.find((color) => color.id === mii.hairColor)?.hex ?? miiPalettes.hair[0].hex;
  const iris = miiPalettes.eyes.find((color) => color.id === mii.eyes.color)?.hex ?? miiPalettes.eyes[0].hex;
  const { outfit } = mii;
  const primary = fabricColor(outfit.outfitPrimary);
  const clothes = outfits[outfit.outfitStyle];
  const haircut = hair[mii.hairStyle];
  const behind = backTaken ? haircut?.split ?? haircut?.back : haircut?.back;
  const mouth = mouthPaths[mii.mouth];
  const back = colorsOf(mii, "back");
  const extra = colorsOf(mii, "faceExtra");
  const onEars = extra?.item.anchor === "ears";
  return (
    <g stroke={ink} strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
      {full && <ellipse cx="50" cy="167" rx="33" ry="5" fill={ink} opacity=".13" stroke="none" />}
      <Accessory mii={mii} slot="back" />
      {behind && <path d={behind} fill={hairColor} />}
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
        <path d={clothes.long
          ? "M34 87Q21 85 19 101L16 119 28 122 39 101ZM66 87Q79 85 81 101L84 119 72 122 61 101Z"
          : "M34 87Q22 86 18 104L31 110 40 98ZM66 87Q78 86 82 104L69 110 60 98Z"} fill={primary} />
        {clothes.cuffs && <path d="M17 117 28 120M83 117 72 120" stroke={fabricColor(outfit.outfitSecondary)} strokeWidth="5" />}
        <Shirt mii={mii} pattern={full} collar={!collarCovered} />
        {back && backFronts[back.id](back.color, back.secondary)}
      </g>
      <rect x="41" y="75" width="18" height="13" rx="5" fill={skin} />
      <Accessory mii={mii} slot="neck" />
      <ellipse cx="15" cy="56" rx="7" ry="9" fill={skin} />
      <ellipse cx="85" cy="56" rx="7" ry="9" fill={skin} />
      <path d={headPaths[mii.headShape]} fill={skin} />
      <path d="M22 64Q30 77 50 78 69 78 78 64 72 81 50 81 28 81 22 64Z" fill={ink} stroke="none" opacity=".09" />
      <g transform={side ? "translate(5 0)" : undefined}>
        <g className="face-turn">
          {[34, 66].map((x) => (
            <g key={x} transform={`translate(${x} 52)`}>
              <path d={eyebrowPaths[mii.brows]} transform="translate(0 -14)" fill="none" strokeWidth={mii.brows === "bold" ? 3.4 : 2.3} />
              {eyeStyles[mii.eyes.style]({ iris })}
              {mii.blush && <ellipse cx={x < 50 ? -6 : 6} cy="11" rx="6.8" ry="3.8" stroke="none" fill="#ed747c" opacity=".6" />}
              {mii.freckles && <path d="M-4 10h.2M0 12h.2M4 10h.2" strokeWidth="2" opacity=".5" />}
            </g>
          ))}
          <path d={nosePaths[mii.nose]} transform="translate(50 60)" fill="none" opacity=".68" />
          <path d={mouth.d} transform="translate(50 69)" fill={mouth.fill ?? "none"} />
          <g transform="translate(50 68)">{facialHair[mii.facialHair](hairColor)}</g>
          {!onEars && <Accessory mii={mii} slot="faceExtra" />}
          <Accessory mii={mii} slot="eyewear" />
        </g>
      </g>
      {haircut?.shaved && <path d={haircut.shaved} fill={hairColor} fillOpacity=".45" stroke="none" />}
      {haircut && <path d={flatten ? haircut.flat ?? haircut.front : haircut.front} fill={hairColor} />}
      {haircut?.shine && !flatten && <path d={haircut.shine} stroke={gloss} fill="none" opacity=".32" />}
      {haircut?.extra?.(hairColor)}
      {onEars && <Accessory mii={mii} slot="faceExtra" />}
      <Accessory mii={mii} slot="hat" />
    </g>
  );
}
