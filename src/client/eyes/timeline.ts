// Augen auf!: Bewegungen als reine Funktion von Bauplan und Szenenzeit (Spec 4.2). Dadurch kann die Auflösung jede
// Stelle wiederholen, und nach dem Neuladen stimmt das Bild sofort.
import { swapMs, type EyesAct, type EyesActor, type EyesItem, type EyesPass, type EyesPlan, type EyesTarget } from "../../shared/eyes.ts";
import { sets } from "../../shared/eyesSets.ts";
import { juggle, type Juggling } from "./juggle.ts";

type Spot = { x: number; z: number };
export type Pose = Spot & {
  yaw: number; // 0 = zur Kamera
  stride: number; // zurückgelegter Weg in Metern, 0 = steht
  hop: number;
  lean: number; // Neigung nach vorn
  arms: [left: Turn, right: Turn];
  act?: { kind: EyesAct["kind"]; k: number }; // k: 0..1 im Ereignis, danach 1
  juggling?: Juggling;
};
type Turn = [x: number, z: number]; // x < 0 hebt den Arm nach vorn, z spreizt ihn ab

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => ((v = clamp01(v)), v * v * (3 - 2 * v));
const part = (k: number, from: number, to: number) => clamp01((k - from) / (to - from));

// Weg über Eckpunkte: Ort, Richtung und Strecke bei k = 0..1.
function along(points: Spot[], k: number) {
  const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
  let rest = clamp01(k) * legs.reduce((a, b) => a + b, 0);
  const walked = rest;
  let i = 0;
  while (i < legs.length - 1 && rest > legs[i]) rest -= legs[i++];
  const [a, b] = [points[i], points[i + 1]];
  const s = legs[i] ? rest / legs[i] : 1;
  return { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s, yaw: Math.atan2(b.x - a.x, b.z - a.z), walked };
}

// Vom Platz um die Tischecke herum bis vor die Requisite.
function route(plan: EyesPlan, home: Spot, item?: number): Spot[] {
  const { slots, walk } = sets[plan.set];
  const goal = slots[plan.items.find((i) => i.id === item)?.at ?? 0];
  const corner = { x: Math.sign(home.x) * 3.3, z: walk };
  // Seitlich davor, sonst verdeckte die Figur genau das, was sie anstellt.
  return [home, corner, { x: goal.x + (home.x < goal.x ? -0.55 : 0.55), z: walk }];
}

const rest: [Turn, Turn] = [[0, -0.2], [0, 0.2]];
const overhead: [Turn, Turn] = [[-2.75, 0.12], [-2.75, -0.12]];
const carry: [Turn, Turn] = [[-1.3, 0.25], [-1.3, -0.25]];
const cheer: [Turn, Turn] = [[-2.5, -0.5], [-2.5, 0.5]];

