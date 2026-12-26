// UNO: Schnittstelle der Theme-Plugins (Spec 2.2). Ein Theme ist eine Datei `<name>.theme.ts` mit
// `export default (): UnoThemePlugin => …`. Es liefert nur Aussehen und bekommt nur Öffentliches zu sehen.
import type { DirectionalLight, Object3D, Scene, Texture, WebGLRenderer } from "three";
import type { ColorId, Lighting, Palette, PublicCard, PublicEdition, TableStyle, UnoPhase } from "../../../shared/uno.ts";
import type { Kit } from "../../hunt/models.ts";
import type * as layout from "../layout.ts";

export type { Anchor } from "../layout.ts";
type Anchor = layout.Anchor;
export type TableAnchors = { seats(count: number): Anchor[]; pile: Anchor; discard: Anchor };

export type ThemeState = {
  t: number;
  moving: boolean;
  phase: UnoPhase;
  direction: 1 | -1;
  color?: { id: ColorId; hex: string };
  flash: number; // 1 → 0 nach Farb- oder Richtungswechsel
  penalty: number;
  actor?: number;
  party: boolean;
};
export type ThemePart = { root: Object3D; update?(dt: number, state: ThemeState): void };
export type ThemeContext = {
  renderer: WebGLRenderer;
  scene: Scene;
  kit: Kit; // Baukasten aus hunt/models.ts
  edition: PublicEdition;
  palette: Palette;
  lighting: Lighting;
  tableStyle: TableStyle;
  images: { felt?: Texture; rim?: Texture; logo?: Texture }; // eigene Bilder; nie selbst freigeben
  // Eigene Modelle, fertig auf Maß: table steht mit der Oberkante auf Tischhöhe, room und prop stehen auf dem Boden.
  // Das Theme hängt sie statt der eigenen Teile in seinen `root`, gibt sie aber nie selbst frei.
  models: { table?: Object3D; room?: Object3D; prop?: Object3D };
  seats: { seat: number; color: string }[];
  layout: typeof layout;
  own<R extends { dispose(): void }>(resource: R): R; // wird beim Abbau automatisch freigegeben
};
export type EffectKind = "plus2" | "plus4" | "skip" | "reverse" | "wild" | "swap" | "rotate" | "jump" | "uno" | "caught" | "win";
// Bei Strafen fehlt `to`, solange die Ziehkarte nur liegt; `amount` ist dann der ganze Stapel. Danach zeigt es auf die
// Person, die zieht. Was ein Effekt anlegt, hängt in seinem `root` und wird mit ihm freigegeben, `own` ist hier falsch.
export type EffectContext = ThemeContext & { from: Anchor; to?: Anchor; color?: string; amount?: number; moving: boolean };

// `color` ist bei wild-Karten die gewählte Farbe, vorher fehlt sie. `image` ist ein eigenes Motiv für die Kartenmitte;
// Bilder für die ganze Vorderseite zeichnet die Engine selbst.
export type CardFace = { id: string; color?: ColorId; def: PublicCard; image?: HTMLCanvasElement };
// Kartenzeichnung ohne `three`, damit auch das Handy sie laden kann: `<name>.cards.ts`.
export type CardArt = {
  renderCardFace(canvas: HTMLCanvasElement, card: CardFace, edition: PublicEdition): void;
  renderCardBack(canvas: HTMLCanvasElement, edition: PublicEdition): void;
};

export interface UnoThemePlugin extends CardArt {
  readonly id: string;
  buildEnvironment(ctx: ThemeContext): ThemePart & { sun?: DirectionalLight }; // Raum, Licht, Nebel, Tone Mapping
  buildTable(ctx: ThemeContext): ThemePart & { anchors?: Partial<TableAnchors> }; // Tisch, Rand, Logo, Hocker, Deko
  buildDirectionRing(ctx: ThemeContext): ThemePart; // liest direction, color und flash aus dem State
  onCardEffect(kind: EffectKind, ctx: EffectContext): (ThemePart & { seconds: number }) | void; // höchstens 3 s
  dispose(): void; // alles, was nicht über ctx.own lief und nicht in einem `root` hängt
}
export type ThemeFactory = () => UnoThemePlugin;

const defaults: Palette = {
  room: "#f3d9b1",
  felt: "#2f6f63",
  rim: "#9a5b34",
  accent: "#ffc857",
  cardBack: "#2b2350",
  ink: "#241b3a",
};
// `tableStyle` ändert nur die Vorgaben, eigene Farben der Edition gewinnen immer.
const styles: Record<TableStyle, Partial<Palette>> = {
  felt: {},
  wood: { felt: "#c08a52", rim: "#6b3f22" },
  dark: { room: "#8f86b5", felt: "#262838", rim: "#15151f", accent: "#ff5fa2", cardBack: "#15151f" },
};
export const paletteOf = ({ theme }: PublicEdition): Palette => ({ ...defaults, ...styles[theme.tableStyle], ...theme.palette });
