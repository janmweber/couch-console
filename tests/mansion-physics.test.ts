// Spukvilla: Kollision (Spec 2.4) und Licht-Sichtlinie (Spec 2.5).
import test from "node:test";
import assert from "node:assert/strict";
import {
  clearLine,
  cone,
  ghostRules,
  grid,
  hunterRules,
  lamp,
  lit,
  opaque,
  solidFor,
  type Solid,
} from "../src/shared/mansion.ts";
import { move, turn } from "../src/server/mansionPhysics.ts";

const g = grid("villa");
const hunter = solidFor(g, "hunter");
const ghost = solidFor(g, "ghost");
const light = opaque(g);

// Liegt der Kreis irgendwo in einer festen Kachel?
function overlaps(x: number, z: number, r: number, solid: Solid) {
  for (let row = Math.floor(z) - 1; row <= Math.floor(z) + 1; row++)
    for (let col = Math.floor(x) - 1; col <= Math.floor(x) + 1; col++) {
      if (!solid(col, row)) continue;
      const qx = Math.max(col, Math.min(col + 1, x)),
        qz = Math.max(row, Math.min(row + 1, z));
      if (Math.hypot(x - qx, z - qz) < r - 1e-9) return true;
    }
  return false;
}

test("Kollision: kein Durchtunneln, auch nicht bei 5 m/s oder einem 5-m-Sprung", () => {
  // Wand zwischen Bibliothek und Speisesaal (Spalte 7, Zeilen 4–5).
  let x = 5.5,
    z = 4.5;
  for (let i = 0; i < 40; i++) {
    ({ x, z } = move(x, z, 5 / 20, 0, ghostRules.radius, ghost));
    assert(!overlaps(x, z, ghostRules.radius, ghost));
  }
  assert(Math.abs(x - (7 - ghostRules.radius)) < 1e-9, "steht an der Wand: " + x);
  const jump = move(5.5, 4.5, 5, 0, ghostRules.radius, ghost);
  assert(jump.x < 7);
  // Jäger stoßen an die Tafel, der Geist schwebt darüber.
  const walker = move(11.5, 3.5, 0, -2, hunterRules.radius, hunter);
  assert(Math.abs(walker.z - (3 + hunterRules.radius)) < 1e-9);
  const floater = move(11.5, 3.5, 0, -2, ghostRules.radius, ghost);
  assert(Math.abs(floater.z - 1.5) < 1e-9);
});

test("Kollision: Gleiten an Wand und um Ecken", () => {
  // Schräg gegen die Nordwand des Salons: z bleibt an der Wand, x läuft weiter.
  let x = 19.5,
    z = 1.5;
  for (let i = 0; i < 10; i++) ({ x, z } = move(x, z, 0.1, -0.1, hunterRules.radius, hunter));
  assert(Math.abs(z - (1 + hunterRules.radius)) < 1e-9);
  assert(Math.abs(x - 20.5) < 1e-9);
  // Schräg aus dem Speisesaal gegen die Westwand: entlang der Wand, um die Ecke (8,4) durch die Tür (7,3)
  // und weiter in die Bibliothek.
  x = 8.5;
  z = 4.8;
  for (let i = 0; i < 40; i++) {
    const before = { x, z };
    ({ x, z } = move(x, z, -0.1, -0.1, hunterRules.radius, hunter));
    assert(!overlaps(x, z, hunterRules.radius, hunter));
    assert(Math.hypot(x - before.x, z - before.z) <= 0.15, "Sprung beim Gleiten");
  }
  assert(x < 7 && z < 3.5, `an der Ecke hängen geblieben: ${x}, ${z}`);
  // Steil an der Säule (10,4) vorbei: an der Ecke abgelenkt, dann an der Westseite entlang ohne Sprung.
  x = 9.63;
  z = 3.2;
  for (let i = 0; i < 20; i++) {
    const before = { x, z };
    ({ x, z } = move(x, z, 0.02, 0.1, hunterRules.radius, hunter));
    assert(!overlaps(x, z, hunterRules.radius, hunter));
    assert(Math.hypot(x - before.x, z - before.z) <= 0.12, "Sprung an der Säule");
  }
  assert(z > 5, "an der Säule hängen geblieben");
});

