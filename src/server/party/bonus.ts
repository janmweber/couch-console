// Ebbe & Flut: Die Phase am Ende jeder Brett-Runde (Spec 2.1). `party.ts` kennt nur `RoundBonusAdapter`.
// Dahinter laufen die acht eigenständigen Minispiele: dieselben Server-Klassen wie in der Lobby, ohne Setup, mit einer
// Runde und den Personen vom Brett. Regeln, Fristen, Pause und Ansichten bleiben allein beim jeweiligen Spiel.
import type { IceView } from "../../shared/ice.ts";
import {
  miniKinds,
  prizes,
  type BonusRank,
  type MiniKind,
  type MiniPlay,
  type MiniViews,
  type RoundBonusView,
} from "../../shared/party.ts";
import { Balloon } from "../balloon.ts";
import { Blast } from "../blast/blast.ts";
import { Flags } from "../flags/flags.ts";
import { Ice } from "../ice/ice.ts";
import { LookAway } from "../lookaway.ts";
import { Potato } from "../potato/potato.ts";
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

// Bumper Balls zählt Runden statt Schritten und trennt Stick und Befehle. Hier bekommt es dieselbe Form wie die anderen.
function bumperBalls(game: Ice): Embedded<IceView> {
  return {
    get id() {
      return game.id;
    },
    get phase() {
      return game.phase;
    },
    get step() {
      return game.round;
    },
    act(seat, round, action) {
      const a = action as Record<string, unknown> | null | undefined;
      if (a?.type !== "stick") return game.command(seat, game.id, round, action);
      game.stick(seat, game.id, round, a.x, a.y);
      if (a.dash === true) game.command(seat, game.id, round, { type: "dash" }); // Bots schicken beides auf einmal
    },
    view: (seat) => game.view(seat),
    dispose: () => game.dispose(),
  };
}

const starters: { [K in MiniKind]: (s: Start, memory: Memory) => Embedded<MiniViews[K]> } = {
  flags: (s) => new Flags(s.roster, s.notify, s.online, s.push, { rounds: 1 }, { rng: s.rng }),
  lookaway: (s) => new LookAway(s.roster, s.notify, s.online, { mode: "caller", rounds: 1 }, { rng: s.rng }),
  balloon: (s) => new Balloon(s.roster, s.notify, s.online, s.push, { rounds: 1 }, { rng: s.rng }),
  stopwatch: (s) => new Stopwatch(s.roster, s.notify, s.online, { rounds: 1 }, { rng: s.rng }),
  blast: (s) => new Blast(s.roster, s.notify, s.online, 1, { rng: s.rng }),
  slice: (s, memory) => new Slice(s.roster, s.notify, s.online, { bag: [], ...memory.slice, rounds: 1 }, s.rng),
  ice: (s) => bumperBalls(new Ice(s.roster, s.notify, s.online, undefined, { rng: s.rng })),
  potato: (s) => new Potato(s.roster, s.notify, s.online, "ko", { rng: s.rng }), // K.o., damit jeder Platz zählt
};

// In diesen Spielen zählt der Platz, auch wer keinen Punkt hat, hat einen. In den anderen gibt es ohne Punkte nichts.
const knockouts: ReadonlySet<MiniKind> = new Set(["flags", "lookaway", "blast"]);
const emptyMs = 15_000; // so lange ohne ein einziges Handy, dann geht es ohne Wertung zurück aufs Brett
// Hier endet das Spiel erst mit dem letzten Platscher oder Knall. So lange bleibt sein Schlussbild noch stehen.
const lingerMs: Partial<Record<MiniKind, number>> = { ice: 6_000, potato: 6_000 };

// Die Wertung eines Platzes allein aus dem Fernsehbild eines fertigen Minispiels
function scoreOf(play: MiniPlay, seat: number): number {
  if (play.kind === "potato") {
    // Je später erwischt, desto besser; wer übrig bleibt, gewinnt.
    const { out, seats } = play.view;
    const at = out.indexOf(seat);
    return !seats.some((s) => s.seat === seat) ? 0 : at < 0 ? seats.length : at + 1;
  }
  if (play.kind === "ice") {
    // Erst die Punkte wie im Spiel, bei Gleichstand, wer länger oben war. Wer zuletzt im selben Tick fällt, liegt gleichauf.
    const { view } = play;
    const own = view.seats.find((s) => s.seat === seat);
    if (!own || view.role !== "tv") return 0;
    const falls = view.falls ?? [];
    const splashed = new Map(view.events.flatMap((e) => (e.kind === "splash" ? [[e.seat, e.tick] as const] : [])));
    const last = falls.at(-1);
    const at = falls.findIndex((f) => f.seat === seat);
    const stood = at < 0 ? falls.length + 1 : splashed.get(seat) === splashed.get(last!.seat) ? falls.length : at + 1;
    return own.points * 10 + stood;
  }
  const own = play.view.seats.find((s) => s.seat === seat);
  const gone = !own || ("out" in own && own.out === "gone");
  return gone ? 0 : own.points + (knockouts.has(play.kind) ? 1 : 0);
}

function embed(kind: MiniKind, ctx: BonusContext, memory: Memory): RoundBonus {
  let game: Embedded<MiniViews[MiniKind]> | undefined;
  // Beim Start sind alle vom Brett dabei, auch wer gerade getrennt ist. Danach zählen die echten Verbindungen.
  let joining = false;
  let seen = 0; // letzter Zeitpunkt mit einem verbundenen Handy
  let abandoned = false;
  let now = 0;
  let finishedAt: number | undefined;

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
      if (!game) return false;
      if (abandoned) return true;
      const linger = lingerMs[kind];
      return game.phase === "finished" && (!linger || (finishedAt !== undefined && now - finishedAt >= linger));
    },
    tick(t) {
      if (ctx.players.some((p) => ctx.online(p.seat))) seen = t;
      abandoned = t - seen >= emptyMs;
      if (!game) begin(); // Die Regel haben vorher alle in der Bereit-Phase gelesen.
      now = t;
      if (game!.phase === "finished") finishedAt ??= t;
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
    // Wer nicht fertig wurde, bekommt nichts.
    scores() {
      const play = game?.phase === "finished" ? ({ kind, view: game.view(0) } as MiniPlay) : undefined;
      return ctx.players.map(({ seat }) => ({ seat, score: play ? scoreOf(play, seat) : 0 }));
    },
    dispose() {
      if (game instanceof Slice) memory.slice = game.carry();
      game?.dispose();
    },
  };
}

// Je Partie ein Beutel: Erst wenn alle acht dran waren, kommt eins wieder, und nie zweimal hintereinander.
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
