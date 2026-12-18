import * as T from "three";
import type { DeckRank, Suit } from "../../../shared/tavern/deck.ts";
import type { Kit } from "../../hunt/models.ts";
import { cardBack, cardFront, dieFace, glow, poisonLabel } from "./Textures.ts";

// Karten: Oberseite immer Rückseite. Die Unterseite zeigt erst dann einen Rang, wenn er öffentlich ist.
export function cardKit() {
  const geometry = new T.BoxGeometry(0.42, 0.012, 0.6);
  const edge = new T.MeshLambertMaterial({ color: "#d9cdb1" });
  const back = new T.MeshLambertMaterial({ map: cardBack() });
  // Zwischenspeicher je Rang (und Farbe im echten Deck): höchstens 52 + Sonderkarten, beim Verlassen freigegeben.
  const fronts = new Map<string, T.MeshLambertMaterial>();
  function front(rank: DeckRank, suit?: Suit | null) {
    const key = suit ? rank + ":" + suit : rank;
    if (!fronts.has(key)) fronts.set(key, new T.MeshLambertMaterial({ map: cardFront(rank, suit) }));
    return fronts.get(key)!;
  }
  return {
    card() {
      // Reihenfolge der Box-Seiten: +x, −x, +y, −y, +z, −z
      return new T.Mesh(geometry, [edge, edge, back, back, edge, edge]);
    },
    show(mesh: T.Mesh, rank?: DeckRank, suit?: Suit | null) {
      (mesh.material as T.Material[])[3] = rank ? front(rank, suit) : back;
    },
    // Großer Tischaufsteller mit Vorderseite nach vorn.
    stand(rank: DeckRank) {
      return new T.Mesh(geometry, [edge, edge, front(rank), back, edge, edge]);
    },
    setStand(mesh: T.Mesh, rank: DeckRank) {
      (mesh.material as T.Material[])[2] = front(rank);
    },
    dispose() {
      geometry.dispose();
      edge.dispose();
      back.map?.dispose();
      back.dispose();
      for (const m of fronts.values()) {
        m.map?.dispose();
        m.dispose();
      }
    },
  };
}
export type CardKit = ReturnType<typeof cardKit>;

