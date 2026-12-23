// Augenmaß: einzige Stelle, an der Ansichten entstehen (Spec 2.5 und 2.6). Jedes Feld wird einzeln aufgebaut.
// projectPublic bekommt den geheimen Zustand gar nicht. projectReveal darf erst ab der Auflösung laufen und
// projectFinale erst im Endstand, das prüft ScaleGuess.view(). projectMe gibt nur eigene Daten des Platzes heraus.
import {
  guessMs,
  kindOf,
  type ScaleAward,
  type ScaleMe,
  type ScalePair,
  type ScaleReveal,
  type ScaleView,
} from "../shared/scale.ts";
import type { PastTip, ScaleGuess, Secret } from "./scale.ts";
import { scaleSizes } from "./scaleData.ts";

export function projectPublic(game: ScaleGuess): ScaleView {
  const setup = game.phase === "setup";
  const playing = !setup && game.phase !== "finished";
  const seats = setup ? game.roster().map((p) => ({ ...p, points: 0 })) : game.players;
  const top = Math.max(...game.players.map((p) => p.points));
  return {
    id: game.id,
    step: game.step,
    phase: game.phase,
    paused: game.paused,
    round: game.round,
    rounds: game.rounds,
    kind: playing ? kindOf(game.round, game.rounds) : undefined,
    pair: playing && game.pair ? { ref: game.pair.ref, target: game.pair.target } : undefined,
    clock: game.phase === "guess" ? { left: Math.max(0, game.left), total: guessMs } : undefined,
    beat: game.beat && { elapsed: game.beat.elapsed, total: game.beat.total, snapAt: game.beat.snapAt },
    seats: seats.map((p) => ({
      seat: p.seat,
      name: p.name,
      character: p.character,
      online: game.online(p.seat),
      points: p.points,
      locked: game.locked.has(p.seat),
    })),
    winners: game.phase === "finished" ? game.players.filter((p) => p.points === top).map((p) => p.seat) : undefined,
  };
}

export function projectReveal(pair: ScalePair, secret: Secret): ScaleReveal {
  const ref = scaleSizes[pair.ref];
  const target = scaleSizes[pair.target];
  return {
    refMm: ref.sizeMm,
    refApprox: ref.approx,
    targetMm: target.sizeMm,
    targetApprox: target.approx,
    ratio: secret.ratio,
    tips: secret.tips.map((t) => ({
      seat: t.seat,
      factor: t.factor,
      error: t.error,
      points: t.points,
      bonus: t.bonus,
      bullseye: t.bullseye,
    })),
  };
}

// Auszeichnungen (Spec 1.6). `history` ist nach Runde und Platz sortiert: Nur ein echt besserer Tipp löst ab, bei
// Gleichstand gilt also der frühere, danach der kleinere Platz.
const awardRules: { kind: ScaleAward["kind"]; score: (log: number) => number; min: number }[] = [
  { kind: "laser", score: (log) => -Math.abs(log), min: -Infinity },
  { kind: "mega", score: (log) => log, min: Math.log(1.1) },
  { kind: "mini", score: (log) => -log, min: Math.log(1.1) },
];

export function projectFinale(history: PastTip[], solo: boolean): Pick<ScaleView, "awards" | "average"> {
  const awards: ScaleAward[] = [];
  for (const { kind, score, min } of awardRules) {
    let best: PastTip | undefined;
    let top = -Infinity;
    for (const tip of history) {
      const value = score(Math.log(tip.factor / tip.ratio));
      if (value >= min && value > top) [best, top] = [tip, value];
    }
    if (best)
      awards.push({
        kind,
        seat: best.seat,
        round: best.round,
        target: best.target,
        factor: best.factor,
        ratio: best.ratio,
      });
  }
  const off = history.reduce((sum, t) => sum + Math.abs(t.factor / t.ratio - 1), 0);
  return { awards, average: solo && history.length ? Math.round((off / history.length) * 100) : undefined };
}

// Nach dem Einloggen gibt es weder Fenster noch Entwurf zurück: Auch ein Neuladen zeigt den Tipp nicht wieder.
export function projectMe(game: ScaleGuess, seat: number, secret?: Secret): ScaleMe {
  const plays = game.phase === "setup" || game.players.some((p) => p.seat === seat);
  const open = secret && plays && game.phase === "guess" && !game.locked.has(seat);
  return {
    seat,
    spectator: !plays,
    window: open ? { fMin: secret.window.fMin, fMax: secret.window.fMax } : undefined,
    start: open ? secret.start : undefined,
    draft: open ? secret.drafts.get(seat) : undefined,
  };
}
