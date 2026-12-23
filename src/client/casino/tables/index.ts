import type { ComponentType } from "react";
import type { CasinoTable, Slip, TableKind, TableView } from "../../../shared/casino/types.ts";
import { RouletteHeadline, RouletteInfo, RoulettePad, rouletteOutcome, rouletteSpotName } from "./Roulette.tsx";

export type PadProps = {
  slip: Slip;
  place: (spot: string) => void;
  blocked: boolean; // Zettel gesperrt oder nichts mehr zu setzen
};

// Oberfläche eines Tisches. Setzphase, Konten und Host-Knöpfe gehören dem Kern.
export type TableUi = {
  title: string;
  rule: string; // Kurzregel in der Lounge
  Info: ComponentType<{ table: CasinoTable }>; // schwebt über der Bühne
  Headline: ComponentType<{ table: CasinoTable }>; // Kernaussage in play und payout
  Pad: ComponentType<PadProps>; // Setzfeld am Handy
  outcome: (game: TableView) => string | undefined;
  spotName: (spot: string) => string;
};

export const tables: Record<TableKind, TableUi> = {
  roulette: {
    title: "Roulette",
    rule: "Setzt auf Zahlen, Dutzende oder Farben. Eine Zahl zahlt 36-fach, ein Dutzend 3-fach, alles andere 2-fach.",
    Info: RouletteInfo,
    Headline: RouletteHeadline,
    Pad: RoulettePad,
    outcome: rouletteOutcome,
    spotName: rouletteSpotName,
  },
};
