// Augen auf!: Auflösung als reine Funktion der Zeit (Spec 4.3): Bildausschnitt, Markierungen und Zähltakt. 3D-Bühne,
// 2D-Ersatz und Ton lesen dieselben Werte und bleiben dadurch im Gleichschritt.
import { settleMs, type EyesItem, type EyesKind, type EyesPlan, type EyesTarget, type EyesVehicle } from "../../shared/eyes.ts";
import { colorNames, kindNames, screen, sets, type Shot } from "../../shared/eyesSets.ts";
import type { Show } from "./show.ts";
import { clamp01, ease, passOf, poseOf, replayLead, replayTime, restTime } from "./timeline.ts";

type Box = { x: number; y: number; z: number; w: number; h: number }; // Mitte und Größe in Metern
// `gone`: gestrichelt, hier war etwas. `spot`: Lichtkegel auf dieser Stelle.
export type Mark = Box & { id: string; kind: "ring" | "gone" | "number"; text?: string; spot?: boolean };
export type Solution = Pick<Show, "plan" | "after" | "answer"> & { target: EyesTarget };
// Ausschnitt des Bildes: Mitte in −1..1 wie bei `screen`, `half` = 1 zeigt alles, 0,5 die halbe Breite.
export type Crop = { x: number; y: number; half: number };

const ringLead = 500; // Vorhang auf, dann der Hinweis
const zoomLead = 300;
const zoomMs = 700;
const changeLead = 700; // im Vergleich erst einmal das ganze Vorher

// ---------- Zählen ----------

const countLead = 900;
const countStep = 320;
const countRoom = settleMs - 200 - countLead; // alle Nummern stehen, bevor die Antwort aufleuchtet
// IDs der gezählten Dinge von links nach rechts. Leer, wenn es nichts zu zählen gibt.
export function counted(plan: EyesPlan, target?: EyesTarget): number[] {
  if (target?.type !== "items" || target.ids.length < 2) return [];
  const { shot, slots } = sets[plan.set];
  const left = (id: number) => {
    const item = plan.items.find((i) => i.id === id);
    const slot = slots[item?.at ?? 0];
    return screen(shot, slot.x, slot.y, slot.z).x;
  };
  return [...target.ids].sort((a, b) => left(a) - left(b));
}
// Zeitpunkt der Nummer `i` + 1 von `n`.
export const countAt = (i: number, n: number) => countLead + i * Math.min(countStep, countRoom / Math.max(1, n - 1));
// Wie blass alles Übrige beim Zählen ist, 0..1.
export const fading = (elapsed: number) => ease((elapsed - ringLead) / 300);
// Gezähltes hüpft kurz auf: Vergrößerung zur Zeit `elapsed`.
export function swell(index: number, n: number, elapsed: number) {
  const k = clamp01((elapsed - countAt(index, n)) / 320);
  return 1 + 0.28 * Math.sin(Math.PI * k);
}

// ---------- Orte ----------

// Bodenstücke, die viel niedriger sind als ihr Platz: Sonst schwebte der Ring darüber.
const heights: Partial<Record<EyesKind, number>> = {
  fussball: 0.85, trommel: 1.15, koffer: 0.9, schubkarre: 1, fass: 1.1, schlauchboot: 0.55, segelboot: 1.1,
};
function itemBox(plan: EyesPlan, item: EyesItem): Box {
  const slot = sets[plan.set].slots[item.at];
  const h = heights[item.kind] ?? slot.h;
  return { x: slot.x, y: slot.y + h / 2, z: slot.z, w: slot.w * 1.3, h: h * 1.3 };
}
const vehicleSize: Record<EyesVehicle, readonly [w: number, h: number]> = {
  auto: [2.8, 1.3], bus: [4, 2], fahrrad: [2.7, 1.9], traktor: [2.6, 2], roller: [2.6, 1.6], eiswagen: [3.2, 3],
};
function passBox(plan: EyesPlan, index: number, t: number): Box | undefined {
  const pass = plan.passes[index];
  const at = passOf(plan, pass, t);
  const [w, h] = vehicleSize[pass.kind];
  return at && { x: at.x, y: sets[plan.set].lane.y + h / 2, z: at.z, w: w * 1.15, h: h * 1.25 };
}
function figureBox(plan: EyesPlan, who: number, t: number): Box | undefined {
  const actor = plan.actors.find((a) => a.who === who);
  if (!actor) return;
  const { x, z, hop } = poseOf(plan, actor, t);
  return { x, y: 1.12 + hop, z, w: 1.6, h: 2.6 };
}
// Kopf samt Hut
const hatBox = (figure: Box): Box => ({ ...figure, y: figure.y + 0.55, w: 1.45, h: 1.5 });
const present = <V>(list: readonly (V | undefined)[]) => list.filter((v): v is V => v !== undefined);

