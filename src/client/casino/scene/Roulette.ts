import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { covers, quoteOf, spots, wheel } from "../../../shared/casino/roulette.ts";
import { payoutOf, type CasinoTable } from "../../../shared/casino/types.ts";
import { kit } from "../../hunt/models.ts";
import { presenter } from "../../studio/Cast.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import { board, rectOf, stackAt } from "../tables/rouletteBoard.ts";
import { resultOf, seatColor, viewOf } from "../util.ts";
import { chipCount, chipPile } from "./Chips.ts";
import { shadePool } from "./Effects.ts";
import { guest, moodOf, type Guest } from "./Guests.ts";
import { clamp01, ease, noise, sectionClock, type SceneFactory } from "./stage.ts";
import { blob, palette, rotorFace, tableau } from "./textures.ts";

const wheelX = -3.6;
const boardX = 2; // Mitte des Tableaus
const step = (Math.PI * 2) / wheel.length;

// Radien im Kessel. Winkel laufen von oben gesehen gegen den Uhrzeigersinn, Punkt = (cos a, −sin a) in x und z.
const hub = 0.78;
const ring = 1.08;
const rotorEdge = 1.4;
const trackR = 1.76;
const pocketR = 0.94;
const ballR = 0.07;

const rotorSpeed = 0.35; // rad/s, gegen den Uhrzeigersinn
const ballSpeed = -5.6; // rad/s in `spin`
const landMs = 2400; // danach hängt die Kugel am Rotor
const rolled = -7.5; // Weg der Kugel im Ausrollen in rad, plus höchstens eine halbe Runde Ausgleich

const shots: Record<"table" | "wheel" | "close" | "board", Shot> = {
  table: { target: new T.Vector3(-0.25, 0, -0.6), distance: 16.6, elevation: 0.66, azimuth: 0 },
  wheel: { target: new T.Vector3(wheelX, 0.2, 0), distance: 10.8, elevation: 0.78, azimuth: -0.1 },
  close: { target: new T.Vector3(wheelX, 0.2, 0), distance: 9.2, elevation: 0.9, azimuth: 0.06 },
  board: { target: new T.Vector3(boardX, 0, -0.1), distance: 9.4, elevation: 0.76, azimuth: 0 },
};

// Hinter dem Tisch stehen die Eule als Croupier und beiderseits die Gäste.
const rowZ = -3.75;
const places = Array.from({ length: 9 }, (_, i) => -0.25 + (i - 4) * 1.28);
const owlX = places[6];
const guestPlaces = (count: number) =>
  places
    .filter((x) => x !== owlX)
    .sort((a, b) => Math.abs(a - owlX) - Math.abs(b - owlX))
    .slice(0, count)
    .sort((a, b) => a - b);

// Höhe der Lauffläche unter der Kugel.
const surface = (r: number) =>
  r > rotorEdge ? 0.2 + ((r - rotorEdge) / 0.38) * 0.22 : 0.06 + 0.14 * ease((r - 1.02) / 0.1);

// Hermite-Kurve von (a0, v0) nach (a1, v1) in `seconds`, s läuft von 0 bis 1.
function hermite(s: number, a0: number, v0: number, a1: number, v1: number, seconds: number) {
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * a0 +
    (s3 - 2 * s2 + s) * v0 * seconds +
    (3 * s2 - 2 * s3) * a1 +
    (s3 - s2) * v1 * seconds
  );
}

// Ring der Drehscheibe zwischen zwei Radien. Die Textur liegt über der ganzen Scheibe bis `rotorEdge`.
function faceRing(inner: number, outer: number, y: number) {
  const geometry = new T.RingGeometry(inner, outer, 148, 1);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, (position.getX(i) / rotorEdge + 1) / 2, (position.getY(i) / rotorEdge + 1) / 2);
  return geometry.rotateX(-Math.PI / 2).translate(0, y, 0);
}

const lathe = (points: [number, number][], segments = 72) =>
  new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), segments);

