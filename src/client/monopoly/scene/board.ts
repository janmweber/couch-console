// Monopoly: Spielfelder, Besitzstreifen, Hypothekenmarken, Gebäude, Kartenstapel und Gefängnisgitter. Aussehen der Felder liefert das Theme.
import * as T from "three";
import { jailTile, money, type DeckId, type MonopolyView, type PublicTile } from "../../../shared/monopoly.ts";
import { cell, gap, isCorner, keepOut, onTile, tileDepth, tileHeight, tilePose, tileWidth } from "../layout.ts";
import { clamp, smooth } from "../motion.ts";
import type { MonopolyThemePlugin, ThemeContext } from "../themes/types.ts";
import { write } from "../themes/classic-city/faces.ts";
import { seatColor } from "../util.ts";
import { createBuildings } from "./buildings.ts";

const stripe = 0.14; // Breite des Besitzstreifens
const cellHeight = 0.9;
const lifted = 4.5; // so hoch hängt das Gitter, solange niemand sitzt

function canvasMap(ctx: ThemeContext, width: number, height: number, draw: (canvas: HTMLCanvasElement) => void) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  draw(canvas);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  return map;
}

// Betrag, der auf dem Feld steht
function priceOf(ctx: ThemeContext, tile: PublicTile): string | undefined {
  const { edition } = ctx;
  if (tile.type === "go") return money(edition, edition.rules.salary);
  if (tile.type === "tax") return money(edition, tile.amount);
  return "price" in tile ? money(edition, tile.price) : undefined;
}

