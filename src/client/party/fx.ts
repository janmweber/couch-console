// Ebbe & Flut: Ringe und Teilchen zu dem, was auf dem Brett passiert (Spec 4.1). Alles folgt rein aus der Ansicht und der Zeit
// in der Phase, nichts merkt sich etwas: So stimmt das Bild auch nach dem Wiederverbinden, und in der Pause steht es einfach.
// Die 3D-Szene zeigt beides, die 2D-Karte nur die Ringe. Ohne `three`, denn auch das Handy lädt diese Datei.
import {
  boards,
  eventMs,
  flyMs,
  ranking,
  shiftMs,
  swapMs,
  whirlMs,
  type PartyNode,
  type PartyView,
} from "../../shared/party.ts";
import { towerSpots, type TowerId } from "../../shared/partyBoards/harbor.ts";
import { buildAt, centerOf, clamp, hash, smooth, type Spot } from "./motion.ts";
import { rushStarts, seatColor } from "./parts.tsx";

export type Shape = "confetti" | "star" | "dot" | "coin";
// Fester Vorrat, zusammen höchstens 200 Teilchen (Spec 4.4)
export const stock: Record<Shape, number> = { confetti: 80, star: 50, dot: 40, coin: 30 };
export type Bit = Spot & { shape: Shape; size: number; color: string; turn: number };
export type Pulse = Spot & { r: number; power: number; color: string; dome: boolean }; // Ring am Boden oder Kuppel um die Figur
export type Places = { seat(seat: number): Spot; pearl(node: PartyNode): Spot }; // wo jemand gerade steht und wo die Perle liegt

const gold = "#ffd23f",
  ice = "#8fe3ff",
  violet = "#b06bd8",
  ember = "#ff7a3c";
const foam = ["#ffffff", "#d8f6ff", "#9fe4f2"],
  grit = ["#cbb79c", "#a89078", "#e2d3bb"],
  sparks = ["#fff3c4", gold, "#ffb63c"];
const paper = [gold, "#ff6b5e", "#3fd0c4", "#7b61ff", "#fffaf0", "#ff8fc4"];
const feastMs = 9_000; // so lange regnet es im Endstand Konfetti

type Burst = {
  n: number;
  colors: readonly string[];
  from?: number; // ms in der Phase
  life?: number;
  lag?: number; // höchster zufälliger Verzug
  speed?: number; // zur Seite, m/s
  up?: number;
  fall?: number;
  size?: number;
};
const styles: Record<Shape, Required<Omit<Burst, "n" | "colors" | "from">>> = {
  confetti: { life: 2_000, lag: 180, speed: 4.2, up: 9, fall: 2.2, size: 0.2 },
  star: { life: 800, lag: 140, speed: 2.8, up: 4, fall: 4, size: 0.3 },
  dot: { life: 700, lag: 120, speed: 2.8, up: 4.6, fall: 9, size: 0.2 },
  coin: { life: 800, lag: 160, speed: 2.4, up: 4.6, fall: 9, size: 0.3 },
};

