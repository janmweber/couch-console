// KI-Gegner für den Boxkampf. Entscheidet im 100-ms-Takt und nutzt dieselben Eingaben wie Menschen.
import type {
  AiLevel,
  BoxMove,
  Hand,
  Lean,
  PunchKind,
  Zone,
} from "../shared/boxing.ts";

export type Snapshot = {
  hp: number;
  stamina: number;
  guard: boolean;
  lean: Lean;
  stunUntil: number;
  action?: {
    kind: PunchKind;
    hand: Hand;
    zone: Zone;
    start: number;
    impact: number;
    end: number;
    result?: "hit" | "block" | "dodge" | "miss";
  };
};
export type Sight = { now: number; me: Snapshot; foe: Snapshot };
// Liefert eine ganze Zahl in [0, max).
export type Random = (max: number) => number;

// Prozentwerte je Stufe. attack/idleGuard gelten pro Entscheidung (alle 100 ms).
const levels: Record<
  AiLevel,
  {
    reaction: number;
    spread: number;
    dodge: number;
    block: number;
    attack: number;
    mix: [number, number]; // Jab bis mix[0], Haken bis mix[1], sonst Uppercut
    body: number;
    punish: number;
    idleGuard: number;
    smart: boolean;
  }
> = {
  easy: {
    reaction: 420,
    spread: 80,
    dodge: 25,
    block: 25,
    attack: 9,
    mix: [80, 95],
    body: 15,
    punish: 20,
    idleGuard: 6,
    smart: false,
  },
  normal: {
    reaction: 280,
    spread: 60,
    dodge: 45,
    block: 30,
    attack: 16,
    mix: [55, 85],
    body: 20,
    punish: 60,
    idleGuard: 14,
    smart: false,
  },
  hard: {
    reaction: 170,
    spread: 40,
    dodge: 65,
    block: 25,
    attack: 22,
    mix: [45, 75],
    body: 25,
    punish: 95,
    idleGuard: 30,
    smart: true,
  },
};

export function createBot(level: AiLevel, rand: Random) {
  const L = levels[level];
  let seen = -Infinity,
    reactAt = Infinity,
    decided = true,
    punished = -Infinity,
    lean: Lean = 0,
    guard = false,
    leanUntil = 0,
    guardUntil = 0,
    hand: Hand = "left";
  const chance = (p: number) => rand(100) < p;
  function punch(kind: PunchKind, zone: Zone): BoxMove {
    hand = hand === "left" ? "right" : "left";
    return { t: "punch", hand, kind, zone };
  }
  return {
    decide({ now, me, foe }: Sight): BoxMove[] {
      const out: BoxMove[] = [];
      const fa = foe.action;
      // Einen neuen gegnerischen Schlag erst nach der Reaktionszeit wahrnehmen.
      if (fa && fa.start !== seen) {
        seen = fa.start;
        reactAt = fa.start + L.reaction - L.spread + rand(2 * L.spread + 1);
        decided = false;
      }
      if (fa && !decided && now >= reactAt) {
        decided = true;
        if (now < fa.impact && now >= me.stunUntil) {
          const roll = rand(100);
          // Gegen Körpertreffer hilft Ausweichen nur halb: die starke KI blockt lieber.
          const preferGuard = L.smart && fa.zone === "body";
          if (roll < L.dodge && !preferGuard) {
            const dir: Lean = chance(50) ? 1 : -1;
            if (lean !== dir) out.push({ t: "lean", dir });
            lean = dir;
            leanUntil = fa.impact + 220;
          } else if (roll < L.dodge + L.block) {
            if (!guard) out.push({ t: "guard", on: true });
            guard = true;
            guardUntil = Math.max(guardUntil, fa.end + 120);
          }
        }
      }
      if (lean !== 0 && now >= leanUntil) {
        lean = 0;
        out.push({ t: "lean", dir: 0 });
      }
      if (guard && now >= guardUntil) {
        guard = false;
        out.push({ t: "guard", on: false });
      }
      const free =
        now >= me.stunUntil && (!me.action || now >= me.action.end);
      if (!free) return out;
      // Ausgewichene Schläge in der Erholung bestrafen.
      if (
        fa &&
        fa.result === "dodge" &&
        now < fa.end &&
        punished !== fa.start
      ) {
        punished = fa.start;
        if (chance(L.punish)) {
          out.push(punch("jab", "head"));
          return out;
        }
      }
      const saving = L.smart && me.stamina < 30 && now >= foe.stunUntil;
      if (!saving && me.stamina > 0 && chance(L.attack)) {
        const roll = rand(100);
        let kind: PunchKind =
          roll < L.mix[0] ? "jab" : roll < L.mix[1] ? "hook" : "upper";
        let zone: Zone = chance(L.body) ? "body" : "head";
        if (L.smart) {
          // Gegen Deckung Haken/Uppercut, gegen Dauer-Ausweichen auf den Körper.
          if (foe.guard && kind === "jab") kind = chance(50) ? "hook" : "upper";
          if (foe.lean !== 0) zone = "body";
          if (now < foe.stunUntil) zone = "head";
        }
        out.push(punch(kind, zone));
      } else if (!guard && lean === 0 && chance(L.idleGuard)) {
        guard = true;
        guardUntil = now + 500 + rand(900);
        out.push({ t: "guard", on: true });
      }
      return out;
    },
  };
}
export type Bot = ReturnType<typeof createBot>;
