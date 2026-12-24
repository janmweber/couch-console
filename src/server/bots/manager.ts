import type { Badge } from "../../shared/bomb.ts";
import type { BotPace, View } from "../../shared/protocol.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { adapters as registered, type BotAdapters } from "./registry.ts";
import {
  tvFields,
  type BotAdapter,
  type BotContext,
  type BotCue,
  type BotDelay,
  type GameAction,
  type GameField,
  type LiveAdapter,
  type TurnAdapter,
} from "./types.ts";

// Einzige Verbindung zum Raum. Der Manager kennt keine Spielinstanzen, nur fertige Ansichten.
export type BotPort = {
  game(): { field: GameField; id: string; phase: string } | undefined;
  seats(): number[]; // Plätze der Bots
  view(seat: number): View; // nur für Bot-Plätze
  screen(): View; // Fernsehbild, nur für `tvFields` abgefragt
  spoken(): ReadonlyMap<number, Badge>; // Plaketten der Bombe
  act(seat: number, action: GameAction): void;
  tv(): boolean; // Fernseher verbunden
};

type Brain = { memory: unknown; key?: string; timer?: NodeJS.Timeout; broken: boolean };
type Range = readonly [min: number, max: number];

// Denkzeiten in ms. „Schnell“ verkürzt nur sie, nie Animationen oder Fristen der Spiele.
const delays: Record<BotPace, Record<BotDelay, Range>> = {
  normal: { tap: [150, 400], think: [400, 1_500], read: [2_500, 4_000], solve: [4_000, 10_000] },
  fast: { tap: [60, 120], think: [100, 300], read: [400, 700], solve: [1_000, 2_000] },
};

export class BotManager {
  pace: BotPace = "normal";
  private readonly port: BotPort;
  private readonly rng: Rng;
  private readonly adapters: BotAdapters;
  private readonly brains = new Map<number, Brain>(); // je Platz, nur für die laufende Partie
  private gameId?: string;
  private ticker?: NodeJS.Timeout; // Takt-Spiele: ein Intervall für alle Bots des Raums

  constructor(port: BotPort, options: { rng?: Rng; adapters?: BotAdapters } = {}) {
    this.port = port;
    this.rng = options.rng ?? cryptoRng;
    this.adapters = options.adapters ?? registered;
  }

  // Laufende Timer: höchstens einer je Bot (Zug) oder ein Intervall je Raum (Takt).
  get timers() {
    return [...this.brains.values()].filter((b) => b.timer).length + (this.ticker ? 1 : 0);
  }

  dispose() {
    this.rest();
    this.brains.clear();
    this.gameId = undefined;
  }

  // Nach jeder Änderung im Raum. Plant nur und handelt nie selbst: Die Spiele rufen `notify()` mitten in ihren
  // Zustandswechseln auf, eine Aktion von hier aus würde sie verschachteln.
  sync() {
    const game = this.port.game();
    if (game?.id !== this.gameId) {
      this.dispose(); // auch bei einer Revanche: neue ID, neues Gedächtnis
      this.gameId = game?.id;
    }
    if (!game || game.phase === "finished" || !this.port.tv()) return this.rest();
    const adapter = this.adapters[game.field] as BotAdapter<unknown, unknown> | undefined;
    if (!adapter) return;
    const seats = this.port.seats();
    if (!("every" in adapter)) for (const seat of seats) this.plan(seat, game.field, adapter);
    // Hier entsteht keine Ansicht: Echtzeitspiele rufen `sync()` bis zu 20-mal je Sekunde auf.
    else if (seats.length)
      this.ticker ??= setInterval(() => this.tick(game.field, adapter), adapter.every).unref();
  }

  private rest() {
    clearInterval(this.ticker);
    this.ticker = undefined;
    for (const brain of this.brains.values()) {
      clearTimeout(brain.timer);
      brain.timer = brain.key = undefined;
    }
  }

  private brain(seat: number, adapter: BotAdapter<unknown, unknown>) {
    let brain = this.brains.get(seat);
    if (!brain) this.brains.set(seat, (brain = { memory: adapter.memory(), broken: false }));
    return brain;
  }

  private tick(field: GameField, adapter: LiveAdapter<unknown, unknown>) {
    const own = this.ticker;
    let tv: View | undefined; // ein Fernsehbild je Takt genügt für alle
    const screen = () => (tv ??= this.port.screen());
    for (const seat of this.port.seats()) {
      const brain = this.brain(seat, adapter);
      this.guard(brain, field, () => {
        for (const action of adapter.act(this.context(seat, field, brain, screen))) this.port.act(seat, action);
      });
      if (this.ticker !== own) return; // die Aktion hat das Spiel beendet
    }
  }

  private plan(seat: number, field: GameField, adapter: TurnAdapter<unknown, unknown>) {
    const own = this.brain(seat, adapter);
    this.guard(own, field, () => {
      const cue = adapter.cue(this.context(seat, field, own));
      if (cue?.key === own.key) return;
      clearTimeout(own.timer);
      own.key = cue?.key;
      own.timer = cue && setTimeout(() => this.fire(seat, field, adapter, own), this.wait(cue.delay)).unref();
    });
  }

  private fire(seat: number, field: GameField, adapter: TurnAdapter<unknown, unknown>, brain: Brain) {
    brain.timer = brain.key = undefined;
    this.guard(brain, field, () => {
      const action = adapter.act(this.context(seat, field, brain));
      if (action) this.port.act(seat, action);
    });
    // Nicht jede Aktion löst ein `notify()` aus, und eine verworfene soll nach neuer Denkzeit noch einmal kommen.
    this.sync();
  }

  private context(
    seat: number,
    field: GameField,
    { memory }: Brain,
    screen = () => this.port.screen(),
  ): BotContext<unknown, unknown> {
    const { port, rng, pace } = this;
    return {
      game: port.view(seat)[field],
      seat,
      memory,
      rng,
      pace,
      get screen() {
        return tvFields.has(field) ? screen()[field] : undefined;
      },
      get spoken() {
        return field === "bomb" ? port.spoken() : undefined;
      },
    };
  }

  private wait(delay: BotCue["delay"]) {
    if (typeof delay === "number") return Math.max(0, delay);
    const [min, max] = delays[this.pace][delay];
    return min + this.rng.int(max - min + 1);
  }

  // Eine Ausnahme in einem Timer würde den ganzen Server beenden. Der Bot ruht dann bis zur nächsten Partie.
  private guard(brain: Brain, field: GameField, run: () => void) {
    if (brain.broken) return;
    try {
      run();
    } catch (error) {
      brain.broken = true;
      clearTimeout(brain.timer);
      brain.timer = brain.key = undefined;
      console.error("Bot ruht bis zur nächsten Partie, Fehler in", field, error);
    }
  }
}