// calm: weniger Bewegung gewünscht. Dann bleibt je Ort ein ruhiger Ring stehen, solange die Phase dauert.
export function fxOf(game: PartyView, since: number, places: Places, calm = false): { bits: Bit[]; pulses: Pulse[] } {
  const bits: Bit[] = [],
    pulses: Pulse[] = [];
  const { phase, effect, board } = game;
  const above = ({ x, y, z }: Spot, high: number): Spot => ({ x, y: y + high, z });
  const ground = (node: PartyNode) => centerOf(board.id, node);
  const towerFoot = (id: TowerId): Spot => ({ x: towerSpots[id].x, y: 0, z: towerSpots[id].z });

  function ring({ x, y, z }: Spot, color: string, from = 0, { life = 520, r = 1.9, dome = false } = {}) {
    if (calm) {
      if (!pulses.some((p) => p.x === x && p.z === z)) pulses.push({ x, y, z, color, r: 1.15, power: 0.85, dome: false });
      return;
    }
    const k = (since - from) / life;
    if (k > 0 && k < 1) pulses.push({ x, y, z, color, r: r * (1 - 0.7 * (1 - k) ** 2), power: 1 - k * k, dome });
  }
  // Jeder Schwarm streut anders. Dafür müssen alle Aufrufe einer Phase in jedem Bild in derselben Folge kommen.
  let swarm = 0;
  function burst(shape: Shape, at: Spot, options: Burst) {
    const { n, colors, from = 0, life, lag, speed, up, fall, size } = { ...styles[shape], ...options };
    const seed = 31 * ++swarm;
    if (calm) return;
    for (let i = 0; i < n; i++) {
      const s = seed + i;
      const ms = since - from - lag * hash(s + 0.9);
      const k = ms / life;
      if (k <= 0 || k >= 1) continue;
      const age = ms / 1_000,
        drag = (1 - Math.exp(-2 * age)) / 2, // Schwung, der nachlässt
        a = hash(s) * 2 * Math.PI,
        far = speed * (0.35 + 0.65 * hash(s + 0.3)) * drag;
      bits.push({
        shape,
        x: at.x + Math.sin(a) * far,
        y: at.y + up * (0.55 + 0.45 * hash(s + 0.6)) * drag - 0.5 * fall * age * age,
        z: at.z + Math.cos(a) * far,
        size: size * Math.min(1, k * 7) * (1 - k ** 3),
        color: colors[i % colors.length],
        turn: s + age * (shape === "star" ? 2 : 9),
      });
    }
  }
  // Fliegt im Bogen von einer Person zur anderen.
  function toss(a: Spot, b: Spot, n: number, from: number, shape: Shape = "coin", size = 0.32, color = gold) {
    if (calm) return;
    const high = Math.min(3.8, 1.2 + 0.18 * Math.hypot(b.x - a.x, b.z - a.z));
    for (let i = 0; i < n; i++) {
      const k = (since - from - i * 65) / 620;
      if (k <= 0 || k >= 1) continue;
      const wide = 0.7 * (hash(i + 3) - 0.5) * Math.sin(Math.PI * k);
      bits.push({
        shape,
        x: a.x + (b.x - a.x) * k + wide,
        y: a.y + (b.y - a.y) * k + 0.9 + 4 * k * (1 - k) * high,
        z: a.z + (b.z - a.z) * k + wide,
        size: size * Math.min(1, k * 8, (1 - k) * 8),
        color,
        turn: k * 9 + i,
      });
    }
  }
  // Münzen fallen einer Person zu.
  function gain(at: Spot, n: number, from = 0, lag = 85) {
    if (calm) return;
    for (let i = 0; i < n; i++) {
      const k = (since - from - i * lag) / 420;
      if (k <= 0 || k >= 1) continue;
      const a = i * 2.4;
      bits.push({ shape: "coin", x: at.x + 0.3 * Math.sin(a), y: at.y + 1.3 + 2 * (1 - k * k), z: at.z + 0.3 * Math.cos(a), size: 0.32 * Math.min(1, k * 6, (1 - k) * 6), color: gold, turn: k * 8 + i });
    }
  }
  const lose = (at: Spot, n: number, from = 0) => burst("coin", above(at, 1.2), { n, colors: [gold], from });
  const cheer = (at: Spot, n: number, from: number) => burst("confetti", above(at, 1.4), { n, colors: paper, from });

  switch (phase) {
    case "round": {
      if (!rushStarts(game)) break;
      // Der Endspurt läuft als Welle von West nach Ost über alle Felder, die jetzt doppelt zählen.
      const doubled = [...boards[board.id].fields.values()].filter((f) => f.kind === "blue" || f.kind === "red");
      if (calm) break;
      for (const { x, y, z, kind } of doubled) {
        const k = (since - 300 - (x + 13) * 50) / 900;
        if (k > 0 && k < 1) bits.push({ shape: "star", x, y: y + 0.3 + 1.3 * k, z, size: 1.1 * Math.sin(Math.PI * k), color: kind === "blue" ? gold : ember, turn: k * 2 });
      }
      break;
    }
    case "item":
    case "field":
    case "shop":
      if (effect) effects(effect);
      break;
    case "pearl": {
      if (effect?.kind !== "pearl") break;
      const from = places.pearl(effect.from),
        to = places.pearl(effect.to);
      ring(places.seat(effect.seat), gold, 200, { life: 700, r: 2.4 });
      burst("star", above(from, 0.8), { n: 18, colors: sparks, from: 250, speed: 4, life: 950 });
      cheer(from, 44, 280);
      cheer(places.seat(effect.seat), 30, 420);
      // Danach leuchtet die Perle neu auf, auf der Insel an ihrem nächsten Platz.
      ring(to, "#ffe9b0", 1_800, { life: 600, r: 2.2 });
      burst("star", above(to, 0.7), { n: 14, colors: sparks, from: 1_800, life: 650 });
      break;
    }
    case "tower":
      // Münzen und Glitzer am Turm zeichnet die Hafen-Kulisse selbst.
      if (effect?.kind !== "tower" || !effect.level || (!effect.taken && effect.level === effect.was)) break;
      ring(towerFoot(effect.tower), seatColor(effect.seat), buildAt, { life: 700, r: 3.4 });
      burst("confetti", above(towerFoot(effect.tower), 2.6), { n: effect.taken ? 50 : 24, colors: [seatColor(effect.seat), gold, "#fffaf0"], from: buildAt, life: 1_150 });
      break;
    case "fly":
      if (effect?.kind !== "fly") break;
      burst("dot", ground(effect.from), { n: 12, colors: grit, from: 220, up: 2 });
      ring(ground(effect.to), seatColor(effect.seat), flyMs - 420, { life: 400 });
      break;
    case "shift":
      shifts();
      break;
    case "clash": {
      const { rolls, winner, seats } = game.duel ?? {};
      if (!rolls || !seats) break;
      if (winner === undefined) for (const seat of seats) ring(places.seat(seat), "#ffffff", 750);
      else {
        ring(places.seat(winner), gold, 750, { life: 700, r: 2.6 });
        cheer(places.seat(winner), 40, 800);
      }
      break;
    }
    case "duel":
      for (const seat of game.duel?.seats ?? []) for (const from of [0, 260]) ring(places.seat(seat), seatColor(seat), from, { life: 600, r: 2.4 });
      break;
    case "payout":
      for (const { seat, coins, place, score } of game.bonus?.ranks ?? []) {
        if (coins) gain(places.seat(seat), Math.min(6, coins), 300);
        if (place === 1 && score) ring(places.seat(seat), gold, 250, { life: 700, r: 2.4 });
      }
      break;
    case "awards": {
      const seats = game.awards?.at(-1)?.seats ?? [];
      for (const seat of seats) {
        ring(places.seat(seat), gold, 800, { life: 700, r: 2.6 });
        cheer(places.seat(seat), Math.floor(72 / seats.length), 800);
      }
      break;
    }
    case "finished": {
      const first = ranking(game.seats).filter((r) => r.place === 1);
      for (const { who } of first) {
        ring(places.seat(who.seat), gold, 200, { life: 900, r: 3 });
        burst("star", above(places.seat(who.seat), 1.5), { n: Math.floor(40 / first.length), colors: sparks, from: 250, up: 7, speed: 4, life: 1_300 });
      }
      if (calm || since > feastMs) break;
      for (let i = 0; i < stock.confetti; i++) {
        const ms = since - 200 - hash(i) * (feastMs - 4_200);
        const k = ms / 3_800;
        if (k <= 0 || k >= 1) continue;
        bits.push({
          shape: "confetti",
          x: 29 * (hash(i + 0.3) - 0.5) + 0.5 * Math.sin(ms / 420 + i),
          y: 11.5 * (1 - k),
          z: 15 * (hash(i + 0.6) - 0.5) + 0.3 * Math.cos(ms / 380 + i),
          size: 0.34 * Math.min(1, k * 10, (1 - k) * 10),
          color: paper[i % paper.length],
          turn: ms / 190 + i,
        });
      }
      break;
    }
  }
  return { bits, pulses };

  // Schild-Abwehr: Kuppel und drei Ringe laufen nach außen, der Angriff prallt in Splittern ab.
  function guard(at: Spot) {
    ring(at, ice, 100, { life: 650, r: 1.7, dome: true });
    for (const from of [120, 300, 480]) ring(at, ice, from, { life: 620, r: 2.8 });
    burst("star", above(at, 0.9), { n: 18, colors: ["#ffffff", ice, "#4db8e8"], from: 130, speed: 6, up: 3 });
  }

  function effects(e: NonNullable<PartyView["effect"]>) {
    switch (e.kind) {
      case "coins": {
        const at = places.seat(e.seat),
          n = Math.min(8, Math.abs(e.amount));
        if (e.amount > 0) gain(at, n);
        else if (n) lose(at, n);
        if (e.amount) ring(at, e.amount > 0 ? gold : "#ff6b5e", 0, { life: 450, r: 1.6 });
        break;
      }
      case "rain":
        for (const { seat } of game.seats) {
          gain(places.seat(seat), seat === e.seat ? 9 : 5, 150 + 70 * (seat % 4), seat === e.seat ? 130 : 210);
          ring(places.seat(seat), gold, 350, { life: 700 });
        }
        break;
      case "dues":
        for (const { seat, amount } of e.paid) {
          if (e.good) gain(places.seat(seat), Math.min(7, amount), 250);
          else lose(places.seat(seat), Math.min(7, amount), 250);
          ring(places.seat(seat), e.good ? gold : "#ff6b5e", 200);
        }
        break;
      case "buy":
      case "gift":
      case "price":
      case "tariff":
        ring(places.seat(e.seat), gold);
        burst("star", above(places.seat(e.seat), 1.5), { n: 12, colors: sparks, from: 80 });
        break;
      case "shield":
        for (const from of [0, 260]) ring(places.seat(e.seat), ice, from, { life: 650 });
        burst("star", places.seat(e.seat), { n: 14, colors: ["#ffffff", ice], from: 120, speed: 1.8, up: 5.5, fall: 2, life: 950 });
        break;
      case "curse": {
        const at = places.seat(e.target);
        if (e.blocked) {
          guard(at);
          break;
        }
        ring(at, violet, 620, { life: 600 });
        if (calm) break;
        // Lila Tropfen ziehen sich um das Opfer zusammen.
        for (let i = 0; i < 18; i++) {
          const k = (since - 22 * i) / 720;
          if (k <= 0 || k >= 1) continue;
          const a = i * 2.4 + 4 * k,
            r = 1.9 * (1 - smooth(k)) + 0.25;
          bits.push({ shape: "dot", x: at.x + r * Math.sin(a), y: at.y + 0.2 + 1.7 * (1 - k), z: at.z + r * Math.cos(a), size: 0.26 * Math.min(1, k * 5, (1 - k) * 5), color: i % 3 ? violet : "#9bd45f", turn: 0 });
        }
        break;
      }
      case "whirl":
        [e.from, e.to].forEach((node, i) => whirl(ground(node), (i * whirlMs) / 2));
        ring(ground(e.to), gold, whirlMs / 2 + 550, { life: 560, r: 2.4 });
        break;
      case "swap":
        for (const { seat, from, to } of e.moved) {
          burst("dot", ground(from), { n: 8, colors: grit, from: 280, up: 2.4 });
          ring(ground(to), seatColor(seat), swapMs - 430, { life: 400 });
        }
        break;
      case "steal": {
        const victim = places.seat(e.from),
          thief = places.seat(e.seat);
        if (e.blocked) {
          guard(victim);
          break;
        }
        for (const from of [0, 200]) ring(victim, violet, from, { life: 560, r: 2.2 });
        burst("star", above(victim, 1), { n: 10, colors: [violet, "#e2c4f5"], speed: 4.5, up: 2.5 });
        if (e.loot === "pearl") toss(victim, thief, 1, 420, "dot", 0.7, "#fff4dc");
        else toss(victim, thief, Math.min(10, e.amount), 380);
        ring(thief, gold, 1_050);
        burst("star", above(thief, 1.4), { n: 12, colors: sparks, from: 1_050 });
        break;
      }
      case "raid": {
        const foot = towerFoot(e.tower);
        if (e.blocked) {
          guard(places.seat(e.from));
          for (const from of [120, 300]) ring(foot, ice, from, { life: 700, r: 3.4 });
          break;
        }
        // Der Turm erbebt: Staub und Brocken stieben aus dem Sockel.
        ring(foot, violet, 0, { life: buildAt, r: 2.6 });
        ring(foot, ember, buildAt, { life: 700, r: 3.8 });
        burst("dot", above(foot, 0.7), { n: 36, colors: grit, from: buildAt, speed: 7, up: 6, size: 0.32, life: 900 });
        break;
      }
    }
  }

  // Goldene Funken laufen auf Schraubenbahnen durch den Strudel.
  function whirl(at: Spot, from: number) {
    const ms = since - from,
      open = clamp(ms / 200) * clamp((whirlMs / 2 - 60 - ms) / 220);
    if (calm || open <= 0) return;
    for (let i = 0; i < 20; i++) {
      const k = (ms / 850 + i / 20) % 1,
        a = i * 2.4 + ms / 130,
        r = 0.45 + 0.85 * k;
      bits.push({ shape: "star", x: at.x + r * Math.sin(a), y: at.y + 0.1 + 1.6 * k, z: at.z + r * Math.cos(a), size: 0.3 * open * Math.sin(Math.PI * k), color: sparks[i % sparks.length], turn: a });
    }
  }

  function shifts() {
    if (effect?.kind === "tide") {
      const share = Math.min(14, Math.floor(20 / Math.max(1, effect.moved.length)));
      for (const { from, to } of effect.moved) {
        burst("dot", ground(from), { n: share, colors: foam, from: 60, size: 0.26, up: 6 });
        burst("dot", ground(to), { n: share, colors: foam, from: shiftMs - 1_150, up: 3 });
        ring(ground(to), "#ffffff", shiftMs - 1_100, { life: 600 });
      }
      // Gischt über der Sandbank, wenn das Meer steigt
      if (!effect.moved.length && board.id === "island" && board.tide === "flood")
        for (const f of boards.island.fields.values()) if (f.zone === "sand") burst("dot", ground(f.id), { n: 10, colors: foam, from: 700, lag: 1_000, up: 3.4 });
    }
    if (effect?.kind !== "rumble" || calm) return;
    // Staubfahne hinter allen, die abrutschen
    const fade = clamp((since - 700) / 200) * clamp((2_300 - since) / 250);
    const n = Math.floor(stock.dot / Math.max(1, effect.moved.length));
    if (fade > 0)
      for (const { seat } of effect.moved) {
        const at = places.seat(seat);
        for (let i = 0; i < n; i++) {
          const k = (since / 480 + i / n) % 1,
            a = i * 2.4;
          bits.push({ shape: "dot", x: at.x + 0.9 * k * Math.sin(a), y: at.y + 0.08 + 0.7 * k, z: at.z + 0.9 * k * Math.cos(a), size: 0.34 * fade * Math.sin(Math.PI * k), color: grit[i % grit.length], turn: 0 });
        }
      }
  }
}

// Kurzer Stoß der Kamera in m, wenn jemand klaut, ein Schild abwehrt oder ein Turm sabotiert wird
export function joltAt({ phase, effect }: PartyView, since: number) {
  if (phase !== "field" && phase !== "item") return 0;
  if (!effect || !("blocked" in effect)) return 0;
  const hit = (from: number, life: number, power: number) => (since < from ? 0 : power * clamp(1 - (since - from) / life) ** 2);
  if (effect.blocked) return hit(120, 380, 0.05);
  if (effect.kind === "raid") return hit(buildAt, Math.min(700, eventMs - buildAt), 0.1);
  return effect.kind === "steal" ? hit(0, 320, 0.045) : 0;
}