test("Kollision: Türen genau 1 Kachel breit sind passierbar", () => {
  // Bibliothek → Ahnengalerie über (3,6).
  let x = 3.5,
    z = 5.5;
  for (let i = 0; i < 20; i++) ({ x, z } = move(x, z, 0, 0.1, hunterRules.radius, hunter));
  assert(Math.abs(z - 7.5) < 1e-9 && Math.abs(x - 3.5) < 1e-9);
  // Leicht versetzt: die Figur gleitet an der Türzarge in die Öffnung.
  x = 3.3;
  z = 5.5;
  for (let i = 0; i < 25; i++) ({ x, z } = move(x, z, 0, 0.1, hunterRules.radius, hunter));
  assert(z > 7, "Tür bei Versatz nicht passierbar");
});

test("Drehen: höchstens 360°/s, kürzester Weg", () => {
  assert.equal(turn(0, Math.PI / 2, hunterRules.turn), hunterRules.turn);
  // Von 3 rad nach −3 rad ist der kurze Weg über ±π (0,28 rad), nicht 6 rad zurück.
  assert(Math.abs(turn(3, -3, 0.5) - (-3)) < 1e-9);
  assert.equal(turn(0, 0.1, hunterRules.turn), 0.1);
});

test("Licht: Wand, Säule, Möbel, Ecke, Winkel, Reichweite", () => {
  const at = (x: number, z: number, yaw: number) => ({ x, z, yaw });
  // Wand zwischen Bibliothek und Speisesaal blockiert.
  assert.equal(lit(at(4.5, 4.5, 0), 9.5, 4.5, light), false);
  // Säule (10,4) blockiert.
  assert.equal(lit(at(8.5, 4.5, 0), 11.5, 4.5, light), false);
  // Über die Tafel (10–13, 2) hinweg leuchtet die Lampe.
  assert.equal(lit(at(9.5, 2.5, 0), 14.5, 2.5, light), true);
  // Exakt durch eine Wandecke: konservativ blockiert, in beide Richtungen. Daneben durch die Tür: frei.
  assert.equal(clearLine(6.5, 2.5, 8.5, 4.5, light), false);
  assert.equal(clearLine(8.5, 4.5, 6.5, 2.5, light), false);
  assert.equal(lit(at(6.5, 3.5, 0), 8.5, 3.5, light), true);
  // Winkel: 19° innerhalb, 21° außerhalb des halben Öffnungswinkels von 20°.
  const deg = (d: number) => (d * Math.PI) / 180;
  assert.equal(lit(at(2.5, 3.5, 0), 5.5, 3.5 + 3 * Math.tan(deg(19)), light), true);
  assert.equal(lit(at(2.5, 3.5, 0), 5.5, 3.5 + 3 * Math.tan(deg(21)), light), false);
  assert.equal(lit(at(2.5, 3.5, Math.PI), 5.5, 3.5, light), false); // hinter der Lampe
  // Reichweite 6,0 m in der Ahnengalerie.
  assert.equal(lit(at(2.5, 7.5, 0), 2.5 + 5.9, 7.5, light), true);
  assert.equal(lit(at(2.5, 7.5, 0), 2.5 + 6.1, 7.5, light), false);
  // Der gezeichnete Kegel endet an derselben Wand, an der die Trefferprüfung endet.
  const pts = cone(at(4.5, 4.5, 0), light);
  assert.equal(pts.length, lamp.rays + 1);
  const mid = pts[lamp.rays / 2];
  assert(mid.x <= 7 + 1e-6 && mid.x > 6.9, "Kegel endet an der Wand: " + mid.x);
  assert.equal(lit(at(4.5, 4.5, 0), mid.x - 0.05, mid.z, light), true);
});
