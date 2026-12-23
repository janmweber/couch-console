import type { Slip, TableKind, TableStage, TableView } from "../../../shared/casino/types.ts";
import type { Rng } from "../../tavern/rng.ts";

// Schnittstelle zwischen Casino-Kern und Tisch. Tische sehen keine Konten, nur Zettel und verfügbares Guthaben.
export type TableCtx = {
  readonly rng: Rng;
  free(seat: number): number; // chips − inPlay
  raise(seat: number, amount: number): boolean; // bindet mehr Einsatz (Verdoppeln)
  away(seat: number): number; // ms ohne Verbindung, 0 = verbunden
};

export type TableModule = {
  readonly kind: TableKind;
  readonly betMs: number;
  readonly spots: ReadonlySet<string>;
  readonly exclusive: boolean; // nur ein Feld je Zettel
  open(ctx: TableCtx, previous?: TableRound): TableRound; // je Runde, zu Beginn der Setzphase
};

export interface TableRound {
  start(slips: ReadonlyMap<number, Slip>): void; // nur Zettel mit Einsatz, Beträge sind bereits gebunden
  tick(ms: number): "same" | "changed" | "done";
  act(seat: number, move: unknown): boolean; // ungeprüfte Eingabe; true = Ansicht hat sich geändert
  readonly voidable: boolean; // Ausgang noch offen, Abbruch erlaubt
  payouts(): ReadonlyMap<number, number>; // erst nach done; Betrag inklusive Einsatz, fehlend = 0
  view(seat: number, stage: TableStage): TableView; // einzige Projektion des Tisches, seat 0 = Fernseher
}