export const rouletteScene: SceneFactory = (ctx) => {
  const root = new T.Group();
  const brass = new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.24 });
  const lacquer = new T.MeshStandardMaterial({ color: palette.mahogany, roughness: 0.32, side: T.DoubleSide });
  const add = (geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D = root) => {
    const mesh = new T.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  };

  // Tisch: Mahagonikorpus, Filz, Messingkante, zwei Sockel.
  add(new RoundedBoxGeometry(12.9, 0.55, 5.9, 3, 0.2), lacquer).position.set(-0.25, -0.24, 0);
  const felt = add(new T.PlaneGeometry(12.1, 5.1), new T.MeshLambertMaterial({ color: palette.felt, toneMapped: false }));
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(-0.25, 0.045, 0);
  for (const s of [-1, 1]) {
    add(new T.BoxGeometry(12.2, 0.05, 0.06), brass).position.set(-0.25, 0.05, s * 2.57);
    add(new T.BoxGeometry(0.06, 0.05, 5.2), brass).position.set(-0.25 + s * 6.07, 0.05, 0);
    add(new T.CylinderGeometry(0.75, 1.1, 2.8, 24), lacquer).position.set(-0.25 + s * 3.7, -1.9, 0);
  }

  // Croupier und Gäste, vom Tisch bis zur Brust verdeckt
  const k = ctx.own(kit(false, ctx.avatars));
  const owl = presenter(k);
  owl.root.scale.setScalar(0.62);
  owl.root.position.set(owlX, -1.25, rowZ);
  root.add(owl.root);
  const guests = new Map<number, Guest>();
  function guestOf(seat: number, character: number) {
    let figure = guests.get(seat);
    if (!figure) {
      figure = guest(k, character, seat);
      figure.root.scale.setScalar(0.62);
      root.add(figure.root);
      guests.set(seat, figure);
    }
    return figure;
  }

  // Tableau
  const print = add(new T.PlaneGeometry(board.w, board.h), new T.MeshLambertMaterial({ map: tableau(), toneMapped: false }));
  print.rotation.x = -Math.PI / 2;
  print.position.set(boardX, 0.055, 0);

  // Fleckschatten unter dem Kessel
  const shade = add(
    new T.PlaneGeometry(5.2, 5.2),
    new T.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(wheelX, 0.06, 0.12);

  // Kessel: feste Schale mit Messingrand und Rauten.
  const bowl = new T.Group();
  bowl.position.set(wheelX, 0.05, 0);
  root.add(bowl);
  add(
    lathe([[2, 0], [2.02, 0.4], [1.97, 0.53], [1.86, 0.54], [1.82, 0.44], [1.78, 0.42], [rotorEdge + 0.01, 0.2], [rotorEdge + 0.01, 0]]),
    lacquer,
    bowl,
  );
  const hoop = (r: number, tube: number, y: number, parent: T.Object3D) => {
    const mesh = add(new T.TorusGeometry(r, tube, 8, 96), brass, parent);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = y;
  };
  hoop(1.92, 0.035, 0.545, bowl);
  const studs = ctx.own(new T.InstancedMesh(new T.OctahedronGeometry(0.07), brass, 8));
  const dummy = new T.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    dummy.position.set(Math.cos(a) * 1.58, 0.31, -Math.sin(a) * 1.58);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(i % 2 ? 1.5 : 0.8, 0.35, i % 2 ? 0.7 : 1.3);
    dummy.updateMatrix();
    studs.setMatrixAt(i, dummy.matrix);
  }
  bowl.add(studs);

  // Rotor: Zahlenkranz, 37 Fächer mit Stegen, Kegel und Drehkreuz.
  const rotor = new T.Group();
  bowl.add(rotor);
  const face = new T.MeshLambertMaterial({ map: rotorFace(hub, ring, rotorEdge), toneMapped: false });
  add(faceRing(ring, rotorEdge, 0.2), face, rotor);
  add(faceRing(hub, ring, 0.06), face, rotor);
  add(new T.CylinderGeometry(ring, ring, 0.14, 74, 1, true), lacquer, rotor).position.y = 0.13;
  hoop(rotorEdge - 0.01, 0.018, 0.2, rotor);
  hoop(ring, 0.014, 0.2, rotor);
  const frets = ctx.own(new T.InstancedMesh(new T.BoxGeometry(ring - hub, 0.1, 0.014), brass, wheel.length));
  for (let i = 0; i < wheel.length; i++) {
    const a = (i + 0.5) * step;
    const r = (hub + ring) / 2;
    dummy.position.set(Math.cos(a) * r, 0.1, -Math.sin(a) * r);
    dummy.rotation.set(0, a, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    frets.setMatrixAt(i, dummy.matrix);
  }
  rotor.add(frets);
  add(lathe([[hub, 0.04], [hub, 0.15], [0.6, 0.2], [0.3, 0.32], [0.17, 0.4], [0, 0.41]]), lacquer, rotor);
  add(lathe([[0.17, 0.39], [0.11, 0.46], [0.08, 0.62], [0.13, 0.68], [0.07, 0.76], [0, 0.79]], 28), brass, rotor);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const arm = add(new T.CylinderGeometry(0.022, 0.022, 0.4, 10), brass, rotor);
    arm.rotation.set(0, a, Math.PI / 2, "YXZ");
    arm.position.set(Math.cos(a) * 0.2, 0.6, -Math.sin(a) * 0.2);
    add(new T.SphereGeometry(0.05, 14, 10), brass, rotor).position.set(Math.cos(a) * 0.4, 0.6, -Math.sin(a) * 0.4);
  }
  // Leuchtendes Gewinnfach
  const lit = add(
    new T.RingGeometry(hub, rotorEdge, 6, 1, -step / 2, step).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: "#ffe08a",
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: T.DoubleSide,
    }),
    rotor,
  );
  lit.position.y = 0.215;

  // Kugel mit kurzem Schweif
  const ivory = new T.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.18 });
  const ball = add(new T.SphereGeometry(ballR, 24, 16), ivory, bowl);
  const tail = ctx.own(
    new T.InstancedMesh(
      new T.SphereGeometry(ballR, 10, 8),
      new T.MeshBasicMaterial({ color: "#fff3d0", transparent: true, opacity: 0.28, depthWrite: false }),
      7,
    ),
  );
  tail.frustumCulled = false;
  bowl.add(tail);

  // Gewinnfelder auf dem Tableau: Zahl, Dutzend und höchstens drei Außenfelder.
  const glowing = new T.MeshBasicMaterial({
    color: "#ffd76a",
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const unit = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const winners = Array.from({ length: 5 }, () => add(unit, glowing));

  const chips = ctx.own(chipPile(1200));
  const shades = ctx.own(shadePool(200));
  root.add(chips.root, shades.mesh);

  // Der Croupier stellt eine Messingfigur auf die Ecke des Gewinnfelds.
  const dolly = add(lathe([[0.075, 0], [0.075, 0.03], [0.03, 0.06], [0.022, 0.16], [0.05, 0.2], [0.03, 0.26], [0, 0.28]], 24), brass);

  const beatStart = sectionClock();
  const payStart = sectionClock(false); // Vormerkungen setzen die Frist neu, nicht die Auszahlung
  let plan: { key: string; from: number; target: number } | undefined;
  let lastAngle = 0; // letzter gezeichneter Winkel der Kugel in `spin`, für den nahtlosen Übergang
  const rotorAt = (now: number) => (now / 1000) * rotorSpeed;
  const pocketAngle = (n: number) => -wheel.indexOf(n) * step;

  function setBall(target: T.Object3D | T.Vector3, a: number, r: number, lift = 0) {
    const p = target instanceof T.Object3D ? target.position : target;
    p.set(Math.cos(a) * r, surface(r) + ballR + lift, -Math.sin(a) * r);
  }

  // Jetonstapel. `fall`: ms seit Beginn von `spin`, `pay`: ms seit Beginn der Auszahlung (unter 0 = noch nicht).
  function drawChips(table: CasinoTable, fall: number, pay: number) {
    chips.clear();
    shades.clear();
    const number = viewOf(table.game, "roulette")?.number;
    const fields = new Map<string, { seat: number; amount: number }[]>();
    for (const { seat, slip } of table.stakes ?? [])
      for (const { spot, amount } of slip) fields.set(spot, [...(fields.get(spot) ?? []), { seat, amount }]);
    const total = [...fields.values()].reduce((sum, list) => sum + list.length, 0);
    const cap = total > 120 ? 3 : 8; // hält die Zahl der Jetons auch bei übervollem Tableau klein
    let index = 0;
    for (const [spot, list] of fields) {
      const rect = rectOf(spot);
      list.forEach(({ seat, amount }, i) => {
        const seed = table.round * 31 + seat * 7 + index * 3;
        const delay = Math.min(1600, index++ * 70) + noise(seed) * 80;
        const { radius, dx, dy } = stackAt(i, list.length);
        let x = boardX - board.w / 2 + rect.x + rect.w / 2 + dx;
        let z = -board.h / 2 + rect.y + rect.h / 2 + dy;
        const base = Math.min(cap, chipCount(amount));
        let count = base;
        if (pay >= 0) {
          const quote = number === undefined ? 0 : quoteOf(spot, number);
          if (table.outcome === "played" && quote) {
            count = Math.min(cap + 2, Math.max(base + 1, chipCount(payoutOf(amount, quote)) + 1));
          } else {
            // Verlorene Stapel gleiten zum Croupier, nach einem Abbruch zurück zur Couch.
            const away = ease((pay - (table.outcome === "void" ? 200 : 900)) / 900);
            if (away >= 1) return;
            z += ((table.outcome === "void" ? 3.2 : -2.35) - z) * away;
            x += (boardX - x) * away * 0.35;
          }
        }
        if (fall > delay + 200) shades.add(x + radius * 0.2, 0.0595, z + radius * 0.25, radius * 3.1);
        for (let c = 0; c < count; c++) {
          const since = c < base ? fall - delay - c * 60 : pay - 1900 - (c - base) * 110;
          if (since < 0) continue;
          chips.add(x, 0.06, z, radius, seatColor(seat), c, seed, 1.6 * (1 - clamp01(since / 260)) ** 2);
        }
      });
    }
    chips.commit();
    shades.commit();
  }

  return {
    root,
    update(input, { now, moving }) {
      const { view } = input;
      const table = view.table;
      const game = table && viewOf(table.game, "roulette");
      if (!game) return { shot: shots.table, hall: true };
      const { beat, number, last } = game;
      const t = moving ? now : 0;
      rotor.rotation.y = rotorAt(t);
      owl.pose(t / 1000);

      const elapsed = beat ? now - beatStart(view.step + beat.name, beat.elapsed, input) : 0;
      const clock = table.clock;
      const pay =
        table.stage !== "payout"
          ? -1
          : moving
            ? Math.max(0, now - payStart(String(view.step), clock ? clock.total - clock.left : 0, input))
            : 1e6;

      const row = guestPlaces(view.accounts.length);
      view.accounts.forEach((account, i) => {
        const figure = guestOf(account.seat, account.character);
        figure.root.position.set(row[i], -1.15, rowZ);
        figure.root.rotation.y = Math.atan2(-row[i], 14);
        const plays = table.stakes?.some((s) => s.seat === account.seat);
        figure.mood(t / 1000, table.stage === "payout" ? moodOf(resultOf(table, account.seat)) : beat?.name === "drop" && plays ? "turn" : "calm");
      });

      // Kugel: gleichförmig in `spin`, Hermite-Kurve in `drop`, sonst im letzten Fach.
      const spinning = beat?.name === "spin";
      let tailing = 0;
      let angle: number;
      ball.visible = moving || !beat; // ohne Bewegung erscheint sie erst mit der Auszahlung
      if (spinning) {
        plan = undefined;
        angle = lastAngle = (elapsed / 1000) * ballSpeed;
        setBall(ball, angle, trackR);
        tailing = clamp01(elapsed / 400);
      } else if (beat && number !== undefined) {
        const key = String(view.step);
        if (plan?.key !== key) {
          // Vom gezeichneten Winkel zum Fach, wie es bei der Landung steht. Die Rundenzahl gleicht den Rest aus.
          const from = lastAngle;
          const goal = rotorAt(now - elapsed + landMs) + pocketAngle(number);
          const turns = Math.round((from + rolled - goal) / (Math.PI * 2));
          plan = { key, from, target: goal + turns * Math.PI * 2 };
        }
        const s = clamp01(elapsed / landMs);
        if (s >= 1) {
          angle = rotorAt(t) + pocketAngle(number);
          setBall(ball, angle, pocketR);
        } else {
          angle = hermite(s, plan.from, ballSpeed, plan.target, rotorSpeed, landMs / 1000);
          const r =
            trackR + (1.24 - trackR) * ease((s - 0.42) / 0.36) + (pocketR - 1.24) * ease((s - 0.87) / 0.1);
          // Drei Sprünge, jeder flacher. Der letzte trägt über die Stege ins Fach.
          const q = clamp01((s - 0.64) / 0.36);
          setBall(ball, angle, r, 0.27 * Math.abs(Math.sin(3 * Math.PI * q)) * (1 - 0.75 * q));
          tailing = clamp01(1 - s / 0.4);
        }
      } else {
        angle = rotorAt(t) + pocketAngle(number ?? last[0] ?? 0);
        setBall(ball, angle, pocketR);
      }
      tail.visible = moving && tailing > 0;
      for (let i = 0; i < tail.count; i++) {
        setBall(dummy, angle + (i + 1) * 0.055, trackR);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(tailing * (0.92 - i * 0.11));
        dummy.updateMatrix();
        tail.setMatrixAt(i, dummy.matrix);
      }
      tail.instanceMatrix.needsUpdate = true;

      // Auszahlung: Fach und Gewinnfelder leuchten.
      const won = table.outcome === "played" ? number : undefined;
      const pulse = won === undefined ? 0 : 0.42 + (moving ? 0.16 * Math.sin(now / 260) : 0);
      lit.visible = won !== undefined;
      if (won !== undefined) lit.rotation.y = pocketAngle(won);
      (lit.material as T.MeshBasicMaterial).opacity = pulse;
      glowing.opacity = pulse;
      const hits = won === undefined ? [] : spots.filter((spot) => covers(spot, won));
      winners.forEach((mesh, i) => {
        mesh.visible = i < hits.length;
        if (!mesh.visible) return;
        const r = rectOf(hits[i]);
        mesh.scale.set(r.w, 1, r.h);
        mesh.position.set(boardX - board.w / 2 + r.x + r.w / 2, 0.058, -board.h / 2 + r.y + r.h / 2);
      });

      const mark = won === undefined ? undefined : rectOf("n" + won);
      dolly.visible = !!mark && pay > 700;
      if (mark)
        dolly.position.set(
          boardX - board.w / 2 + mark.x + mark.w - 0.09,
          0.06 + 0.9 * (1 - ease((pay - 700) / 420)),
          -board.h / 2 + mark.y + 0.1,
        );

      drawChips(table, spinning && moving ? elapsed : 1e6, pay);

      const shot =
        table.stage === "bet" || (table.stage === "payout" && table.outcome !== "played")
          ? shots.table
          : table.stage === "payout"
            ? pay < 700
              ? shots.close
              : shots.board
            : spinning
              ? elapsed < 2600
                ? shots.table
                : shots.wheel
              : shots.close;
      return { shot, hall: true };
    },
  };
};
