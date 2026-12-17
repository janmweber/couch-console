import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  aim,
  bayAnchors,
  bays,
  camera as cam,
  caseSize,
  framePoints,
  rows,
} from "../src/client/bomb/scene/layout.ts";
import { frame } from "../src/client/bomb/scene/camera.ts";

// Freie Fläche wie im HUD bei 1280 × 720 bzw. 1920 × 1080: links neben der Regelliste, unter der Kopfzeile.
const screens = [
  { width: 1280, height: 720, region: { x: 31, y: 110, w: 690, h: 585 } },
  { width: 1920, height: 1080, region: { x: 46, y: 165, w: 1035, h: 878 } },
  { width: 1366, height: 768, region: { x: 33, y: 117, w: 736, h: 624 } },
];

test("Schachtraster für 2–8 Plätze: richtige Reihen, keine Überlappung, alles in der Wanne", () => {
  const expected: Record<number, number[]> = {
    2: [2],
    3: [3],
    4: [2, 2],
    5: [3, 2],
    6: [3, 3],
    7: [4, 3],
    8: [4, 4],
  };
  for (let n = 2; n <= 8; n++) {
    assert.deepEqual(rows(n), expected[n]);
    const list = bays(n);
    assert.equal(list.length, n);
    const size = caseSize(n);
    for (const [i, a] of list.entries()) {
      assert(Math.abs(a.x) + a.w / 2 < size.w / 2, `n ${n}: Schacht ${i} ragt seitlich heraus`);
      assert(Math.abs(a.z) + a.d / 2 < size.d / 2, `n ${n}: Schacht ${i} ragt hinten/vorn heraus`);
      for (const b of list.slice(i + 1))
        assert(
          Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2,
          `n ${n}: Schächte überlappen`,
        );
    }
    // Lesereihenfolge: hinten vor vorn, links vor rechts.
    for (let i = 1; i < n; i++)
      assert(list[i].z > list[i - 1].z || (list[i].z === list[i - 1].z && list[i].x > list[i - 1].x));
  }
});

test("Kamera: 3/4-Schrägansicht zwischen 35° und 50°, Koffer und Namensanker im freien Bildbereich", () => {
  for (const { width, height, region } of screens)
    for (let n = 2; n <= 8; n++) {
      const c = new T.PerspectiveCamera();
      frame(c, n, width, height, region);
      const dir = new T.Vector3();
      c.getWorldDirection(dir);
      const tilt = (Math.asin(-dir.y) * 180) / Math.PI;
      assert(tilt >= 35 && tilt <= 50, `Neigung ${tilt.toFixed(1)}°`);
      assert(c.position.z > 0 && c.position.y > 0, "Kamera vor und über der Werkbank, keine Egoperspektive");
      for (const [x, y, z] of [...framePoints(n), ...bayAnchors(n)]) {
        const v = new T.Vector3(x, y, z).project(c);
        const px = (v.x * 0.5 + 0.5) * width;
        const py = (-v.y * 0.5 + 0.5) * height;
        assert(v.z < 1, "vor der Kamera");
        assert(
          px >= region.x && px <= region.x + region.w && py >= region.y && py <= region.y + region.h,
          `${width}×${height}, n ${n}: Punkt (${x}, ${y}, ${z}) bei ${px.toFixed(0)}/${py.toFixed(0)} außerhalb`,
        );
      }
      // Der Koffer füllt die Fläche sinnvoll aus: nicht winzig.
      const ps = framePoints(n).map(([x, y, z]) => new T.Vector3(x, y, z).project(c));
      const spanX = ((Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x))) / 2) * width;
      const spanY = ((Math.max(...ps.map((p) => p.y)) - Math.min(...ps.map((p) => p.y))) / 2) * height;
      assert(spanX > region.w * 0.55 || spanY > region.h * 0.55, `n ${n}: Koffer zu klein`);
    }
});

test("Namensanker benachbarter Schächte liegen weit genug auseinander für Schilder", () => {
  const { width, height, region } = screens[0];
  for (let n = 2; n <= 8; n++) {
    const c = new T.PerspectiveCamera();
    frame(c, n, width, height, region);
    const pts = bayAnchors(n).map(([x, y, z]) => {
      const v = new T.Vector3(x, y, z).project(c);
      return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height };
    });
    for (const [i, a] of pts.entries())
      for (const b of pts.slice(i + 1))
        assert(
          Math.abs(a.x - b.x) >= 120 || Math.abs(a.y - b.y) >= 40,
          `n ${n}: Schilder überdecken sich (${a.x.toFixed(0)}/${a.y.toFixed(0)} – ${b.x.toFixed(0)}/${b.y.toFixed(0)})`,
        );
  }
  assert.equal(aim(4, region).focal.toFixed(0), (region.h / 2 / Math.tan(cam.fov / 2)).toFixed(0));
});
