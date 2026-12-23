import type { ComponentType } from "react";
import type {
  CasinoAccount,
  CasinoTable,
  CasinoView,
  Slip,
  TableKind,
  TableMove,
  TableView,
} from "../../../shared/casino/types.ts";
import { BlackjackFlat, BlackjackHeadline, BlackjackLabels, BlackjackPad, BlackjackPlay, blackjackOutcome } from "./Blackjack.tsx";
import { CrashFlat, CrashHeadline, CrashInfo, CrashLabels, CrashPad, CrashPlay, crashOutcome } from "./Crash.tsx";
import { DerbyFlat, DerbyHeadline, DerbyInfo, DerbyLabels, DerbyPad, derbyOutcome, derbySpotName } from "./Derby.tsx";
import { RouletteFlat, RouletteHeadline, RouletteInfo, RoulettePad, rouletteOutcome, rouletteSpotName } from "./Roulette.tsx";

export type HudProps = { game: CasinoView; table: CasinoTable };

export type PadProps = {
  table: CasinoTable;
  slip: Slip;
  place: (spot: string) => void;
  blocked: (spot: string) => boolean; // Zettel gesperrt oder für dieses Feld nichts mehr zu setzen
};

export type PlayProps = {
  table: CasinoTable;
  account: CasinoAccount;
  online: boolean;
  move: (move: TableMove) => void;
};

// Oberfläche eines Tisches. Setzphase, Konten und Host-Knöpfe gehören dem Kern.
export type TableUi = {
  title: string;
  rule: string; // Kurzregel in der Lounge
  exclusive?: boolean; // nur ein Feld je Zettel
  Info?: ComponentType<HudProps>; // schwebt über der Bühne
  Labels?: ComponentType<HudProps>; // Schilder mit data-anchor, die Szene rückt sie an ihren 3D-Punkt
  Flat: ComponentType<HudProps>; // flache Bühne ohne WebGL, ersetzt Info und Labels
  Headline: ComponentType<HudProps>; // Kernaussage in play und payout
  Pad: ComponentType<PadProps>; // Setzfeld am Handy
  Play?: ComponentType<PlayProps>; // Handy während `play`, wenn es dort etwas zu tun gibt
  outcome: (game: TableView) => string | undefined;
  spotName: (spot: string) => string;
};

export const tables: Record<TableKind, TableUi> = {
  roulette: {
    title: "Roulette",
    rule: "Setzt auf Zahlen, Dutzende oder Farben. Eine Zahl zahlt 36-fach, ein Dutzend 3-fach, alles andere 2-fach.",
    Info: RouletteInfo,
    Flat: RouletteFlat,
    Headline: RouletteHeadline,
    Pad: RoulettePad,
    outcome: rouletteOutcome,
    spotName: rouletteSpotName,
  },
  blackjack: {
    title: "Blackjack",
    rule: "Näher an 21 als der Croupier, aber nie darüber. Gewinn zahlt 2-fach, ein Blackjack 2,5-fach.",
    Labels: BlackjackLabels,
    Flat: BlackjackFlat,
    Headline: BlackjackHeadline,
    Pad: BlackjackPad,
    Play: BlackjackPlay,
    outcome: blackjackOutcome,
    spotName: () => "Deine Hand",
  },
  crash: {
    title: "Crash-Rakete",
    rule: "Der Multiplikator steigt, bis die Rakete abstürzt. Steigt vorher am Handy aus, bei 50× ist der Mond erreicht.",
    Info: CrashInfo,
    Labels: CrashLabels,
    Flat: CrashFlat,
    Headline: CrashHeadline,
    Pad: CrashPad,
    Play: CrashPlay,
    outcome: crashOutcome,
    spotName: () => "Raketenticket",
  },
  derby: {
    title: "Derby",
    rule: "Setzt heimlich auf eines von sechs Pferden. Favoriten gewinnen öfter, Außenseiter zahlen bis zu 8,5-fach.",
    exclusive: true,
    Info: DerbyInfo,
    Labels: DerbyLabels,
    Flat: DerbyFlat,
    Headline: DerbyHeadline,
    Pad: DerbyPad,
    outcome: derbyOutcome,
    spotName: derbySpotName,
  },
};
