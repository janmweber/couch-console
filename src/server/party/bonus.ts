// Ebbe & Flut: Die Phase am Ende jeder Brett-Runde (Spec 2.1). `party.ts` kennt nur `RoundBonusAdapter`.
// Dahinter laufen die sechs eigenständigen Minispiele: dieselben Server-Klassen wie in der Lobby, ohne Setup, mit einer
// Runde und den Personen vom Brett. Regeln, Fristen, Pause und Ansichten bleiben allein beim jeweiligen Spiel.
import { miniIntroMs, miniKinds, prizes, type BonusRank, type MiniKind, type MiniViews, type RoundBonusView } from "../../shared/party.ts";
import { Balloon } from "../balloon.ts";
import { Blast } from "../blast/blast.ts";
import { Flags } from "../flags/flags.ts";
import { LookAway } from "../lookaway.ts";
import { Slice, type SliceCarry } from "../slice/slice.ts";
import { Stopwatch } from "../stopwatch/stopwatch.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

type Person = { seat: number; name: string; character: number };
type Score = { seat: number; score: number };

export type BonusContext = {
  players: readonly Person[]; // 2–4 aktive Personen
  round: number; // ab 1
  rng: Rng;
  online(seat: number): boolean; // 0 ist der Fernseher
  notify(): void; // nach jeder sichtbaren Änderung
  push(seat: number): void; // Ansicht nur für einen Platz
};
export type RoundBonus = {
  readonly done: boolean; // fertig, danach zählt `scores`
  tick(t: number): void; // Spielzeit seit Beginn in ms, steht in der Pause
  action(seat: number, payload: unknown): void; // ungeprüft, `seat` ist ein Mitspieler
  view(seat: number): RoundBonusView; // 0 ist der Fernseher, alle anderen ein Handy. Geheimes bleibt im Spiel.
  clockOf(id: string): number | undefined; // Serverzeit für den Uhrenabgleich
  scores(): Score[]; // höher ist besser, 0 heißt nichts geschafft
  dispose(): void; // stoppt eigene Timer
};
export type RoundBonusAdapter = (ctx: BonusContext) => RoundBonus;

// Was alle Minispiele gemeinsam haben
type Embedded<V> = {
  readonly id: string;
  readonly phase: string;
  readonly step: number;
  act(seat: number, step: unknown, action: unknown): void;
  view(seat: number): V;
  dispose(): void;
};
type Start = Pick<BonusContext, "rng" | "online" | "notify" | "push"> & { roster: () => Person[] };
type Memory = { slice?: SliceCarry }; // was über die Runden einer Partie hinweg bleibt

const starters: { [K in MiniKind]: (s: Start, memory: Memory) => Embedded<MiniViews[K]> } = {
  flags: (s) => new Flags(s.roster, s.notify, s.online, s.push, { rounds: 1 }, { rng: s.rng }),
  lookaway: (s) => new LookAway(s.roster, s.notify, s.online, { mode: "caller", rounds: 1 }, { rng: s.rng }),
  balloon: (s) => new Balloon(s.roster, s.notify, s.online, s.push, { rounds: 1 }, { rng: s.rng }),
  stopwatch: (s) => new Stopwatch(s.roster, s.notify, s.online, { rounds: 1 }, { rng: s.rng }),
  blast: (s) => new Blast(s.roster, s.notify, s.online, 1, { rng: s.rng }),
  slice: (s, memory) => new Slice(s.roster, s.notify, s.online, { bag: [], ...memory.slice, rounds: 1 }, s.rng),
};

// In diesen Spielen zählt der Platz, auch wer keinen Punkt hat, hat einen. In den anderen gibt es ohne Punkte nichts.
const knockouts: ReadonlySet<MiniKind> = new Set(["flags", "lookaway", "blast"]);
const emptyMs = 15_000; // so lange ohne ein einziges Handy, dann geht es ohne Wertung zurück aufs Brett

function embed(kind: MiniKind, ctx: BonusContext, memory: Memory): RoundBonus {
  let game: Embedded<MiniViews[MiniKind]> | undefined;
  // Beim Start sind alle vom Brett dabei, auch wer gerade getrennt ist. Danach zählen die echten Verbindungen.
  let joining = false;
  let seen = 0; // letzter Zeitpunkt mit einem verbundenen Handy
  let abandoned = false;

  const begin = () => {
    game = starters[kind](
      {
        roster: () => [...ctx.players],
        rng: ctx.rng,
        online: (seat) => (joining && seat > 0) || ctx.online(seat),
        notify: ctx.notify,
        push: ctx.push,
      },
      memory,
    );
    joining = true;
    game.act(0, game.step, { type: "begin" });
    joining = false;
  };

  return {
    get done() {
      return !!game && (game.phase === "finished" || abandoned);
    },
    tick(t) {
      if (ctx.players.some((p) => ctx.online(p.seat))) seen = t;
      abandoned = t - seen >= emptyMs;
      if (!game && t >= miniIntroMs) begin(); // vorher läuft die Ankündigung
    },
    action(seat, payload) {
      if (!game || !seat || !payload || typeof payload !== "object") return;
      const { id, step, action } = payload as Record<string, unknown>;
      if (id === game.id) game.act(seat, step, action);
    },
    view(seat) {
      const view = game && game.phase !== "setup" ? game.view(seat) : undefined;
      return { kind, view } as RoundBonusView;
    },
    clockOf: (id) => (game instanceof Stopwatch && game.id === id ? game.now() : undefined),
    // Allein aus dem Fernsehbild. Wer nicht fertig wurde, bekommt nichts.
    scores() {
      const finished = game?.phase === "finished" ? game.view(0).seats : [];
      return ctx.players.map(({ seat }) => {
        const own = finished.find((s) => s.seat === seat);
        const gone = !own || ("out" in own && own.out === "gone");
        return { seat, score: gone ? 0 : own.points + (knockouts.has(kind) ? 1 : 0) };
      });
    },
    dispose() {
      if (game instanceof Slice) memory.slice = game.carry();
      game?.dispose();
    },
  };
}

// Je Partie ein Beutel: Erst wenn alle sechs dran waren, kommt eins wieder, und nie zweimal hintereinander.
export function createRoundBonus(): RoundBonusAdapter {
  let bag: MiniKind[] = [];
  let last: MiniKind | undefined;
  const memory: Memory = {};
  return (ctx) => {
    if (!bag.length) {
      bag = shuffle(ctx.rng, miniKinds);
      if (bag[0] === last) bag.push(bag.shift()!);
    }
    last = bag.shift()!;
    return embed(last, ctx, memory);
  };
}

// Plätze und Prämien. Gleichstand bekommt die volle Prämie, die folgenden Plätze entfallen. Ohne Punkte gibt es nichts.
export const rankBonus = (scores: readonly Score[]): BonusRank[] =>
  scores
    .map(({ seat, score }) => {
      const place = 1 + scores.filter((other) => other.score > score).length;
      return { seat, score, place, coins: score > 0 ? (prizes[place - 1] ?? 0) : 0 };
    })
    .sort((a, b) => a.place - b.place);
