// Ebbe & Flut: Schnittstelle für die Phase am Ende jeder Brett-Runde (Spec 2.1). `party.ts` kennt nur `RoundBonusAdapter`.
// Bis die Minispiele dazukommen, füllt sie der „Schatz-Wurf“. Danach wird nur `roundBonus` ausgetauscht.
import { prizes, type BonusRank, type RoundBonusView } from "../../shared/party.ts";
import type { Rng } from "../tavern/rng.ts";

export type BonusContext = {
  seats: readonly number[]; // 2–4 aktive Plätze
  round: number; // ab 1
  rng: Rng;
  online(seat: number): boolean;
  notify(): void; // nach jeder sichtbaren Änderung
};
export type RoundBonus = {
  readonly done: boolean; // fertig, danach zählt `scores`
  tick(t: number): void; // Spielzeit seit Beginn in ms, steht in der Pause
  act(seat: number, input: unknown): void; // ungeprüft, `seat` ist ein Mitspieler
  view(seat: number): RoundBonusView; // 0 ist der Fernseher. Geheimes bleibt hier.
  scores(): { seat: number; score: number }[]; // höher ist besser, 0 heißt nichts geschafft
  dispose(): void; // stoppt eigene Timer
};
export type RoundBonusAdapter = (ctx: BonusContext) => RoundBonus;

const tossMs = 1_400,
  tossMax = 20;

// Schatz-Wurf: Alle werfen gleichzeitig, der Server würfelt erst am Ende. Bis dahin gibt es nichts zu verraten.
const treasureToss: RoundBonusAdapter = ({ seats, rng }) => {
  let throws: { seat: number; score: number }[] | undefined;
  return {
    get done() {
      return !!throws;
    },
    tick(t) {
      if (t >= tossMs) throws ??= seats.map((seat) => ({ seat, score: 1 + rng.int(tossMax) }));
    },
    act: () => undefined,
    view: () => ({ kind: "toss" }),
    scores: () => throws ?? [],
    dispose: () => undefined,
  };
};

export const roundBonus: RoundBonusAdapter = treasureToss;

// Plätze und Prämien. Gleichstand bekommt die volle Prämie, die folgenden Plätze entfallen. Ohne Punkte gibt es nichts.
export const rankBonus = (scores: readonly { seat: number; score: number }[]): BonusRank[] =>
  scores
    .map(({ seat, score }) => {
      const place = 1 + scores.filter((other) => other.score > score).length;
      return { seat, score, place, coins: score > 0 ? (prizes[place - 1] ?? 0) : 0 };
    })
    .sort((a, b) => a.place - b.place);