export function poseOf(plan: EyesPlan, actor: EyesActor, t: number): Pose {
  const { x, z } = sets[plan.set].slots[actor.at];
  const pose: Pose = { x, z, yaw: -x * 0.05, stride: 0, hop: 0, lean: 0, arms: rest };
  const act = plan.acts.find((a) => a.who === actor.who);
  if (!act) return pose;
  const k = clamp01((t - act.t) / act.ms);
  pose.act = { kind: act.kind, k };
  if (act.kind === "drop") {
    // Hält den Teller von Anfang an, wackelt, lässt fallen und schlägt die Hände über dem Kopf zusammen.
    pose.arms = k < 0.3 ? carry : k < 0.5 ? [[-0.9, -0.6], [-0.9, 0.6]] : k < 1 ? overhead : rest;
    pose.lean = 0.18 * part(k, 0.25, 0.4) * (1 - part(k, 0.85, 1));
    if (k > 0 && k < 0.3) pose.arms = carry.map(([a, b], i) => [a + 0.25 * Math.sin(k * 80 + i * 3), b]) as [Turn, Turn];
    pose.hop = 0.2 * Math.sin(Math.PI * part(k, 0.45, 0.62));
    return pose;
  }
  if (k <= 0) return pose;
  if (act.kind === "juggle") {
    if (k >= 1) return pose;
    pose.juggling = juggle(k * act.ms, act.ms);
    // Arme heben und senken sich mit den Bällen, die dabei aus der Hand wachsen und wieder darin verschwinden.
    const { arms, size } = pose.juggling;
    pose.arms = arms.map(([ax, az], i) => [ax * size, rest[i][1] + (az - rest[i][1]) * size]) as [Turn, Turn];
    return pose;
  }
  if (act.kind === "hop") {
    // Sechs hohe Sprünge auf der Stelle, die Arme bleiben unten: Das unterscheidet sie vom Tanzen.
    if (k < 1) {
      const up = Math.abs(Math.sin(k * Math.PI * 6));
      pose.hop = 0.6 * up;
      pose.arms = [[-0.2, -0.35 - 0.35 * up], [-0.2, 0.35 + 0.35 * up]];
    }
    return pose;
  }
  if (act.kind === "release") {
    // Ballon aufpusten, einmal nicht aufgepasst, dann hinterherspringen.
    if (k < 0.34) {
      pose.arms = [[-1.75, 0.3], [-1.75, -0.3]];
      pose.lean = -0.08 * Math.sin(k * 60);
    } else if (k < 0.95) {
      pose.arms = overhead;
      pose.hop = 0.3 * Math.abs(Math.sin(part(k, 0.38, 0.85) * Math.PI * 3));
    }
    return pose;
  }
  if (act.kind === "dance") {
    if (k >= 1) return pose;
    pose.yaw += 4 * Math.PI * ease(k);
    pose.hop = 0.28 * Math.abs(Math.sin(k * Math.PI * 6));
    const wave = Math.sin(k * Math.PI * 6);
    pose.arms = [[-2.4, -0.7 + 0.5 * wave], [-2.4, 0.7 + 0.5 * wave]];
    return pose;
  }
  const path = route(plan, { x, z }, act.item);
  const back = [...path].reverse();
  const [there, home] = act.kind === "steal" ? [0.32, 0.74] : [0.36, 1];
  const leave = act.kind === "steal" ? 0.44 : 0.7;
  if (k < there) {
    const at = along(path, k / there);
    Object.assign(pose, { x: at.x, z: at.z, yaw: at.yaw, stride: at.walked });
    pose.arms = [[-0.5, -0.15], [-0.5, 0.15]];
  } else if (k < leave) {
    Object.assign(pose, path[path.length - 1], { yaw: Math.PI * (x < path[path.length - 1].x ? 0.8 : 1.2) });
    const s = part(k, there, leave);
    if (act.kind === "steal") {
      pose.arms = [[-1.5 - s, 0.15], [-1.5 - s, -0.15]];
      pose.lean = 0.35 * Math.sin(Math.PI * s);
    } else {
      // Ein Schubs, dann der Schreck.
      pose.arms = s < 0.45 ? [[-1.6, 0.5 - 1.6 * s], rest[1]] : cheer;
      pose.lean = 0.3 * Math.sin(Math.PI * part(s, 0, 0.45));
      pose.hop = 0.35 * Math.sin(Math.PI * part(s, 0.45, 1));
    }
  } else if (k < home) {
    const at = along(back, part(k, leave, home));
    Object.assign(pose, { x: at.x, z: at.z, yaw: at.yaw, stride: at.walked });
    pose.arms = act.kind === "steal" ? overhead : [[-0.5, -0.15], [-0.5, 0.15]];
  } else if (act.kind === "steal") {
    // Hält die Beute hoch und bleibt bis zum Vorhang damit stehen.
    pose.arms = overhead;
    pose.hop = 0.22 * Math.abs(Math.sin(part(k, home, 1) * Math.PI * 2));
  }
  return pose;
}

export type ItemState = { holder?: number; tilt: number };
export function itemOf(plan: EyesPlan, item: EyesItem, t: number): ItemState {
  const act = plan.acts.find((a) => a.item === item.id);
  if (!act) return { tilt: 0 };
  const k = clamp01((t - act.t) / act.ms);
  if (act.kind === "steal") return k >= 0.42 ? { holder: act.who, tilt: 0 } : { tilt: 0 };
  // Die Requisite kippt, wippt einmal nach und bleibt liegen.
  const fall = part(k, 0.44, 0.58);
  return { tilt: 1.45 * fall * fall + 0.12 * Math.sin(Math.PI * part(k, 0.58, 0.68)) };
}

// Ort auf der Fahrspur oder nichts, solange das Fahrzeug nicht unterwegs ist.
export function passOf(plan: EyesPlan, pass: EyesPass, t: number) {
  const k = (t - pass.t) / pass.ms;
  if (k <= 0 || k >= 1) return;
  const { half, z } = sets[plan.set].lane;
  // Rechtsverkehr: Wer sich begegnet, fährt auf getrennten Spuren aneinander vorbei.
  return { x: pass.dir * half * (2 * k - 1), z: z + pass.dir * 0.68, rolled: 2 * half * k };
}

export const restTime = 1e7; // alles vorbei: Szenenzeit des letzten Bildes

// Auflösung eines Vergleichs: Vorher und Nachher wechseln sich ab, ohne Bewegung (`moving`) nur ein einziges Mal.
export function showsAfter(elapsed: number, moving: boolean) {
  const n = Math.floor(Math.max(0, elapsed - 700) / swapMs);
  return moving ? n % 2 === 1 : n >= 2;
}

export const replayLead = 600; // Vorhang auf, dann beginnt die Wiederholung

// Szenenzeit der Auflösung: Ereignis und Durchfahrt laufen noch einmal, alles andere zeigt das letzte Bild.
export function replayTime(plan: EyesPlan, target: EyesTarget, elapsed: number) {
  const played = Math.max(0, elapsed - replayLead);
  if (target.type === "act") {
    const act = plan.acts[target.index];
    return Math.min(act.t + act.ms, act.t - 200 + played);
  }
  if (target.type === "pass") {
    // Halbes Tempo ab dem Rand der Kulisse. Bleibt mitten im Bild stehen, damit der Ring etwas zu zeigen hat.
    const pass = plan.passes[target.index];
    return pass.t + Math.min(pass.ms / 2, pass.ms * 0.06 + played * 0.5);
  }
  return restTime;
}
