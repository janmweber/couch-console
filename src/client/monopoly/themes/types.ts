// Monopoly: Schnittstelle der Theme-Plugins (Spec 4.1). Ein Theme ist eine Datei `<name>.theme.ts` mit
// `export default (): MonopolyThemePlugin => …` und kennt keine Regeln.
import type { DirectionalLight, Object3D, Scene, Texture, WebGLRenderer } from "three";
import type { BoardStyle, Lighting, MonopolyPhase, Palette, PublicEdition, PublicTile } from "../../../shared/monopoly.ts";
import type { Kit } from "../../hunt/models.ts";
import type * as layout from "../layout.ts";

export type ThemeState = { t: number; moving: boolean; phase: MonopolyPhase; actorColor?: string; party: boolean };
export type ThemePart = { root: Object3D; update?(dt: number, state: ThemeState): void };
export type ThemeContext = {
  renderer: WebGLRenderer;
  scene: Scene;
  kit: Kit; // Baukasten aus hunt/models.ts
  edition: PublicEdition;
  palette: Palette;
  lighting: Lighting;
  boardStyle: BoardStyle;
  images: { center?: Texture; table?: Texture; frame?: Texture; logo?: Texture }; // eigene Bilder, `image` ist ein Canvas; nie selbst freigeben
  layout: typeof layout; // Maße und tilePose(i)
  keepOut: typeof layout.keepOut; // hier nichts über 0,05 Höhe bauen
  own<R extends { dispose(): void }>(resource: R): R; // wird beim Abbau automatisch freigegeben
};
export type TileExtra = {
  index: number;
  group?: { name: string; color: string };
  image?: CanvasImageSource;
  price?: string; // fertig formatierter Betrag: Preis, Steuer oder Gehalt
};

export interface MonopolyThemePlugin {
  readonly id: string;
  buildEnvironment(ctx: ThemeContext): ThemePart & { sun?: DirectionalLight }; // Himmel, Licht, Tisch, Nebel, Tone Mapping
  buildBoardFrame(ctx: ThemeContext): ThemePart; // Sockel, Randprofil, Fläche der Brettmitte
  // Malt ein Feld in ein leeres Canvas, die Unterkante zeigt nach außen.
  renderTileFace(canvas: HTMLCanvasElement, tile: PublicTile, edition: PublicEdition, extra: TileExtra): void;
  buildCenterpiece(ctx: ThemeContext): ThemePart; // Mittelwelt
  buildBuilding(kind: "house" | "hotel", ctx: ThemeContext): Object3D; // ein Muster, die Szene kopiert es
  dispose(): void; // alles, was nicht über ctx.own lief und nicht in einem `root` hängt
}
export type ThemeFactory = () => MonopolyThemePlugin;

const styles: Record<BoardStyle, Palette> = {
  classic: { board: "#7fc27a", tile: "#fff7e3", ink: "#2b2135", frame: "#b8432f", accent: "#f0b13c", table: "#9a6638" },
  wood: { board: "#86b86f", tile: "#f7e6c4", ink: "#3a2516", frame: "#8d5a2e", accent: "#e0a448", table: "#6f4526" },
  dark: { board: "#4d7f6d", tile: "#363048", ink: "#fbf0dc", frame: "#1f1a33", accent: "#ffc94f", table: "#4a3226" },
};
export const paletteOf = ({ theme }: PublicEdition): Palette => ({ ...styles[theme.boardStyle], ...theme.palette });
