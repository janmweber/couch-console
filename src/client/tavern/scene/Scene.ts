import * as T from "three";
import { handSize } from "../../../shared/tavern/deck.ts";
import { diceEach, matchesFace, startLives } from "../../../shared/tavern/dice.ts";
import type { DiceVariant, TavernView } from "../../../shared/tavern/types.ts";
import { kit } from "../../hunt/models.ts";
import { colors } from "../../duel/Booths.tsx";
import type { SceneInput } from "../TavernScreen.tsx";
import { buildBar } from "./Bar.ts";
import { Rig, type Shot } from "./Camera.ts";
import { inward, overviewDistance, pile, seatDistance, seatSpot, stage, tableCard, tableTop } from "./layout.ts";
import { patron, type Patron, type Pose } from "./Patrons.ts";
import { bottleKit, bulletKit, cardKit, cup, diceKit, revolver, type Gun } from "./Props.ts";
import { holeCards, maxBullets } from "../../../shared/tavern/poker.ts";

const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const deg = Math.PI / 180;

type Seat = {
  seat: number;
  angle: number;
  patron: Patron;
  gun: Gun;
  fan: T.Mesh[];
  rest: { pos: T.Vector3; quat: T.Quaternion };
  // Abstand Kopfmitte → Revolver-Mittelpunkt beim Anlegen (Mündung an der Schläfe).
  reach: number;
  // Würfelbluff: Becher, fünf Würfel darunter und zwei Giftflaschen.
  cup?: T.Object3D;
  dice: T.Mesh[];
  bottles: T.Object3D[];
  // Kugelpoker: Patronen als Einsatz vor dem Platz.
  bullets: T.Object3D[];
};

