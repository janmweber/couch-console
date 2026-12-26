import { appearance, type Appearance } from "./appearance.ts";
import type { ReactNode } from "react";
import { defaultMii, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, miiAnchors, miiPalettes, miiSlots,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot,
} from "../../shared/miiCatalog.ts";

const ink = "#322439";
const black = "#24192c";
const star = "M0-8 2.4-2.7 8-2.4 3.8 1.5 5.2 7 0 4.2-5.2 7-3.8 1.5-8-2.4-2.4-2.7Z";
const gloss = "#fff8ef";

export function fabricColor(id: ColorId<"fabric">) {
  return miiPalettes.fabric.find((color) => color.id === id)?.hex ?? miiPalettes.fabric[0].hex;
}

type Shapes<K extends "headShape" | "brows" | "nose" | "mouth"> = Record<FeatureId<K>, string>;

const headPaths: Shapes<"headShape"> = {
  round: "M50 17C74 17 85 32 85 55 85 76 69 84 50 84 31 84 15 76 15 55 15 32 26 17 50 17Z",
  oval: "M50 15C72 15 82 32 82 55 82 75 68 87 50 87 32 87 18 75 18 55 18 32 28 15 50 15Z",
  square: "M50 19C73 19 84 29 84 50L83 67Q82 83 63 84H37Q18 83 17 67L16 50C16 29 27 19 50 19Z",
};
const eyebrowPaths: Shapes<"brows"> = {
  soft: "M-7 0Q0-5 7-1", straight: "M-7-1H7", bold: "M-7 0 0-5 7 0",
};
const nosePaths: Shapes<"nose"> = {
  round: "M-4 0Q0 5 4 0", dot: "M-1 0H1",
};
const mouthPaths: Shapes<"mouth"> = {
  smile: "M-8 0Q0 9 8 0", grin: "M-10-1Q0 1 10-1Q8 9 0 9T-10-1Z", neutral: "M-6 2Q0 1 6 2",
};
const facialHair: Record<FeatureId<"facialHair">, string | undefined> = {
  none: undefined,
  mustache: "M0 0Q-7-7-12 0L-17 1Q-9 8 0 3 9 8 17 1L12 0Q7-7 0 0Z",
};

type Hair = { front: string; flat?: string; back?: string; shine?: string };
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
};

type OutfitPart = (primary: string, secondary: string) => ReactNode;
const outfits: Record<FeatureId<"outfitStyle">, OutfitPart> = {
  tee: (primary, secondary) => (
    <>
      <path d="M37 84Q50 79 63 84L70 96 69 129Q50 136 31 129L30 96Z" fill={primary} />
      <path d="M40 84Q50 93 60 84" fill="none" stroke={secondary} strokeWidth="4" />
    </>
  ),
  hoodie: (primary, secondary) => (
    <>
      <path d="M30 90Q27 76 50 78 73 76 70 90" fill={secondary} />
      <path d="M35 85Q50 90 65 85L71 98 71 131Q50 137 29 131L29 98Z" fill={primary} />
      <path d="M43 89v10m14-10v10M41 119H59L63 126H37Z" stroke={secondary} fill="none" />
    </>
  ),
};
const chestPatterns: Record<FeatureId<"chestPattern">, (color: string) => ReactNode> = {
  plain: () => null,
  star: (color) => <path d={star} fill={color} stroke="none" transform="translate(50 108)" />,
  stripes: (color) => <path d="M38 104H62M38 111H62" stroke={color} strokeWidth="3" />,
};