// `heads`: Kopf der Figur je Platz. Er steht auf dem Streifen, damit Besitz nie nur an der Farbe hängt.
export function createBoard(ctx: ThemeContext, theme: MonopolyThemePlugin, heads: ReadonlyMap<number, T.Object3D>) {
  const { edition, palette, kit: k } = ctx;
  const root = new T.Group();

  // Blöcke mit Fuge, darauf je eine gemalte Fläche
  const blocks = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshLambertMaterial({ color: palette.tile }),
    edition.tiles.length,
  );
  const shapes = {
    side: new T.PlaneGeometry(tileWidth - gap, tileDepth - gap).rotateX(-Math.PI / 2),
    corner: new T.PlaneGeometry(tileDepth - gap, tileDepth - gap).rotateX(-Math.PI / 2),
  };
  const place = new T.Object3D();
  edition.tiles.forEach((tile, index) => {
    const { x, z, yaw } = tilePose(index);
    const corner = isCorner(index);
    place.position.set(x, tileHeight / 2, z);
    place.rotation.y = yaw;
    place.scale.set((corner ? tileDepth : tileWidth) - gap, tileHeight, tileDepth - gap);
    place.updateMatrix();
    blocks.setMatrixAt(index, place.matrix);
    const map = canvasMap(ctx, corner ? 512 : 320, 512, (canvas) =>
      theme.renderTileFace(canvas, tile, edition, {
        index,
        group: tile.type === "street" ? edition.groups[tile.group] : undefined,
        price: priceOf(ctx, tile),
      }),
    );
    const face = new T.Mesh(
      corner ? shapes.corner : shapes.side,
      new T.MeshLambertMaterial({ map, toneMapped: false }), // sonst verblassen die Farben unter ACES
    );
    face.position.set(x, tileHeight + 0.002, z);
    face.rotation.y = yaw;
    face.receiveShadow = true;
    root.add(face);
  });
  blocks.receiveShadow = true;
  root.add(blocks);

  // Kartenstapel, leicht zur Mitte gedreht
  const backs: Record<DeckId, { sign: string; color: string }> = {
    chance: { sign: "?", color: palette.accent },
    chest: { sign: "★", color: "#6fb7e0" },
  };
  for (const deck of ["chance", "chest"] as const) {
    const { x, z } = keepOut[deck];
    const { sign, color } = backs[deck];
    const pile = new T.Group();
    const paper = new T.Group();
    for (let i = 0; i < 5; i++)
      k.box(paper, i % 2 ? "#e9dfc8" : "#fffaf0", 0.012 * Math.sin(i * 2.3), 0.03 + i * 0.03, 0.012 * Math.cos(i * 1.7), 1.6, 0.028, 1.06);
    k.batch(paper);
    paper.traverse((o) => (o.castShadow = o.receiveShadow = true));
    const map = canvasMap(ctx, 480, 320, (canvas) => {
      const c = canvas.getContext("2d")!;
      c.fillStyle = color;
      c.fillRect(0, 0, 480, 320);
      c.strokeStyle = "#fffaf0";
      c.lineWidth = 10;
      c.strokeRect(18, 18, 444, 284);
      c.fillStyle = "#2b2135";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "900 170px system-ui, sans-serif";
      c.fillText(sign, 240, 132);
      c.font = "800 46px system-ui, sans-serif";
      c.fillText(edition.labels[deck], 240, 252, 410);
    });
    const back = new T.Mesh(
      new T.PlaneGeometry(1.56, 1.02).rotateX(-Math.PI / 2),
      new T.MeshLambertMaterial({ map, toneMapped: false }),
    );
    back.position.y = 0.168;
    back.receiveShadow = true;
    pile.add(paper, back);
    pile.position.set(x, 0.012, z);
    pile.rotation.y = deck === "chance" ? 0.4 : -0.4;
    root.add(pile);
  }

  // Gitter über der Zelle: fällt, sobald jemand sitzt
  const bars = new T.Group();
  const half = cell.size / 2;
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const at = -half + (i * cell.size) / 4;
      k.tube(bars, "#4a5262", at, cellHeight / 2, s * half, 0.022, cellHeight, 0.022, 8);
      if (i % 4) k.tube(bars, "#4a5262", s * half, cellHeight / 2, at, 0.022, cellHeight, 0.022, 8);
    }
  for (const s of [-1, 1]) {
    k.box(bars, "#343b49", 0, cellHeight, s * half, cell.size + 0.06, 0.05, 0.06);
    k.box(bars, "#343b49", s * half, cellHeight, 0, 0.06, 0.05, cell.size + 0.06);
  }
  k.batch(bars);
  bars.traverse((o) => (o.castShadow = true));
  const jail = onTile(jailTile, cell.u, cell.v);
  bars.position.set(jail.x, lifted, jail.z);
  root.add(bars);
  let height = lifted;

  // Besitzstreifen an der Außenkante, je Feld einer
  const band = new T.BoxGeometry(tileWidth - gap - 0.04, 0.05, stripe);
  const paints = new Map<number, T.MeshBasicMaterial>();
  const paint = (seat: number) => {
    let material = paints.get(seat);
    if (!material) paints.set(seat, (material = ctx.own(new T.MeshBasicMaterial({ color: seatColor(seat), toneMapped: false }))));
    return material;
  };
  const marks = new Map<number, { owner: number; group: T.Group }>();
  function own(index: number, owner: number | undefined) {
    const old = marks.get(index);
    if (old?.owner === owner) return;
    if (old) {
      root.remove(old.group);
      marks.delete(index);
    }
    if (owner === undefined) return;
    const { x, z, yaw } = tilePose(index);
    const group = new T.Group();
    const strip = new T.Mesh(band, paint(owner));
    strip.position.set(0, tileHeight + 0.02, tileDepth / 2 - stripe / 2 - gap / 2);
    group.add(strip);
    const head = heads.get(owner)?.clone();
    if (head) {
      head.scale.setScalar(0.15);
      head.position.set(0.34, tileHeight + 0.12, tileDepth / 2 - stripe / 2);
      head.rotation.set(-0.5, 0, 0);
      group.add(head);
    }
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    root.add(group);
    marks.set(index, { owner, group });
  }

  // Hypothek: Das Feld wird blass, darüber liegt eine gekippte rote Plakette.
  const veil = ctx.own(new T.PlaneGeometry(tileWidth - gap, tileDepth - gap).rotateX(-Math.PI / 2));
  const dim = ctx.own(new T.MeshBasicMaterial({ color: "#6d7080", transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }));
  const plate = ctx.own(new T.BoxGeometry(0.86, 0.035, 0.34));
  const red = ctx.own(new T.MeshLambertMaterial({ color: "#b3261e" }));
  const seal = ctx.own(
    canvasMap(ctx, 512, 200, (canvas) => {
      const c = canvas.getContext("2d")!;
      c.fillStyle = "#c62f25";
      c.fillRect(0, 0, 512, 200);
      c.strokeStyle = "#fff3e0";
      c.lineWidth = 10;
      c.strokeRect(14, 14, 484, 172);
      c.fillStyle = "#fff3e0";
      write(c, edition.labels.mortgage.toLocaleUpperCase("de"), 256, 104, 440, 88, 900);
    }),
  );
  const top = ctx.own(new T.MeshLambertMaterial({ map: seal, toneMapped: false }));
  const pledges = new Map<number, { group: T.Group; badge: T.Mesh; size: number }>();
  let shown = false; // was beim ersten Bild schon verpfändet ist, springt nicht mehr auf
  function pledge(index: number, on: boolean, dt: number, moving: boolean) {
    let mark = pledges.get(index);
    if (!mark) {
      if (!on) return;
      const { x, z, yaw } = tilePose(index);
      const group = new T.Group();
      group.position.set(x, tileHeight, z);
      group.rotation.y = yaw;
      const shade = new T.Mesh(veil, dim);
      shade.position.y = 0.007;
      const badge = new T.Mesh(plate, [red, red, top, red, red, red]);
      badge.position.set(0, 0.05, 0.16);
      badge.rotation.set(0.1, 0.32, 0);
      badge.castShadow = true;
      group.add(shade, badge);
      root.add(group);
      pledges.set(index, (mark = { group, badge, size: shown && moving ? 0 : 1 }));
    }
    if (!on && mark.size <= 0) return;
    mark.size = moving ? clamp(mark.size + (on ? dt : -dt) / 0.25) : on ? 1 : 0;
    mark.group.visible = mark.size > 0;
    mark.badge.scale.setScalar(Math.max(0.001, smooth(mark.size)));
  }

  const buildings = createBuildings(ctx, theme);
  root.add(buildings.root);

  return {
    root,
    update({ deeds, seats }: MonopolyView, dt: number, moving: boolean) {
      edition.tiles.forEach((_, index) => {
        own(index, deeds[index]?.owner);
        pledge(index, !!deeds[index]?.mortgaged, dt, moving);
      });
      shown = true;
      buildings.update(deeds, dt, moving);
      const goal = seats.some((s) => s.jail !== undefined) ? 0 : lifted;
      height = moving ? height + (goal - height) * (1 - Math.exp(-dt * (goal ? 3 : 9))) : goal;
      bars.position.y = tileHeight + height;
      bars.visible = height < lifted - 0.05;
    },
    // Gemeinsame Geometrie hängt nicht dauerhaft in der Szene.
    dispose() {
      band.dispose();
    },
  };
}
