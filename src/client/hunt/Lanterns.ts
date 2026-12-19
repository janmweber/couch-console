// Lampionjagd: Papierlampions der Umgebung – auf Pfeilern, an Girlanden und Portalen. Creme und Zonenfarben, nie
// Gold-Orange: Das trägt nur der Läufer. Sie leuchten selbst und sind keine Lichtquellen.
import * as T from "three";
import type { Look } from "./looks.ts";
import type { Kit } from "./models.ts";

// Gerippter Lampion: abwechselnd helle und etwas dunklere Ringe, oben und unten ein Holzdeckel. (x, y, z) ist die Mitte.
export function paperLantern(
  k: Kit, lit: T.Object3D, glow: T.Object3D, look: Look, x: number, y: number, z: number, r: number, h: number, color: string, ribs = 4,
) {
  const dim = "#" + new T.Color(color).multiplyScalar(0.86).getHexString();
  // Als Kegelstümpfe, die aneinander anschließen: runder Umriss mit wenigen Ringen.
  const at = (i: number) => r * (0.5 + 0.5 * Math.sin((i / ribs) * Math.PI));
  for (let i = 0; i < ribs; i++)
    k.tube(glow, i % 2 ? dim : color, x, y - h / 2 + ((i + 0.5) / ribs) * h, z, at(i), h / ribs, at(i + 1), 10);
  for (const s of [-1, 1]) k.tube(lit, look.wood.dark, x, y + s * (h / 2 + h * 0.04), z, r * 0.52, h * 0.1, r * 0.52, 8);
}

// Durchhängendes Seil mit Lampions von a nach b; `color` bestimmt die Farbe je Lampion. Winzige Lampions unter 0,1 m
// sind schlichte Kugeln, ihre Rippen sähe niemand.
export function garland(
  k: Kit, lit: T.Object3D, glow: T.Object3D, look: Look, a: T.Vector3, b: T.Vector3, sag: number, n: number, r: number, color: (i: number) => string,
) {
  const at = (t: number) => new T.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * Math.sin(Math.PI * t));
  const parts = r < 0.1 ? Math.ceil(n / 2) : n * 2;
  for (let i = 0; i < parts; i++) {
    const p = at(i / parts),
      q = at((i + 1) / parts);
    const rope = k.box(lit, look.wood.dark, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, 0.022, 0.022, p.distanceTo(q) + 0.01);
    rope.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), q.sub(p).normalize());
  }
  for (let i = 1; i < n; i++) {
    const p = at(i / n);
    if (r < 0.1) k.ball(glow, color(i), p.x, p.y - r * 1.1, p.z, r * 1.5, r * 1.6, r * 1.5);
    else paperLantern(k, lit, glow, look, p.x, p.y - r * 1.35, p.z, r, r * 1.9, color(i), 3);
  }
}