// Revolver aus Grundkörpern. Lokal: Lauf zeigt nach +Z, Griff nach unten.
export function revolver(k: Kit) {
  const root = new T.Group();
  const frame = new T.Group();
  k.tube(frame, "#3a3836", 0, 0.03, 0.4, 0.05, 0.42, 0.046, 10).rotation.x = Math.PI / 2;
  k.box(frame, "#2f2d2b", 0, 0.03, 0.08, 0.13, 0.2, 0.36);
  k.box(frame, "#2f2d2b", 0, 0.12, 0.34, 0.06, 0.05, 0.44);
  k.box(frame, "#5a3418", 0, -0.2, -0.17, 0.12, 0.38, 0.16, true).rotation.x = -0.45;
  k.tube(frame, "#26241f", 0, -0.1, 0.12, 0.07, 0.02, 0.07, 10).rotation.z = Math.PI / 2;
  root.add(k.batch(frame));
  const drum = new T.Group();
  drum.position.set(0, 0.02, 0.12);
  const body = new T.Group();
  k.tube(body, "#4a4744", 0, 0, 0, 0.12, 0.18, 0.12, 12).rotation.x = Math.PI / 2;
  drum.add(k.batch(body));
  // Kammermarken vorn auf der Trommel (abgefeuert = dunkel). Nie ein Hinweis auf die Kugel.
  const loaded = new T.MeshBasicMaterial({ color: "#b8934e" });
  const fired = new T.MeshBasicMaterial({ color: "#141210" });
  const markGeo = new T.CylinderGeometry(0.026, 0.026, 0.02, 8);
  const marks: T.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const m = new T.Mesh(markGeo, loaded);
    m.rotation.x = Math.PI / 2;
    m.position.set(Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0.092);
    drum.add(m);
    marks.push(m);
  }
  root.add(drum);
  // Mündungsblitz
  const flash = new T.Sprite(
    new T.SpriteMaterial({
      map: glow("rgba(255,240,190,1)", "rgba(255,120,30,0)"),
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  flash.position.set(0, 0.03, 0.66);
  flash.scale.setScalar(0.9);
  flash.visible = false;
  root.add(flash);
  root.scale.setScalar(1.15);
  return {
    root,
    drum,
    flash,
    setPulls(pulls: number) {
      marks.forEach((m, i) => (m.material = i < pulls ? fired : loaded));
    },
  };
}
export type Gun = ReturnType<typeof revolver>;
// Würfel mit Augen-Texturen. Gegenüberliegende Seiten ergeben 7; `show` dreht die gewünschte Zahl nach oben.
// Vor dem Aufdecken gibt es keine Werte am TV – die Würfel sind dann gar nicht sichtbar.
export function diceKit() {
  const geometry = new T.BoxGeometry(0.2, 0.2, 0.2);
  const faces = [1, 2, 3, 4, 5, 6].map((n) => new T.MeshLambertMaterial({ map: dieFace(n) }));
  const dim = [1, 2, 3, 4, 5, 6].map((n) => new T.MeshLambertMaterial({ map: faces[n - 1].map, color: "#5b544a" }));
  // Box-Seiten: +x, −x, +y (oben), −y, +z, −z
  const sides: Record<number, number[]> = {
    1: [2, 5, 1, 6, 3, 4],
    2: [1, 6, 2, 5, 3, 4],
    3: [2, 5, 3, 4, 6, 1],
    4: [2, 5, 4, 3, 1, 6],
    5: [1, 6, 5, 2, 4, 3],
    6: [2, 5, 6, 1, 4, 3],
  };
  const sets = new Map<string, T.Material[]>();
  return {
    die() {
      return new T.Mesh(geometry, faces);
    },
    show(mesh: T.Mesh, value: number, faded = false) {
      const key = value + (faded ? "d" : "");
      if (!sets.has(key)) sets.set(key, sides[value].map((n) => (faded ? dim : faces)[n - 1]));
      mesh.material = sets.get(key)!;
    },
    dispose() {
      geometry.dispose();
      for (const m of faces) {
        m.map?.dispose();
        m.dispose();
      }
      for (const m of dim) m.dispose();
    },
  };
}
export type DiceKit = ReturnType<typeof diceKit>;

// Lederbecher, umgestülpt: Öffnung unten auf dem Tisch.
export function cup(k: Kit) {
  const g = new T.Group();
  k.tube(g, "#6b3d22", 0, 0.2, 0, 0.27, 0.4, 0.21, 16);
  k.tube(g, "#a8743f", 0, 0.06, 0, 0.275, 0.05, 0.27, 16);
  k.tube(g, "#a8743f", 0, 0.33, 0, 0.23, 0.04, 0.225, 16);
  k.tube(g, "#4a2914", 0, 0.405, 0, 0.21, 0.02, 0.21, 16);
  const root = new T.Group();
  root.add(k.batch(g));
  return root;
}

// Giftflasche: Glas durchsichtig, Flüssigkeit grün leuchtend, Etikett mit Totenkopf.
export function bottleKit() {
  const glass = new T.MeshPhongMaterial({ color: "#bfe8d0", transparent: true, opacity: 0.35, shininess: 90, depthWrite: false });
  const liquid = new T.MeshBasicMaterial({ color: "#58e36a" });
  const cork = new T.MeshLambertMaterial({ color: "#7a5230" });
  const label = new T.MeshLambertMaterial({ map: poisonLabel() });
  const body = new T.CylinderGeometry(0.1, 0.11, 0.3, 14);
  const neck = new T.CylinderGeometry(0.04, 0.06, 0.12, 10);
  const fill = new T.CylinderGeometry(0.088, 0.098, 1, 14);
  const plug = new T.CylinderGeometry(0.035, 0.035, 0.05, 8);
  const tag = new T.PlaneGeometry(0.12, 0.12);
  return {
    bottle() {
      const root = new T.Group();
      const b = new T.Mesh(body, glass);
      b.position.y = 0.15;
      const n = new T.Mesh(neck, glass);
      n.position.y = 0.36;
      const c = new T.Mesh(plug, cork);
      c.position.y = 0.44;
      const f = new T.Mesh(fill, liquid);
      // Flüssigkeit als eigener Zylinder, dessen Höhe den Füllstand zeigt.
      f.scale.y = 0.24;
      f.position.y = 0.13;
      const l = new T.Mesh(tag, label);
      l.position.set(0, 0.16, 0.112);
      root.add(f, b, n, c, l);
      root.userData.fill = f;
      return root;
    },
    level(bottle: T.Object3D, amount: number) {
      const f = bottle.userData.fill as T.Mesh;
      f.visible = amount > 0.01;
      f.scale.y = 0.24 * amount;
      f.position.y = 0.01 + 0.12 * amount;
    },
    dispose() {
      for (const x of [body, neck, fill, plug, tag]) x.dispose();
      label.map?.dispose();
      for (const m of [glass, liquid, cork, label]) m.dispose();
    },
  };
}
export type BottleKit = ReturnType<typeof bottleKit>;

// Kugelpoker: Patronen als Einsatz, aufrecht vor jedem Platz. Messinghülse mit Kupferspitze.
export function bulletKit() {
  const shell = new T.CylinderGeometry(0.036, 0.036, 0.13, 10);
  const tip = new T.ConeGeometry(0.036, 0.07, 10);
  const brass = new T.MeshLambertMaterial({ color: "#d3a24a", emissive: "#3a2508" });
  const copper = new T.MeshLambertMaterial({ color: "#b8693a", emissive: "#2a1006" });
  return {
    bullet() {
      const root = new T.Group();
      const a = new T.Mesh(shell, brass);
      a.position.y = 0.065;
      const b = new T.Mesh(tip, copper);
      b.position.y = 0.165;
      root.add(a, b);
      return root;
    },
    dispose() {
      shell.dispose();
      tip.dispose();
      brass.dispose();
      copper.dispose();
    },
  };
}
export type BulletKit = ReturnType<typeof bulletKit>;