// Ereignis zu Ende wiederholt: ab hier stehen Lichtkegel und Name.
const caughtAt = (plan: EyesPlan, index: number) => replayLead + 200 + plan.acts[index].ms;
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

export function marksOf({ plan, after, target, answer }: Solution, elapsed: number, showAfter: boolean): Mark[] {
  if (elapsed < ringLead) return [];
  const t = replayTime(plan, target, elapsed);
  const settled = elapsed >= settleMs;
  const name = settled ? answer?.text : undefined;
  if (target.type === "items") {
    const order = counted(plan, target);
    const ids = order.length ? order : target.ids;
    return ids.flatMap((id, i): Mark[] => {
      const item = plan.items.find((o) => o.id === id);
      if (!item) return [];
      if (!order.length) return [{ ...itemBox(plan, item), id: "ring", kind: "ring", text: name, spot: true }];
      if (elapsed < countAt(i, ids.length)) return [];
      // Ballons bekommen ihre Nummer an die Schnur, sonst verdeckte sie die Farbe. Alles andere trägt sie über sich.
      const slot = sets[plan.set].slots[item.at];
      const y = slot.on === "air" ? slot.y - 0.3 : slot.y + slot.h + 0.25;
      return [{ id: "n" + i, kind: "number", text: String(i + 1), x: slot.x, y, z: slot.z, w: 0, h: 0 }];
    });
  }
  if (target.type === "pass") {
    const box = passBox(plan, target.index, t);
    // Am Rand der Durchfahrt steckt das Fahrzeug noch hinter der Kulisse.
    return box && Math.abs(box.x) < 3.4 ? [{ ...box, id: "ring", kind: "ring", text: name }] : [];
  }
  if (target.type === "act") {
    const box = figureBox(plan, plan.acts[target.index].who, t);
    const caught = elapsed >= caughtAt(plan, target.index);
    return box ? [{ ...box, id: "ring", kind: "ring", text: caught ? answer?.text : undefined, spot: caught }] : [];
  }
  if (target.type === "actor") {
    const box = figureBox(plan, target.who, t);
    return box ? [{ ...hatBox(box), id: "ring", kind: "ring", text: name, spot: true }] : [];
  }
  // Vergleich: In beiden Bildern steht dabei, was es dort zu sehen gibt.
  if (elapsed < changeLead) return [];
  if (target.who !== undefined) {
    const from = figureBox(plan, target.who, restTime);
    const to = after && figureBox(after, target.who, restTime);
    if (!from || !to) return [];
    if (!showAfter) return [{ ...from, id: "ring", kind: "ring", text: "Stand hier" }];
    return [{ ...from, id: "gone", kind: "gone" }, { ...to, id: "ring", kind: "ring", text: "Steht jetzt hier" }];
  }
  const old = plan.items.find((i) => i.id === target.a);
  if (!old) return [];
  const now = target.b === undefined ? undefined : after?.items.find((i) => i.id === target.b);
  if (showAfter && !now) return [{ ...itemBox(plan, old), id: "gone", kind: "gone", text: "Weg!" }];
  const item = showAfter ? now! : old;
  const recolored = now?.kind === old.kind && item.color;
  const text = recolored ? colorNames[recolored].text : upper(kindNames[item.kind].the);
  return [{ ...itemBox(plan, item), id: "ring", kind: "ring", text }];
}

// ---------- Bildausschnitt ----------

const all: Crop = { x: 0, y: 0, half: 1 };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const blend = (a: Crop, b: Crop, k: number): Crop => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), half: mix(a.half, b.half, k) });