export function Shirt({ mii, pattern = true }: { mii: MiiConfig; pattern?: boolean }) {
  const { outfit } = mii;
  const trim = fabricColor(outfit.outfitSecondary);
  return (
    <>
      {outfits[outfit.outfitStyle](fabricColor(outfit.outfitPrimary), trim)}
      {pattern && chestPatterns[outfit.chestPattern ?? defaultMii.outfit.chestPattern](trim)}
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
  round: (props) => <><ellipse rx="8" ry="9" fill="#fff" strokeWidth="1.6" /><Shine {...props} /></>,
  almond: (props) => <><path d="M-9 1Q-2-11 9-2 2 9-9 1Z" fill="#fff" strokeWidth="1.6" /><Shine {...props} /></>,
  happy: () => <path d="M-7 1Q0-8 7 1" strokeWidth="2.8" fill="none" />,
};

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
  },
  eyewear: {
    "round-glasses": (color) => (
      <g fill="none" stroke={color} strokeWidth="3.6">
        <circle cx="-16" r="11.5" /><circle cx="16" r="11.5" />
        <path d="M-5-1Q0-4 5-1M-28-1l-6-4m62 4 6-4" />
      </g>
    ),
    "square-glasses": (color) => (
      <g fill="none" stroke={color} strokeWidth="3.6">
        <rect x="-28" y="-10" width="23" height="20" rx="5" />
        <rect x="5" y="-10" width="23" height="20" rx="5" />
        <path d="M-5-1Q0-4 5-1M-28-1l-6-4m62 4 6-4" />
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
  },
  back: {
    backpack: (color, secondary) => (
      <>
        <path d="M-34 7Q-34-10-18-10H18Q34-10 34 7L42 25Q44 36 32 38H-32Q-44 36-42 25Z" fill={color} />
        <path d="M-41 24H-30V34H-36Q-42 33-41 24ZM41 24H30V34H36Q42 33 41 24Z" fill={secondary} />
      </>
    ),
  },
  faceExtra: {
    "star-sticker": (color) => <path d={star} transform="scale(.68)" fill={color} strokeWidth="1.7" />,
  },
};

function Accessory<S extends MiiSlot>({ mii, slot }: { mii: MiiConfig; slot: S }) {
  const part = mii.accessories[slot];
  if (part === "none") return null;
  const item = accessoryItem(slot, part.id);
  if (!item) return null;
  const [x, y] = miiAnchors[miiSlots[slot].anchor];
  const [dx, dy] = item.offset ?? [0, 0];
  const draw: SvgPart = svgAccessories[slot][part.id];
  return (
    <g transform={`translate(${x + dx} ${y + dy})`}>
      {draw(fabricColor(part.color ?? item.color ?? "navy"), fabricColor(part.secondaryColor ?? item.secondaryColor ?? "cream"))}
    </g>
  );
}

export function MiiDrawing({ mii: source, full = false, side = false, options }: {
  mii: MiiConfig; full?: boolean; side?: boolean; options?: Appearance;
}) {
  const { accessories, flattenHair: flatten, width } = appearance(source, options);
  const mii = { ...source, accessories };
  const skin = miiPalettes.skin.find((color) => color.id === mii.skin)?.hex ?? miiPalettes.skin[3].hex;
  const hairColor = miiPalettes.hair.find((color) => color.id === mii.hairColor)?.hex ?? miiPalettes.hair[0].hex;
  const iris = miiPalettes.eyes.find((color) => color.id === mii.eyes.color)?.hex ?? miiPalettes.eyes[0].hex;
  const { outfit } = mii;
  const primary = fabricColor(outfit.outfitPrimary);
  const haircut = hair[mii.hairStyle];
  const whiskers = facialHair[mii.facialHair];
  return (
    <g stroke={ink} strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
      {full && <ellipse cx="50" cy="167" rx="33" ry="5" fill={ink} opacity=".13" stroke="none" />}
      <Accessory mii={mii} slot="back" />
      {haircut?.back && <path d={haircut.back} fill={hairColor} />}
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
        <path d={outfit.outfitStyle === "hoodie"
          ? "M34 87Q21 85 19 101L16 119 28 122 39 101ZM66 87Q79 85 81 101L84 119 72 122 61 101Z"
          : "M34 87Q22 86 18 104L31 110 40 98ZM66 87Q78 86 82 104L69 110 60 98Z"} fill={primary} />
        <Shirt mii={mii} pattern={full} />
        {accessories.back !== "none" && (
          <path d="M34 90Q39 98 37 113M66 90Q61 98 63 113" fill="none" stroke={fabricColor(accessories.back.color ?? "violet")} strokeWidth="4" />
        )}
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
          <path d={mouthPaths[mii.mouth]} transform="translate(50 69)" fill={mii.mouth === "grin" ? "#fff6ee" : "none"} />
          {whiskers && <path d={whiskers} transform="translate(50 65) scale(.8)" fill={hairColor} strokeWidth="1.5" />}
          <Accessory mii={mii} slot="faceExtra" />
          <Accessory mii={mii} slot="eyewear" />
        </g>
      </g>
      {haircut && <path d={flatten ? haircut.flat ?? haircut.front : haircut.front} fill={hairColor} />}
      {haircut?.shine && !flatten && <path d={haircut.shine} stroke={gloss} fill="none" opacity=".32" />}
      <Accessory mii={mii} slot="hat" />
    </g>
  );
}
