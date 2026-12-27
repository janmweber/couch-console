import * as T from "three";
import { blackjackQuote, type BlackjackView, type Card } from "../../../shared/casino/blackjack.ts";
import type { CasinoAccount, CasinoTable } from "../../../shared/casino/types.ts";
import { kit } from "../../hunt/models.ts";
import { presenter } from "../../studio/Cast.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import { cardKit } from "../../tavern/scene/Props.ts";
import { resultOf, seatColor, viewOf } from "../util.ts";
import { chipCount, chipPile } from "./Chips.ts";
import { shadePool } from "./Effects.ts";
import { moodOf, seated, type Mood, type Seated } from "./Guests.ts";
import { clamp01, ease, sectionClock, type SceneFactory } from "./stage.ts";
import { canvas, palette } from "./textures.ts";

// Halbrunder Tisch, die gerade Seite zur Kamera. Halbachsen und Mittelpunkt der Rundung:
const a = 5.4;
const b = 3.9;
const midZ = 1.5;
const frontZ = 1.95;
const shoe = new T.Vector3(-4.2, 0.5, 1.05);
const flyMs = 420;
const flipMs = 260;

const home: Shot = { target: new T.Vector3(-0.45, 0.2, -0.95), distance: 19.5, elevation: 0.76, azimuth: 0 };

// Punkt auf der Rundung, `r` = 1 ist die Tischkante. 90° liegt der Kamera gegenüber.
const onArc = (angle: number, r: number): [number, number] => [
  Math.cos(angle) * a * r,
  midZ - Math.sin(angle) * b * r,
];
// Von links nach rechts, höchstens über 130° verteilt.
function angleOf(index: number, count: number) {
  const step = Math.min(0.46, count > 1 ? 2.27 / (count - 1) : 0);
  return Math.PI / 2 + ((count - 1) / 2 - index) * step;
}

function outline(scale: number) {
  const shape = new T.Shape();
  const front = -(midZ + (frontZ - midZ) * scale);
  shape.moveTo(-a * scale, front);
  shape.lineTo(a * scale, front);
  shape.lineTo(a * scale, -midZ);
  shape.absellipse(0, -midZ, a * scale, b * scale, 0, Math.PI, false);
  shape.closePath();
  return shape;
}

type Slot = { mesh: T.Mesh; born: number; flipped?: number; at: T.Vector3 };