// TV-Szene. `read` liefert die öffentliche Host-Ansicht; die Szene hält keinen eigenen Spielzustand.
export function mount(canvas: HTMLCanvasElement, read: () => SceneInput, plates: Map<number, HTMLDivElement>) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(28, 1, 0.1, 80);
  const rig = new Rig(camera);
  const k = kit(true);
  const scenery = kit();
  const bar = buildBar(scene, scenery);
  const cards = cardKit();
  const dieKit = diceKit();
  const glass = bottleKit();
  const ammo = bulletKit();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const v = new T.Vector3();

  // Plätze, einmal pro Partie aufgebaut (Tischplätze ändern sich in einer Partie nicht).
  // Kopfbreite je Figur messen; der Lauf (Mündung ~0,7 vor dem Revolver-Mittelpunkt) zeigt zur Kopfmitte.
  function temple(p: Patron) {
    p.root.updateMatrixWorld(true);
    const size = new T.Box3().setFromObject(p.head).getSize(new T.Vector3());
    return Math.min(size.x, size.z) / 2 + 0.62;
  }

  const first = read().game;
  const n = first.seats.length;
  const diceMode = first.mode === "dice";
  const pokerMode = first.mode === "poker";
  const liesMode = !!first.deck?.lies; // Lügen ohne Revolver: keine Waffen auf dem Tisch
  // Echtes Deck: bis zu 27 Handkarten – auf dem Tisch liegt ein Fächer von höchstens neun, der Stapel wächst höher.
  const fanSize = pokerMode ? holeCards : first.deck?.full || liesMode ? 9 : handSize;
  const seats: Seat[] = first.seats.map((s, i) => {
    const spot = seatSpot(i, n);
    const p = patron(k, s.character, spot.angle, colors[i % colors.length]);
    p.root.position.set(spot.x, 0, spot.z);
    scene.add(p.root);
    const gun = revolver(k);
    const inw = inward(spot.angle);
    const side = { x: Math.cos(spot.angle), z: Math.sin(spot.angle) };
    // Liegt weit innen auf dem Tisch, seitlich neben dem Fächer (für alle Plätze in dieselbe Drehrichtung
    // versetzt), damit er weder die eigene Figur noch die Nachbarn verdeckt.
    const d = seatDistance - 1.7;
    gun.root.position.set(
      Math.sin(spot.angle) * d + side.x * 0.7,
      tableTop + 0.07,
      -Math.cos(spot.angle) * d + side.z * 0.7,
    );
    gun.root.rotation.set(0, Math.atan2(inw.x, inw.z) + 1.1, Math.PI / 2, "YXZ");
    gun.root.visible = !diceMode && !liesMode;
    scene.add(gun.root);
    let cupMesh: T.Object3D | undefined;
    const dice: T.Mesh[] = [];
    const bottles: T.Object3D[] = [];
    if (diceMode) {
      cupMesh = cup(k);
      scene.add(cupMesh);
      for (let j = 0; j < diceEach; j++) {
        const d = dieKit.die();
        d.visible = false;
        scene.add(d);
        dice.push(d);
      }
      for (let j = 0; j < startLives; j++) {
        const b = glass.bottle();
        scene.add(b);
        bottles.push(b);
      }
    }
    const ammoRow = Array.from({ length: pokerMode ? maxBullets : 0 }, () => {
      const b = ammo.bullet();
      b.visible = false;
      scene.add(b);
      return b;
    });
    const fan = Array.from({ length: diceMode ? 0 : fanSize }, () => {
      const c = cards.card();
      scene.add(c);
      return c;
    });
    return {
      seat: s.seat,
      angle: spot.angle,
      patron: p,
      gun,
      fan,
      rest: { pos: gun.root.position.clone(), quat: gun.root.quaternion.clone() },
      reach: temple(p),
      cup: cupMesh,
      dice,
      bottles,
      bullets: ammoRow,
    };
  });
  const bySeat = new Map(seats.map((s) => [s.seat, s]));
  const pileCards = Array.from({ length: pokerMode || diceMode ? 0 : first.deck?.full || liesMode ? 32 : 20 }, () => {
    const c = cards.card();
    scene.add(c);
    return c;
  });
  const stageCards = Array.from({ length: 3 }, () => {
    const c = cards.card();
    scene.add(c);
    return c;
  });
  // Kugelpoker: fünf Gemeinschaftskarten an der freien Vorderkante.
  const boardCards = Array.from({ length: pokerMode ? 5 : 0 }, () => {
    const c = cards.card();
    c.visible = false;
    scene.add(c);
    return c;
  });
  const stand = cards.stand(first.deck?.tableRank ?? "ace");
  // Liegt offen in der Tischmitte, damit sie niemanden verdeckt.
  stand.scale.set(1.45, 1, 1.45);
  stand.position.set(tableCard.x, tableTop + 0.012, tableCard.z);
  scene.add(stand);
  const flashLight = new T.PointLight("#ffb060", 0, 6, 1.5);
  scene.add(flashLight);

  function fanSpot(s: Seat, j: number, count: number) {
    const inw = inward(s.angle);
    const side = { x: Math.cos(s.angle), z: Math.sin(s.angle) };
    const d = seatDistance - 1.25;
    const tight = count > 5; // große Hand: enger gefächert
    const o = (j - (count - 1) / 2) * (tight ? 0.13 : 0.2);
    return {
      x: Math.sin(s.angle) * d + side.x * o,
      z: -Math.cos(s.angle) * d + side.z * o,
      rot: Math.atan2(inw.x, inw.z) + (j - (count - 1) / 2) * (tight ? 0.08 : 0.14),
    };
  }

  function progress(game: TavernView, at: number, now: number) {
    const beat = game.beat;
    if (!beat) return 1;
    const extra = game.paused ? 0 : now - at;
    return clamp01((beat.elapsed + extra) / beat.ms);
  }

  const shotsOf = (game: TavernView) => game.deck?.shots ?? game.poker?.shots ?? [];
  // Laufender Schuss der Auflösung: bei Klick/Peng der gerade entschiedene, sonst der nächste offene.
  function current(game: TavernView) {
    const shots = shotsOf(game);
    const kind = game.beat?.kind;
    if (game.phase !== "resolve") return;
    return kind === "click" || kind === "bang" ? shots.filter((x) => x.result).at(-1) : shots.find((x) => !x.result);
  }
  const atOpponent = (x?: { shooter: number; target?: number }) =>
    !!x && x.target !== undefined && x.target !== x.shooter;

  // Wohin ein Schütze zielt: Kopf des Ziels, solange es geheim ist die Tischmitte.
  function aimTarget(game: TavernView, seat: number): T.Vector3 | undefined {
    if (game.phase === "aim" && (game.actors.includes(seat) || game.deck?.shots?.some((x) => x.shooter === seat)))
      return new T.Vector3(0, tableTop + 0.9, 0);
    const cur = current(game);
    if (cur?.shooter === seat && atOpponent(cur)) return bySeat.get(cur.target!)?.patron.head.getWorldPosition(new T.Vector3());
  }

  function pose(game: TavernView, seat: number, p: number): Pose {
    const s = game.seats.find((x) => x.seat === seat)!;
    const beat = game.beat;
    const shot = shotsOf(game).find((x) => x.target === seat && x.shooter === seat);
    if (!s.alive) return s.out === "poison" ? "poisoned" : "dead";
    if (game.phase === "finished") return game.winner === seat ? "cheer" : "idle";
    if (game.mode === "poker") {
      const cur = current(game);
      if (shot && game.phase === "trigger") return "gun";
      if (game.phase === "resolve" && cur?.shooter === seat) {
        if (beat?.kind === "fold") return "play";
        if (beat?.kind === "load" || beat?.kind === "spin" || beat?.kind === "suspense") return "gun";
        if (beat?.kind === "click") return p < 0.25 ? "gun" : "relief";
      }
      if (beat?.seat === seat && p < 1 && (beat.kind === "bet" || beat.kind === "fold")) return "play";
      if (game.phase === "reveal" && beat?.kind === "verdict" && game.poker?.showdown?.winners?.includes(seat)) return "relief";
      if (game.phase === "turn" && game.actors[0] === seat) return "turn";
      return "idle";
    }
    if (game.mode === "dice") {
      if (game.phase === "resolve" && beat?.seat === seat) {
        if (beat.kind === "drink") return "drink";
        if (beat.kind === "survive") return "relief";
      }
      if (game.phase === "reveal" && beat?.kind === "accuse" && game.dice?.reveal?.caller === seat) return "accuse";
      if (game.phase === "turn" && beat?.kind === "bid" && beat.seat === seat && p < 1) return "play";
      if (game.phase === "turn" && game.actors[0] === seat) return "turn";
      return "idle";
    }
    if (shot && game.phase === "trigger") return "gun";
    if (aimTarget(game, seat)) return "aim";
    const cur = current(game);
    if (game.phase === "resolve" && cur && atOpponent(cur) && cur.target === seat && beat?.kind === "click")
      return p < 0.25 ? "turn" : "relief";
    if (game.phase === "resolve" && beat?.seat === seat && cur?.shooter === seat) {
      if (beat.kind === "spin" || beat.kind === "suspense") return "gun";
      if (beat.kind === "click") return p < 0.25 ? "gun" : "relief";
    }
    if (game.phase === "reveal" && beat?.kind === "accuse" && game.deck?.reveal?.accuser === seat) return "accuse";
    if (game.phase === "turn" && beat?.kind === "play" && beat.seat === seat && p < 1) return "play";
    if (game.phase === "turn" && game.actors[0] === seat) return "turn";
    return "idle";
  }

  function shotFor(game: TavernView, aspect: number, t: number): { shot: Shot; tint: number } {
    const beat = game.beat;
    const overview: Shot = {
      target: new T.Vector3(0, tableTop + 0.25, 0.35),
      distance: overviewDistance(aspect, n),
      elevation: 42 * deg,
      azimuth: 0,
    };
    const head = (seat?: number) => {
      const s = seat === undefined ? undefined : bySeat.get(seat);
      if (!s) return new T.Vector3(0, 2, 0);
      return s.patron.head.getWorldPosition(new T.Vector3());
    };
    const roulette = (seat?: number): Shot => {
      const s = seat === undefined ? undefined : bySeat.get(seat);
      return {
        target: head(seat).add(new T.Vector3(0, -0.15, 0)),
        distance: 4.6,
        elevation: 14 * deg,
        azimuth: s ? -s.angle * 0.55 : 0,
      };
    };
    // Gruppe: mehrere halten gleichzeitig den Revolver (Teufel) oder zielen (Chaos).
    const group: Shot = {
      target: new T.Vector3(0, tableTop + 0.55, -0.3),
      distance: overview.distance * 0.8,
      elevation: 30 * deg,
      azimuth: motion.matches ? 0 : Math.sin(t * 0.25) * 0.12,
    };
    const lifted = game.dice?.reveal;
    if (game.phase === "reveal" && lifted) {
      if (beat?.kind === "accuse") {
        const s = bySeat.get(lifted.bid.seat);
        return {
          shot: {
            target: head(lifted.bid.seat).lerp(new T.Vector3(0, tableTop, 0), 0.35),
            distance: 7,
            elevation: 30 * deg,
            azimuth: -(s?.angle ?? 0) * 0.3,
          },
          tint: 0.4,
        };
      }
      // Zählen: steil von oben, alle Becher und Würfel im Bild.
      return {
        shot: { target: new T.Vector3(0, tableTop, -0.25), distance: overview.distance * 0.86, elevation: 58 * deg, azimuth: 0 },
        tint: 0.45,
      };
    }
    if (game.mode === "dice" && game.phase === "resolve" && beat?.seat !== undefined) {
      const s = bySeat.get(beat.seat);
      return {
        shot: { target: head(beat.seat).add(new T.Vector3(0, -0.3, 0)), distance: 6.2, elevation: 20 * deg, azimuth: s ? -s.angle * 0.5 : 0 },
        tint: 0.9,
      };
    }
    const cur = current(game);
    if (cur && atOpponent(cur)) {
      // Zweier: Schütze und Ziel im Bild, Kamera auf der Seite des Betrachters.
      const a = head(cur.shooter),
        b = head(cur.target);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const d = b.clone().sub(a);
      let nx = -d.z,
        nz = d.x;
      if (nz < 0) [nx, nz] = [-nx, -nz];
      const azimuth = Math.max(-0.9, Math.min(0.9, Math.atan2(nx, nz)));
      return {
        shot: {
          target: mid.add(new T.Vector3(0, -0.25, 0)),
          distance: Math.max(5.2, a.distanceTo(b) * 1.35 + 2.2),
          elevation: 16 * deg,
          azimuth,
        },
        tint: 0.8,
      };
    }
    if (game.phase === "reveal" && beat?.kind === "devil")
      return {
        shot: { target: new T.Vector3(stage.x, tableTop + 1, stage.z - 0.3), distance: 6.2, elevation: 24 * deg, azimuth: 0 },
        tint: 0.7,
      };
    if (game.phase === "reveal" && beat?.kind === "chaos") return { shot: group, tint: 0.6 };
    if (game.phase === "aim") return { shot: group, tint: 0.6 };
    if (game.phase === "trigger" && shotsOf(game).length > 1) return { shot: group, tint: 0.7 };
    // Kugelpoker-Showdown: steil von oben, Handkarten aller Plätze und die Mitte im Bild.
    if (game.mode === "poker" && game.phase === "reveal")
      return {
        shot: { target: new T.Vector3(0, tableTop, -0.1), distance: overview.distance * 0.86, elevation: 56 * deg, azimuth: 0 },
        tint: 0.45,
      };
    if (game.phase === "reveal") {
      const r = game.deck?.reveal;
      if (beat?.kind === "accuse" && r)
        return {
          shot: {
            target: head(r.seat).lerp(new T.Vector3(0, tableTop, 0), 0.35),
            distance: 7,
            elevation: 30 * deg,
            azimuth: -(bySeat.get(r.seat)?.angle ?? 0) * 0.3,
          },
          tint: 0.4,
        };
      return {
        shot: { target: new T.Vector3(stage.x, tableTop, stage.z - 0.1), distance: 5.2, elevation: 56 * deg, azimuth: 0 },
        tint: 0.5,
      };
    }
    // Lügen: Stapel aufnehmen und Quartette aus der Tischübersicht.
    if (game.deck?.lies && game.phase === "resolve") return { shot: overview, tint: 0.2 };
    if (game.phase === "trigger") return { shot: roulette(shotsOf(game)[0]?.target), tint: 1 };
    if (game.phase === "resolve") return { shot: roulette(beat?.seat ?? shotsOf(game)[0]?.target), tint: 1 };
    if (game.phase === "finished" && game.winner != null) {
      const s = bySeat.get(game.winner);
      return {
        shot: {
          target: head(game.winner),
          distance: 6.5,
          elevation: 22 * deg,
          azimuth: -(s?.angle ?? 0) * 0.5 + (motion.matches ? 0 : Math.sin(t * 0.3) * 0.35),
        },
        tint: 0.2,
      };
    }
    return { shot: overview, tint: 0 };
  }

  // Namensschilder (mit Trommel und Kugelstand) dürfen keine Figur verdecken – auch nicht in Nahaufnahmen.
  // Jede Figur (samt Stuhl und angelegtem Revolver) und jedes feste HUD-Element wird als Bildschirmrechteck
  // zum Hindernis; das Schild nimmt den freien Platz, der am nächsten am eigenen Kopf liegt.
  type Box = { l: number; t: number; r: number; b: number };
  type Spot = { x: number; y: number; kind: string };
  const overlap = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  const hull = new T.Box3();
  const gunHull = new T.Box3();
  const corner = new T.Vector3();
  function screenBox(b: T.Box3, width: number, height: number): Box | undefined {
    const r: Box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
      if (corner.z > 1) return undefined;
      const x = ((corner.x + 1) / 2) * width,
        y = ((1 - corner.y) / 2) * height;
      r.l = Math.min(r.l, x);
      r.r = Math.max(r.r, x);
      r.t = Math.min(r.t, y);
      r.b = Math.max(r.b, y);
    }
    return r;
  }
  // Die Lauftext-Banner erscheinen nur kurz und liegen ohnehin über den Schildern.
  const hudParts = ".hud-title, .table-card, .mute, .reveal-strip, .hud-line, .autopilot, .host-menu, .finale-box";
  function hudBoxes(): Box[] {
    const hud = plates.values().next().value?.closest(".bar-hud");
    if (!hud) return [];
    const o = canvas.getBoundingClientRect();
    return [...hud.querySelectorAll(hudParts)].map((e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left - o.left - 6, t: r.top - o.top - 6, r: r.right - o.left + 6, b: r.bottom - o.top + 6 };
    });
  }

  // Tischkarte und aufgedeckte Karten wählen die Bildecke, in der sie am wenigsten Figur verdecken.
  // Die bisherige Ecke bleibt, solange sie frei ist, damit nichts unnötig springt.
  const corners: [string, string[]][] = [
    [".table-card", ["tl", "tr", "bl", "br"]],
    [".reveal-strip", ["bl", "br", "tl", "tr"]],
  ];
  function placeCorners(figures: Box[]) {
    const hud = plates.values().next().value?.closest(".bar-hud");
    if (!hud) return;
    const o = canvas.getBoundingClientRect();
    // Die Statuszeile unten bleibt frei.
    const used: Box[] = [...hud.querySelectorAll(".hud-line")].map((e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top };
    });
    for (const [selector, order] of corners) {
      const el = hud.querySelector<HTMLElement>(selector);
      if (!el) continue;
      const cover = () => {
        const r = el.getBoundingClientRect();
        const box = { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top };
        let hit = 0;
        for (const f of figures) hit += overlap(box, f);
        for (const f of used) hit += overlap(box, f) * 4;
        return { box, hit };
      };
      const start = el.dataset.corner ?? order[0];
      let best = { corner: start, ...cover() };
      if (best.hit > 0)
        for (const corner of order) {
          if (corner === start) continue;
          el.dataset.corner = corner;
          const c = cover();
          if (c.hit < best.hit * 0.8) best = { corner, ...c };
        }
      el.dataset.corner = best.corner;
      used.push(best.box);
    }
  }

  const spots = new Map<number, Spot>();
  function placePlates(width: number, height: number) {
    const figures: Box[] = [];
    const anchors = new Map<number, { x: number; y: number; fig?: Box }>();
    for (const s of seats) {
      hull.makeEmpty();
      for (const part of s.patron.shape) hull.union(gunHull.setFromObject(part));
      if ((s.gun.root.userData.raise ?? 0) > 0.05) hull.union(gunHull.setFromObject(s.gun.root));
      const fig = screenBox(hull, width, height);
      if (fig) figures.push(fig);
      // Würfelbluff: Becher und aufgedeckte Würfel sind ebenfalls Hindernisse.
      if (s.cup?.visible) {
        gunHull.setFromObject(s.cup);
        for (const d of s.dice) if (d.visible) gunHull.union(new T.Box3().setFromObject(d));
        const props = screenBox(gunHull, width, height);
        if (props) figures.push(props);
      }
      s.patron.head.getWorldPosition(v).project(camera);
      if (v.z <= 1) anchors.set(s.seat, { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, fig });
    }
    // Kartenbluff: Tischaufsteller und gelegte Karten in der Mitte bleiben frei (bei sechs Gästen wird es eng).
    if (stand.visible) {
      gunHull.setFromObject(stand);
      for (const c of stageCards) if (c.visible) gunHull.union(new T.Box3().setFromObject(c));
      const middle = screenBox(gunHull, width, height);
      if (middle) figures.push(middle);
    }
    // Kugelpoker: Gemeinschaftskarten bleiben frei.
    if (boardCards.some((c) => c.visible)) {
      gunHull.makeEmpty();
      for (const c of boardCards) if (c.visible) gunHull.union(new T.Box3().setFromObject(c));
      const middle = screenBox(gunHull, width, height);
      if (middle) figures.push(middle);
    }
    placeCorners(figures);
    const fixed = hudBoxes();
    const taken: Box[] = [];
    const m = 8;
    for (const s of seats) {
      const el = plates.get(s.seat);
      if (!el) continue;
      const head = anchors.get(s.seat);
      if (!head) {
        el.style.opacity = "0";
        spots.delete(s.seat);
        continue;
      }
      // Platz inkl. Vergrößerung des aktiven Schilds und Zeitbalken; (x, y) = Mitte der Unterkante.
      const grow = el.classList.contains("active") ? 1.12 : 1;
      const w = el.offsetWidth * grow + 8,
        h = el.offsetHeight * grow + 14;
      const prev = spots.get(s.seat);
      let best: Spot & { score: number } = { x: 0, y: 0, kind: "", score: Infinity };
      const consider = (x: number, y: number, kind: string) => {
        const r = { l: x - w / 2, r: x + w / 2, t: y - h, b: y };
        if (r.l < m || r.r > width - m || r.t < m || r.b > height - m) return;
        let hit = 0;
        for (const f of figures) hit += overlap(r, f);
        for (const f of fixed) hit += overlap(r, f);
        // Schilder untereinander dürfen sich am wenigsten überdecken.
        for (const f of taken) hit += overlap(r, f) * 4;
        // Gegen Springen: dieselbe Lage wie zuvor bekommt Vorrang, solange sie frei bleibt.
        const stay = prev?.kind === kind && (kind !== "grid" || (prev.x === x && prev.y === y)) ? 60 : 0;
        const score = hit * 1000 + Math.hypot(x - head.x, y - h / 2 - head.y) - stay;
        if (score < best.score) best = { x, y, kind, score };
      };
      const fig = head.fig;
      if (fig) {
        consider(head.x, fig.t - 4, "above");
        consider(fig.r + 4 + w / 2, head.y + h / 2, "right");
        consider(fig.l - 4 - w / 2, head.y + h / 2, "left");
      }
      for (let y = h + m; y <= height - m; y += 30) for (let x = w / 2 + m; x <= width - w / 2 - m; x += 40) consider(x, y, "grid");
      if (best.score === Infinity) best = { x: width / 2, y: h + m, kind: "grid", score: 0 };
      spots.set(s.seat, best);
      taken.push({ l: best.x - w / 2 - 6, r: best.x + w / 2 + 6, t: best.y - h - 6, b: best.y + 6 });
      const x = Math.round(best.x) + "px",
        y = Math.round(best.y) + "px";
      if (el.style.getPropertyValue("--x") !== x) el.style.setProperty("--x", x);
      if (el.style.getPropertyValue("--y") !== y) el.style.setProperty("--y", y);
      el.style.opacity = "1";
      el.dataset.placed = "";
    }
  }

  // Würfelbluff: Becher schütteln und heben, Würfel zählen, Gift trinken.
  const up = new T.Vector3(0, 1, 0);
  const dir = new T.Vector3();
  const axis = new T.Vector3();
  function drawDice(game: TavernView, p: number, t: number, dt: number, moving: boolean) {
    const beat = game.beat;
    const r = game.dice?.reveal;
    const variant = game.variant as DiceVariant;
    // Reihenfolge des Zählens: Treffer in Sitz- und Würfelreihenfolge.
    const rank = new Map<string, number>();
    if (r?.dice) {
      let i = 0;
      for (const d of r.dice) d.faces.forEach((f, j) => matchesFace(f, r.bid.face, variant) && rank.set(d.seat + ":" + j, ++i));
    }
    const counted = r?.result !== undefined ? Infinity : (r?.counted ?? 0);
    const smooth = moving ? 1 - Math.exp(-dt * 6) : 1;
    for (const s of seats) {
      const info = game.seats.find((x) => x.seat === s.seat)!;
      const inw = inward(s.angle);
      const side = new T.Vector3(Math.cos(s.angle), 0, Math.sin(s.angle));
      const back = new T.Vector3(-inw.x, 0, -inw.z);
      const d = seatDistance - 1.5;
      const base = new T.Vector3(Math.sin(s.angle) * d, tableTop, -Math.cos(s.angle) * d);
      const faces = r?.dice?.find((x) => x.seat === s.seat)?.faces;

      // Becher: beim Werfen geschüttelt; beim Aufdecken gehoben und umgedreht an die Tischkante gestellt,
      // damit er weder die Würfel noch das Gesicht verdeckt.
      const c = s.cup!;
      c.visible = info.dice! > 0 || !!faces;
      let hover = 0,
        flip = 0,
        wobble = 0;
      if (game.phase === "deal" && info.alive) {
        const shaking = p < 0.78;
        hover = shaking ? 0.32 : 0.32 * (1 - ease((p - 0.78) / 0.22));
        if (shaking && moving) wobble = Math.sin(t * 38 + s.seat * 1.7) * 0.22;
      }
      if (faces) {
        flip = game.phase === "reveal" && beat?.kind === "lift" ? ease(p) : 1;
        hover = Math.sin(Math.PI * flip) * 0.5;
      }
      c.position.copy(base).addScaledVector(back, 0.5 * flip);
      // Umgedreht steht die Öffnung oben: Drehpunkt liegt dann an der Oberkante.
      c.position.y = tableTop + 0.005 + hover + 0.41 * flip;
      axis.set(back.z, 0, -back.x);
      c.quaternion.setFromAxisAngle(axis, Math.PI * flip + wobble);

      // Würfel: nur sichtbar, wenn ihre Werte öffentlich sind.
      s.dice.forEach((m, j) => {
        m.visible = !!faces && j < faces.length;
        if (!m.visible) return;
        const k = rank.get(s.seat + ":" + j);
        const hit = k !== undefined && k <= counted;
        const counting = r?.counted !== undefined;
        dieKit.show(m, faces![j], counting && k === undefined);
        const jump = hit ? 0.06 + (moving && k === r?.counted && r?.result === undefined ? Math.sin(Math.PI * clamp01(p * 2)) * 0.18 : 0) : 0;
        m.position.copy(base).addScaledVector(side, (j - (diceEach - 1) / 2) * 0.25);
        m.position.y = tableTop + 0.1 + jump;
        m.rotation.set(0, s.seat * 0.9 + j * 1.3, 0);
        m.scale.setScalar(hit ? 1.18 : 1);
      });

      // Giftflaschen neben dem Platz; die gerade getrunkene wandert zum Mund.
      const head = s.patron.head.getWorldPosition(new T.Vector3());
      const lives = info.lives ?? 0;
      s.bottles.forEach((b, j) => {
        const rest = new T.Vector3(Math.sin(s.angle) * (seatDistance - 1.05), tableTop, -Math.cos(s.angle) * (seatDistance - 1.05)).addScaledVector(
          side,
          -(0.85 + j * 0.27),
        );
        const drinking = game.phase === "resolve" && beat?.kind === "drink" && beat.seat === s.seat && j === lives - 1;
        const raise = (b.userData.raise ?? 0) + ((drinking ? 1 : 0) - (b.userData.raise ?? 0)) * smooth;
        b.userData.raise = raise;
        const mouth = head.clone().addScaledVector(new T.Vector3(inw.x, 0, inw.z), 0.42).add(new T.Vector3(0, -0.28, 0));
        b.position.lerpVectors(rest, mouth, ease(raise));
        const pour = drinking ? ease(clamp01((p - 0.2) / 0.5)) * 1.85 : 0;
        dir.copy(up).multiplyScalar(Math.cos(pour)).addScaledVector(back, Math.sin(pour));
        b.quaternion.setFromUnitVectors(up, dir.normalize());
        const full = j < lives ? (drinking ? 1 - clamp01((p - 0.35) / 0.5) : 1) : 0;
        glass.level(b, full);
      });
    }
  }

  // Kugelpoker: Patronen als Einsatz vor jedem Platz, Gemeinschaftskarten an der Vorderkante.
  function drawPoker(game: TavernView, p: number) {
    const beat = game.beat;
    for (const s of seats) {
      const info = game.seats.find((x) => x.seat === s.seat)!;
      const side = { x: Math.cos(s.angle), z: Math.sin(s.angle) };
      const d = seatDistance - 1.3;
      const stake = info.alive ? (info.stake ?? 0) : 0;
      s.bullets.forEach((b, j) => {
        b.visible = j < stake;
        if (!b.visible) return;
        // Beim Austeilen stellt jeder seine erste Kugel hin; neue Kugeln fallen beim Setzen von oben.
        const fresh = game.phase === "turn" && beat?.kind === "bet" && beat.seat === s.seat && j === stake - 1;
        const drop = fresh ? (1 - ease(p * 1.5)) * 0.5 : 0;
        const o = -0.45 - j * 0.1;
        b.position.set(Math.sin(s.angle) * d + side.x * o, tableTop + 0.005 + drop, -Math.cos(s.angle) * d + side.z * o);
        // Ausgestiegen: Kugeln liegen umgekippt da.
        b.rotation.set(info.folded ? Math.PI / 2 : 0, s.angle + j, 0);
      });
    }
    const board = game.poker?.board ?? [];
    const added = beat?.kind === "board" && game.phase === "turn" ? (board.length === 3 ? 3 : 1) : 0;
    boardCards.forEach((c, j) => {
      c.visible = j < board.length && game.phase !== "deal";
      if (!c.visible) return;
      const fresh = j >= board.length - added;
      const share = fresh ? clamp01(p * added - (j - (board.length - added))) : 1;
      const flip = ease(share);
      const x = stage.x + (j - 2) * 0.52,
        z = stage.z - 0.15;
      c.position.set(x + (pile.x - x) * (1 - flip) * (fresh ? 1 : 0), tableTop + 0.014 + Math.sin(Math.PI * flip) * 0.35, z);
      // Umgedreht und um 180° gedreht, damit Wert und Farbe zur Kamera hin aufrecht stehen.
      c.rotation.set(0, Math.PI, flip * Math.PI);
      cards.show(c, board[j].rank, board[j].suit);
    });
  }

  const mood = { red: 0, flicker: 0 };
  let floatNow = 0;
  let frame = 0,
    last = -Infinity,
    prevTime = performance.now(),
    quality = 1,
    slowFrames = 0,
    flashBeat = -1;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (now - last < 32 || document.hidden) return;
    if (now - last <= 80 || motion.matches) slowFrames = 0;
    else if (++slowFrames >= 6) {
      quality = Math.max(0.7, quality - 0.15);
      slowFrames = 0;
    }
    last = now;
    const dt = Math.min(0.1, (now - prevTime) / 1000);
    prevTime = now;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const resolution = Math.min(devicePixelRatio, 1920 / w) * quality;
    if (canvas.width !== Math.round(w * resolution) || canvas.height !== Math.round(h * resolution)) {
      renderer.setSize(Math.round(w * resolution), Math.round(h * resolution), false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const { game, at } = read();
    const moving = !motion.matches;
    const t = moving ? now / 1000 : 0;
    const p = progress(game, at, now);
    const beat = game.beat;
    const deck = game.deck;

    // Gäste und Posen
    for (const s of seats) {
      const info = game.seats.find((x) => x.seat === s.seat)!;
      const ps = pose(game, s.seat, p);
      let yaw = 0;
      const goal = ps === "aim" ? aimTarget(game, s.seat) : undefined;
      if (goal) {
        // Oberkörper zum Ziel drehen (Drehung um +Y von „zur Mitte“ auf „zum Ziel“).
        const inw = inward(s.angle);
        const tx = goal.x - s.patron.root.position.x,
          tz = goal.z - s.patron.root.position.z;
        yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(inw.z * tx - inw.x * tz, inw.x * tx + inw.z * tz)));
      }
      s.patron.update(ps, t + s.seat * 0.7, dt, moving, ps === "gun" || ps === "aim" ? info.pulls + 1 : 0, yaw);
      s.patron.root.updateMatrixWorld(true);
      if (pokerMode) {
        // Öffentlich: so viele Kugeln, wie der Schuss bzw. der Einsatz verlangt (helle Marken).
        const mine = shotsOf(game).find((x) => x.shooter === s.seat && x.result === undefined);
        s.gun.setPulls(maxBullets - (mine?.bullets ?? (info.alive ? (info.stake ?? 0) : 0)));
      } else s.gun.setPulls(info.pulls);
    }

    // Revolver: liegt vor dem Gast, wandert beim Roulette an die Schläfe, Trommel dreht sich.
    for (const s of seats) {
      const ps = pose(game, s.seat, p);
      const info = game.seats.find((x) => x.seat === s.seat)!;
      const raised = ps === "gun" || ps === "aim" ? 1 : 0;
      const g = s.gun.root;
      const headPos = s.patron.head.getWorldPosition(new T.Vector3());
      const side = new T.Vector3(-Math.cos(s.angle), 0, -Math.sin(s.angle));
      const look = new T.Object3D();
      let up: T.Vector3;
      const goal = ps === "aim" ? aimTarget(game, s.seat) : undefined;
      if (goal) {
        // Zielen: Revolver mit gestrecktem Arm vor dem Gesicht, Lauf zum Ziel.
        const dir = goal.clone().sub(headPos).setY(0).normalize();
        up = headPos.clone().addScaledVector(dir, 1.05).add(new T.Vector3(0, -0.35, 0));
        look.position.copy(up);
        look.lookAt(goal);
      } else {
        up = headPos.clone().addScaledVector(side, s.reach).add(new T.Vector3(0, 0.05, 0));
        look.position.copy(up);
        look.lookAt(headPos);
      }
      const blend = (g.userData.raise ?? 0) + (raised - (g.userData.raise ?? 0)) * (moving ? 1 - Math.exp(-dt * 6) : 1);
      g.userData.raise = blend;
      g.position.lerpVectors(s.rest.pos, up, ease(blend));
      g.quaternion.slerpQuaternions(s.rest.quat, look.quaternion, ease(blend));
      const cur = current(game);
      const spinning = game.phase === "resolve" && (beat?.kind === "spin" || beat?.kind === "aim") && cur?.shooter === s.seat;
      const base = (info.pulls * Math.PI) / 3;
      s.gun.drum.rotation.z = spinning ? base + ease(p) * Math.PI * (beat?.kind === "aim" ? 1 : 4) : base;
      // Mündungsblitz immer am Revolver des Schützen – auch wenn das Ziel ein anderer ist.
      const bang = game.phase === "resolve" && beat?.kind === "bang" && cur?.shooter === s.seat;
      const flashing = bang && p * (beat?.ms ?? 1) < 140;
      s.gun.flash.visible = flashing;
      if (flashing) {
        s.gun.flash.getWorldPosition(v);
        flashLight.position.copy(v);
        flashBeat = beat!.n;
      }
    }
    flashLight.intensity = beat?.kind === "bang" && beat.n === flashBeat && p * beat.ms < 140 ? 40 : 0;

    // Handkarten: verdeckte Fächer; beim Austeilen fliegen sie aus der Mitte.
    const shownHands = new Map(
      (game.phase === "reveal" || game.phase === "trigger" || game.phase === "resolve" ? (game.poker?.showdown?.hands ?? []) : []).map((h) => [h.seat, h.cards]),
    );
    const shownOrder = [...shownHands.keys()];
    for (const s of seats) {
      const count = Math.min(fanSize, game.seats.find((x) => x.seat === s.seat)!.cards);
      s.fan.forEach((c, j) => {
        c.visible = j < count;
        if (!c.visible) return;
        const f = fanSpot(s, j, count);
        const e = game.phase === "deal" ? ease(p * 1.6 - j * 0.12) : 1;
        // Kugelpoker-Showdown: Handkarten drehen sich nacheinander um (nur öffentliche Werte).
        const open = shownHands.get(s.seat)?.[j];
        const order = shownOrder.indexOf(s.seat);
        const flip = open
          ? game.phase === "reveal" && beat?.kind === "flip"
            ? ease(clamp01(p * shownOrder.length - order))
            : 1
          : 0;
        c.position.set(f.x * e, tableTop + 0.012 + j * 0.003 + Math.sin(Math.PI * e) * 0.6 + Math.sin(Math.PI * flip) * 0.3, f.z * e + pile.z * 0 * (1 - e));
        // Aufgedeckt drehen sich die Karten zur Kamera, damit der Fernseher sie lesbar zeigt.
        const yaw = f.rot * e + (open ? (Math.PI - f.rot + (j - 0.5) * 0.12) * flip : 0);
        c.rotation.set(0, yaw, flip * Math.PI);
        if (open) cards.show(c, open.rank, open.suit);
        else cards.show(c);
      });
    }

    if (diceMode) drawDice(game, p, t, dt, moving);
    if (pokerMode) drawPoker(game, p);

    // Stapel der Runde (ohne letzten Zug)
    const lastCount = deck?.last?.count ?? 0;
    // Lügen: Der aufgenommene Stapel wandert Karte für Karte zum Platz.
    const take = beat?.kind === "take" && p < 1 ? deck?.lies?.take : undefined;
    const taker = take && bySeat.get(take.seat);
    const stacked = take ? take.count : Math.max(0, (deck?.pile ?? 0) - lastCount);
    pileCards.forEach((c, j) => {
      c.visible = j < stacked;
      c.position.set(pile.x + Math.sin(j * 2.3) * 0.06, tableTop + 0.012 + j * 0.013, pile.z + Math.cos(j * 1.7) * 0.06);
      if (taker) {
        const e = ease(p * 1.5 - (1 - j / Math.min(stacked, pileCards.length)) * 0.4);
        const f = fanSpot(taker, 4, 9);
        c.position.x += (f.x - c.position.x) * e;
        c.position.z += (f.z - c.position.z) * e;
        c.position.y += Math.sin(Math.PI * e) * 0.5;
      }
      c.rotation.set(0, j * 0.9, 0);
    });

    // Letzter Zug auf der Bühne: fliegt beim Legen vom Platz heran, dreht sich beim Aufdecken um.
    const reveal = deck?.reveal;
    const effectOn =
      !!reveal?.effect &&
      ((game.phase === "reveal" && (beat?.kind === "devil" || beat?.kind === "chaos" || beat?.kind === "verdict")) ||
        game.phase === "trigger" ||
        game.phase === "aim" ||
        game.phase === "resolve");
    floatNow += ((effectOn ? 1 : 0) - floatNow) * (moving ? 1 - Math.exp(-dt * 2.5) : 1);
    const float = floatNow;
    stageCards.forEach((c, j) => {
      c.visible = j < lastCount && game.phase !== "deal" && game.phase !== "roundEnd";
      if (!c.visible) return;
      const target = { x: stage.x + (j - (lastCount - 1) / 2) * 0.52, z: stage.z };
      let x = target.x,
        z = target.z,
        y = tableTop + 0.014,
        rot = 0,
        flip = 0;
      const playing = game.phase === "turn" && beat?.kind === "play" && p < 1 && deck?.last?.seat === beat.seat;
      if (playing) {
        const from = bySeat.get(beat!.seat!)!;
        const f = fanSpot(from, j, handSize);
        const e = ease(p);
        x = f.x + (target.x - f.x) * e;
        z = f.z + (target.z - f.z) * e;
        y += Math.sin(Math.PI * e) * 0.7;
        rot = f.rot * (1 - e);
      }
      if (reveal?.cards) {
        const flipping = game.phase === "reveal" && beat?.kind === "flip";
        const share = flipping ? clamp01(p * lastCount - j) : 1;
        flip = ease(share);
        cards.show(c, reveal.cards[j], reveal.suits?.[j]);
        y += Math.sin(Math.PI * flip) * 0.35;
        // Sonderkarte schwebt über dem Tisch, solange ihre Wirkung läuft.
        if (reveal.effect && reveal.cards[j] === reveal.effect && float > 0) {
          y += float * (0.9 + (moving ? Math.sin(t * 2) * 0.06 : 0));
          z -= float * 0.6;
          rot = moving ? t * 0.9 : 0;
        }
      } else cards.show(c);
      c.position.set(x, y, z);
      c.rotation.set(0, rot, flip * Math.PI);
    });

    // Tischaufsteller zeigt die Tischkarte (beim Lügen die Ansage).
    stand.visible = !!deck?.tableRank;
    if (deck?.tableRank) cards.setStand(stand, deck.tableRank);

    const { shot, tint } = shotFor(game, camera.aspect, t);
    const shake = beat?.kind === "bang" && p * beat.ms < 400 ? 0.12 : beat?.kind === "chaos" ? 0.04 : 0;
    rig.update(shot, dt, moving, shake);
    // Lampenstimmung: rot für den Teufel, unruhig im Chaos – weich ein- und ausgeblendet.
    const devil = effectOn && reveal?.effect === "devil";
    const chaos = (effectOn && reveal?.effect === "chaos") || game.phase === "aim";
    const fade = moving ? 1 - Math.exp(-dt * 2) : 1;
    mood.red += ((devil ? 1 : 0) - mood.red) * fade;
    mood.flicker += ((chaos ? 1 : 0) - mood.flicker) * fade;
    bar.update(t, moving, tint, mood);
    renderer.render(scene, camera);
    placePlates(w, h);
  }
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    for (const el of plates.values()) {
      el.style.removeProperty("--x");
      el.style.removeProperty("--y");
      el.style.opacity = "";
      delete el.dataset.placed;
    }
    const hud = plates.values().next().value?.closest(".bar-hud");
    hud?.querySelectorAll<HTMLElement>("[data-corner]").forEach((el) => delete el.dataset.corner);
    const seen = new Set<unknown>();
    scene.traverse((o) => {
      const mesh = o as T.Mesh;
      if (mesh.geometry && !seen.has(mesh.geometry)) {
        seen.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      for (const m of mats) {
        if (seen.has(m)) continue;
        seen.add(m);
        (m as T.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    cards.dispose();
    dieKit.dispose();
    glass.dispose();
    ammo.dispose();
    k.dispose();
    scenery.dispose();
    renderer.dispose();
  };
}