// Kleinster Ausschnitt mit Luft um alle Kästen, höchstens `most`-fach vergrößert. Er bleibt immer im Bild und zeigt
// deshalb nie, was neben der Kulisse liegt.
function fit(shot: Shot, boxes: readonly Box[], most: number): Crop {
  if (!boxes.length) return all;
  const ends = boxes.flatMap((b) => [-0.5, 0.5].map((s) => screen(shot, b.x + s * b.w, b.y + s * b.h, b.z)));
  const [left, right] = [Math.min(...ends.map((p) => p.x)), Math.max(...ends.map((p) => p.x))];
  const [low, high] = [Math.min(...ends.map((p) => p.y)), Math.max(...ends.map((p) => p.y))];
  const half = Math.min(1, Math.max(1 / most, (Math.max(right - left, high - low) / 2) * 1.45));
  const hold = (v: number) => Math.min(1 - half, Math.max(half - 1, v));
  // Etwas tiefer als die Mitte, dort steht der Name.
  return { x: hold((left + right) / 2), y: hold((low + high) / 2 - 0.1 * half), half };
}

// Ausschnitt zur Zeit `elapsed`. Ohne Bewegung (`moving`) gibt es statt der Fahrt einen einzigen Schnitt.
export function cropOf({ plan, after, target }: Solution, elapsed: number, moving: boolean): Crop {
  const { shot, slots } = sets[plan.set];
  const go = (from: number, ms = zoomMs) => (moving ? ease((elapsed - from) / ms) : Number(elapsed >= from));
  const t = replayTime(plan, target, elapsed);
  if (target.type === "items") {
    const boxes = plan.items.filter((i) => target.ids.includes(i.id)).map((i) => itemBox(plan, i));
    return blend(all, fit(shot, boxes, boxes.length > 1 ? 1.6 : 2.2), go(zoomLead));
  }
  if (target.type === "actor") return blend(all, fit(shot, present([figureBox(plan, target.who, t)]), 2), go(zoomLead));
  if (target.type === "pass") {
    const box = passBox(plan, target.index, t);
    // Der Schwenk folgt dem Fahrzeug. Ohne Bewegung steht das Bild über der ganzen Strecke.
    return blend(all, fit(shot, present([box && (moving ? box : { ...box, x: 0, w: 8 })]), 1.7), go(zoomLead));
  }
  if (target.type === "act") {
    const act = plan.acts[target.index];
    const home = figureBox(plan, act.who, act.t);
    if (!home) return all;
    // Erst der ganze Schauplatz: Platz, Weg zum Tisch und Luft nach oben für Bälle und Ballon. Dann die Figur.
    const goal = act.item === undefined ? undefined : slots[plan.items.find((i) => i.id === act.item)?.at ?? 0];
    const wide = fit(shot, [{ ...home, y: 1.6, h: 3.4 }, ...(goal ? [{ ...goal, y: 1.6, h: 3.4 }] : [])], 1.8);
    const close = fit(shot, present([figureBox(plan, act.who, restTime)]), 2.1);
    return blend(blend(all, wide, go(zoomLead)), close, go(caughtAt(plan, target.index)));
  }
  const places =
    target.who !== undefined
      ? [figureBox(plan, target.who, restTime), after && figureBox(after, target.who, restTime)]
      : plan.items.filter((i) => i.id === target.a).map((i) => itemBox(plan, i));
  return blend(all, fit(shot, present(places), 2.2), go(changeLead));
}

// Ist das Bild breiter oder schmaler als 16:9, zeigt es an den Seiten bzw. oben und unten mehr.
export function margins(width: number, height: number) {
  const wide = width / height / (16 / 9);
  return { x: Math.min(1, 1 / wide), y: Math.min(1, wide) };
}
// Kasten in CSS-Pixeln eines Bildes von `width` × `height`.
export function locate(shot: Shot, box: Box, crop: Crop, width: number, height: number) {
  const edge = margins(width, height);
  const at = (x: number, y: number) => {
    const p = screen(shot, x, y, box.z);
    return {
      x: ((((p.x - crop.x) * edge.x) / crop.half) * 0.5 + 0.5) * width,
      y: (0.5 - (((p.y - crop.y) * edge.y) / crop.half) * 0.5) * height,
    };
  };
  const low = at(box.x - box.w / 2, box.y - box.h / 2);
  const high = at(box.x + box.w / 2, box.y + box.h / 2);
  return { ...at(box.x, box.y), w: high.x - low.x, h: low.y - high.y };
}