export const blackjackScene: SceneFactory = (ctx) => {
  const root = new T.Group();
  const k = ctx.own(kit(false, ctx.avatars));
  const brass = new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.28 });
  const lacquer = new T.MeshStandardMaterial({ color: palette.mahogany, roughness: 0.34 });
  const add = (geometry: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.Mesh(geometry, material);
    root.add(mesh);
    return mesh;
  };
  const flat = (scale: number) => new T.ShapeGeometry(outline(scale), 48).rotateX(-Math.PI / 2);

  add(
    new T.ExtrudeGeometry(outline(1.03), {
      depth: 0.4,
      bevelSize: 0.12,
      bevelThickness: 0.08,
      bevelSegments: 3,
      curveSegments: 48,
    }).rotateX(-Math.PI / 2),
    lacquer,
  ).position.y = -0.5;
  add(flat(0.985), brass).position.y = 0.002;
  add(flat(0.965), new T.MeshLambertMaterial({ color: palette.felt, toneMapped: false })).position.y = 0.012;
  const print = canvas(1536, 192, (c) => {
    c.fillStyle = "#e9cf8b";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 84px Georgia, serif";
    c.fillText("BLACKJACK ZAHLT 3 ZU 2", 768, 62, 1500);
    c.font = "italic 52px Georgia, serif";
    c.fillText("Der Croupier hält auf jeder 17", 768, 148, 1500);
  });
  const text = add(
    new T.PlaneGeometry(4.8, 0.6).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: print, transparent: true, depthWrite: false, toneMapped: false }),
  );
  text.position.set(0, 0.02, 0.1);

  // Tischfuß, Kartenschuh
  const fixed = new T.Group();
  k.tube(fixed, "#431a10", 0, -1.9, 0.2, 1.5, 2.8, 0.9, 24);
  k.box(fixed, "#1c1512", shoe.x, 0.22, shoe.z, 0.8, 0.42, 1, true);
  k.box(fixed, palette.brass, shoe.x, 0.45, shoe.z, 0.6, 0.05, 0.8);
  k.box(fixed, palette.ivory, shoe.x + 0.42, 0.16, shoe.z, 0.08, 0.2, 0.62);
  root.add(k.batch(fixed));

  // Die Quizstudio-Eule gibt die Karten.
  const owl = presenter(k);
  owl.root.scale.setScalar(0.78);
  owl.root.position.set(-6.45, -0.85, 1.7);
  owl.root.rotation.y = 0.6;
  root.add(owl.root);

  const cards = ctx.own(cardKit());
  // Dieselbe Karte mit zusammengelegten Kanten: drei statt sechs Zeichenaufrufe.
  const source = cards.card().geometry;
  const thin = ctx.own(source.clone());
  const index = Array.from(source.index!.array);
  thin.setIndex([...index.slice(0, 12), ...index.slice(24), ...index.slice(12, 24)]);
  thin.clearGroups();
  thin.addGroup(0, 24, 0);
  thin.addGroup(24, 6, 2);
  thin.addGroup(30, 6, 3);

  const slots = new Map<string, Slot>();
  const spare: T.Mesh[] = [];
  const chips = ctx.own(chipPile(160));
  const shades = ctx.own(shadePool(110));
  root.add(shades.mesh, chips.root);

  // Setzkreise auf dem Filz: golden aufgedruckt, am Zug und beim Gewinn leuchtend in Platzfarbe
  const rings = ctx.own(
    new T.InstancedMesh(
      new T.RingGeometry(0.29, 0.335, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ toneMapped: false }),
      8,
    ),
  );
  rings.frustumCulled = false;
  rings.count = 0;
  const tint = new T.Color("#c9a75a");
  rings.setColorAt(0, tint); // Farbpuffer vor dem ersten Bild anlegen
  const place = new T.Matrix4();
  root.add(rings);
  let dealt = -Infinity; // zuletzt gegebene Karte, die Eule wippt dabei mit
  const guests = new Map<number, Seated>();
  const payStart = sectionClock(false);
  let settled = false; // Beim ersten Bild liegen vorhandene Karten schon

  function seatOf(account: CasinoAccount) {
    let entry = guests.get(account.seat);
    if (!entry) {
      entry = seated(k, account.character, account.seat);
      root.add(entry.group);
      guests.set(account.seat, entry);
    }
    return entry;
  }

  // Eine Karte: fliegt verdeckt vom Schuh zum Platz und dreht sich auf, sobald ihr Wert bekannt ist.
  function drawCard(key: string, card: Card | null, x: number, y: number, z: number, scale: number, now: number, dt: number, moving: boolean) {
    let slot = slots.get(key);
    if (!slot) {
      const mesh = spare.pop() ?? cards.card();
      mesh.geometry = thin;
      cards.show(mesh);
      mesh.visible = true;
      root.add(mesh);
      slot = { mesh, born: settled && moving ? now : -Infinity, at: new T.Vector3(x, y, z) };
      if (settled) dealt = now;
      if (card && slot.born === -Infinity) slot.flipped = -Infinity;
      slots.set(key, slot);
    }
    const { mesh, at } = slot;
    if (card) {
      cards.show(mesh, card.rank, card.suit);
      slot.flipped ??= moving ? Math.max(now, slot.born + flyMs) : -Infinity;
    }
    for (const material of mesh.material as T.Material[]) material.toneMapped = false;
    const follow = moving ? 1 - Math.exp(-dt * 12) : 1;
    at.set(at.x + (x - at.x) * follow, y, at.z + (z - at.z) * follow);
    const fly = moving ? ease((now - slot.born) / flyMs) : 1;
    const flip = slot.flipped === undefined ? 0 : moving ? ease((now - slot.flipped) / flipMs) : 1;
    mesh.position.lerpVectors(shoe, at, fly);
    mesh.position.y += Math.sin(fly * Math.PI) * 0.7 + Math.sin(flip * Math.PI) * 0.36 * scale;
    mesh.rotation.set(flip * Math.PI, (1 - fly) * 2.2, 0);
    mesh.scale.setScalar(scale);
    if (fly > 0.6) shades.add(mesh.position.x + 0.05, 0.016, mesh.position.z + 0.06, 0.62 * scale, 0.86 * scale);
  }

  function drawChips(table: CasinoTable, view: BlackjackView, spots: Map<number, [number, number]>, pay: number) {
    chips.clear();
    const dealer = view.dealer.filter((card): card is Card => !!card);
    for (const hand of view.hands) {
      const spot = spots.get(hand.seat);
      if (!spot) continue;
      let [x, z] = spot;
      const base = chipCount(hand.stake);
      let count = base;
      if (pay >= 0) {
        const quote = blackjackQuote(hand.cards, dealer);
        if (table.outcome === "played" && quote) {
          if (quote > 100) count = base + 2 + Math.round(quote / 100);
        } else {
          // Verlorene Stapel gleiten zur Eule, nach einem Abbruch zurück zum Platz.
          const back = table.outcome === "void";
          const away = ease((pay - 500) / 800);
          if (away >= 1) continue;
          x += ((back ? x * 1.6 : shoe.x) - x) * away;
          z += ((back ? z - 1.4 : shoe.z) - z) * away;
        }
      }
      shades.add(x + 0.04, 0.0165, z + 0.05, 0.62);
      for (let c = 0; c < count; c++) {
        const since = c < base ? 1e6 : pay - 700 - (c - base) * 110;
        if (since < 0) continue;
        chips.add(x, 0.015, z, 0.2, seatColor(hand.seat), c, table.round * 31 + hand.seat * 7, 1.4 * (1 - clamp01(since / 260)) ** 2);
      }
    }
    chips.commit();
  }

  const shot: Shot = { ...home, target: home.target.clone() };

  return {
    root,
    update(input, { now, dt, moving }) {
      const { view } = input;
      const table = view.table;
      const game = table && viewOf(table.game, "blackjack");
      if (!table || !game) return { shot: home, hall: true };
      const t = moving ? now / 1000 : 0;
      owl.pose(t);
      const nod = moving ? clamp01((now - dealt) / 360) : 1;
      owl.root.position.y = -0.85 - 0.1 * Math.sin(nod * Math.PI);
      owl.root.rotation.y = 0.6 + 0.28 * Math.sin(nod * Math.PI);
      shades.clear();

      const clock = table.clock;
      const pay =
        table.stage !== "payout"
          ? -1
          : moving
            ? Math.max(0, now - payStart(String(view.step), clock ? clock.total - clock.left : 0, input))
            : 1e6;

      const used = new Set<string>();
      const piles = new Map<number, [number, number]>();
      let focus: number | undefined;
      view.accounts.forEach((account, i) => {
        const angle = angleOf(i, view.accounts.length);
        const { figure, group } = seatOf(account);
        const [x, z] = onArc(angle, 1.13);
        group.position.set(x, 0, z);
        group.rotation.y = Math.atan2(-x, frontZ + 5 - z);
        const hand = game.hands.find((h) => h.seat === account.seat);
        const result = resultOf(table, account.seat);
        const active = game.turn?.seat === account.seat;
        const mood: Mood = active
          ? "turn"
          : result
            ? moodOf(result)
            : hand?.state === "bust"
              ? "sad"
              : "calm";
        figure.mood(t, mood);
        const pile = onArc(angle, 0.44);
        const bright = active || (result !== undefined && result.payout > result.stake);
        const swell = active && moving ? 1.12 + 0.08 * Math.sin(t * 5) : bright ? 1.15 : 1;
        rings.setMatrixAt(i, place.makeScale(swell, 1, swell).setPosition(pile[0], 0.0175, pile[1]));
        rings.setColorAt(i, tint.set(bright ? seatColor(account.seat) : "#c9a75a"));
        if (!hand) return;
        const [cx, cz] = onArc(angle, 0.72);
        piles.set(account.seat, pile);
        if (active) focus = cx;
        const gap = Math.min(0.25, 0.62 / Math.max(1, hand.cards.length - 1));
        hand.cards.forEach((card, j) => {
          const key = account.seat + ":" + j;
          used.add(key);
          const off = j - (hand.cards.length - 1) / 2;
          drawCard(key, card, cx + off * gap, 0.03 + j * 0.012, cz + j * 0.03, 1.25, now, dt, moving);
        });
        if (hand.cards.length) ctx.anchor("hand:" + account.seat, cx, 0.05, cz - 0.42);
      });
      game.dealer.forEach((card, j) => {
        const key = "d" + j;
        used.add(key);
        const gap = Math.min(0.8, 2.9 / Math.max(1, game.dealer.length - 1));
        drawCard(key, card, (j - (game.dealer.length - 1) / 2) * gap, 0.03 + j * 0.012, 1.2, 1.7, now, dt, moving);
      });
      if (game.dealer.length) {
        const width = Math.min(2.9, (game.dealer.length - 1) * 0.8) + 0.72;
        ctx.anchor("dealer", width / 2 + 1, 0.05, 1.4);
      }
      for (const [key, slot] of slots) {
        if (used.has(key)) continue;
        slot.mesh.visible = false;
        spare.push(slot.mesh);
        slots.delete(key);
      }
      settled = true;
      rings.count = view.accounts.length;
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      drawChips(table, game, piles, pay);
      shades.commit();

      // Beim Zug rückt die Kamera leicht zur aktiven Hand.
      shot.target.x = home.target.x + (focus ?? 0) * 0.22;
      shot.distance = focus === undefined ? home.distance : home.distance - 1.4;
      return { shot, hall: true };
    },
  };
};
