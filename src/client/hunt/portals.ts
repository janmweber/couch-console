// Lampionjagd: findet die Durchgänge, an denen ein Torbogen zur nächsten Zone steht. Rein aus dem Grundriss, ohne
// Three.js, damit tests/hunt-maps.test.ts jede Arena prüfen kann. Pfosten stehen immer an festen Kacheln, nie im Weg.
import { depth, width, zoneOf, type Solid, type Zone } from "../../shared/hunt.ts";

export type Portal = {
  x: number; // Mitte des Bogens
  z: number;
  dx: number; // Laufrichtung: (1, 0) oder (0, 1)
  dz: number;
  span: number; // lichte Weite
  shift: [number, number]; // Versatz der beiden Pfosten in Laufrichtung zur festen Kachel hin (−1, 0, 1)
  // Je Hälfte der Öffnung (bei einheitlicher Zone nur ein Eintrag) die Zone voraus und zurück.
  signs: { at: number; ahead: Zone; back: Zone }[];
};
const look = 2.5; // So weit hinter dem Bogen gilt eine Zone als „voraus“.
const widest = 4;

export function findPortals(solid: Solid): Portal[] {
  const found: (Portal & { far: number })[] = [];
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
  ]) {
    const lines = dx ? width : depth,
      along = dx ? depth : width;
    // Kachel vor (side = -1) bzw. hinter (side = 0) der Linie.
    const cell = (line: number, i: number, side: number): [number, number] => (dx ? [line + side, i] : [i, line + side]);
    const blocked = (line: number, i: number, side: number) => solid(...cell(line, i, side));
    for (let line = 1; line < lines; line++) {
      let from = 0;
      for (let i = 0; i <= along; i++) {
        if (i < along && !blocked(line, i, -1) && !blocked(line, i, 0)) continue;
        const span = i - from,
          start = from;
        from = i + 1;
        if (span < 2 || span > widest || start < 1 || i >= along) continue;
        const zone = (s: number, d: number): Zone => (dx ? zoneOf(line + d, s) : zoneOf(s, line + d));
        const open = (s: number, d: number) => !solid(...((dx ? [line + d, s] : [s, line + d]).map(Math.floor) as [number, number]));
        // Führt nur eine Hälfte in eine andere Zone, gilt ihr Schild für den ganzen Bogen.
        const half = [start + span / 4, i - span / 4]
          .map((s) => ({ at: s - start - span / 2, ahead: zone(s, look), back: zone(s, -look) }))
          .filter((h) => h.ahead !== h.back && open(h.at + start + span / 2, look) && open(h.at + start + span / 2, -look));
        if (!half.length) continue;
        const same = half.length < 2 || (half[0].ahead === half[1].ahead && half[0].back === half[1].back);
        // Abstand zur Zonengrenze: Von mehreren Bögen in derselben Gasse bleibt der nächste, bei Gleichstand der
        // näher zur Kartenmitte. So stehen die Bögen so symmetrisch wie der Grundriss.
        let far = 0;
        const s = start + span / 2 + half[0].at;
        while (far < look && zone(s, far + 0.1) === zone(s, -far - 0.1)) far += 0.5;
        const lean = (at: number) => (blocked(line, at, -1) ? (blocked(line, at, 0) ? 0 : -1) : 1);
        found.push({
          x: dx ? line : start + span / 2, z: dx ? start + span / 2 : line, dx, dz, span,
          shift: [lean(start - 1), lean(i)],
          signs: same ? [{ ...half[0], at: 0 }] : half,
          far: far + Math.abs(line - lines / 2) / 100,
        });
      }
    }
  }
  // Nie zwei Bögen kurz hintereinander; nur rund um den Zentralplatz dürfen sie dichter stehen.
  const toMiddle = (p: Portal) => p.signs.some((s) => s.ahead === "mitte" || s.back === "mitte");
  return found
    .filter((p) => !found.some((o) => o.far < p.far && Math.hypot(o.x - p.x, o.z - p.z) < (toMiddle(p) ? 3 : 4)))
    .map(({ far: _far, ...p }) => p);
}

// Mittelpunkte der beiden Pfosten in der Welt. `thick` = Pfostenbreite, `proud` = erlaubter Überstand in den Weg.
export function postsOf(p: Portal, thick: number, proud: number) {
  const out = p.span / 2 + thick / 2 - proud;
  return ([-1, 1] as const).map((s, i) => {
    const back = p.shift[i] * (thick / 2 - proud);
    return { x: p.x + p.dx * back + p.dz * s * out, z: p.z + p.dz * back + p.dx * s * out };
  });
}
