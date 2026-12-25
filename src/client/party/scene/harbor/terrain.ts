// Ebbe & Flut: Meeresgrund rund um den Kai und im Becken. Das Wasser liest daraus seine Tiefe: ein schmaler heller Schimmer am
// Mauerfuß, gleich dahinter sattes Blau. Der Kai selbst ist gebaut (quay.ts), hier zählt nur, wo er steht.
import { createRelief, type Patch } from "../relief.ts";
import { floorAt, stepAt, waterAt } from "./layout.ts";

export const createSeabed = (stones: readonly Patch[], shades: readonly Patch[]) =>
  createRelief({
    area: { x: -23, z: -21, w: 45, d: 39 },
    cells: { x: 300, z: 260 },
    sample(x, z) {
      const { d, inside } = waterAt(x, z);
      const bed = floorAt(x, z);
      return { height: d < 0.12 ? 0 : Math.max(bed, stepAt(x, z)), bed, zone: [d, inside ? 1 : 0] };
    },
    zones: 2,
    stones,
    shades,
    paint: ground,
  });

const ground = /* glsl */ `
#include <color_fragment>
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
{
  vec2 at = vGround.xz;
  float broad = noise2(at * 0.8), fine = noise2(at * 6.0), grain = noise2(at * 30.0);
  // Graugrüner Grund mit Kieseln, am Mauerfuß bemooste Bruchsteine
  vec3 sand = mix(srgb(118.0, 128.0, 108.0), srgb(160.0, 162.0, 134.0), broad * 0.7 + fine * 0.3) * (0.92 + 0.14 * grain);
  vec2 g = at * 2.6 + 0.4 * vec2(noise2(at * 1.7), noise2(at * 1.7 + 9.0)), id = floor(g);
  vec2 off = vec2(cell2(id), cell2(id + 17.0)) * 0.4 + 0.3;
  float stone = 1.0 - smoothstep(0.26, 0.36, distance(fract(g), off) + 0.16 * cell2(id + 5.0));
  float near = 1.0 - smoothstep(0.5, 1.6, vZone.x + 0.8 * (broad - 0.5));
  sand = mix(sand, mix(srgb(72.0, 82.0, 66.0), srgb(142.0, 140.0, 114.0), cell2(id + 3.0)), stone * (0.2 + 0.7 * near));
  float weed = smoothstep(0.54, 0.7, noise2(at * 0.55 + 23.0) + 0.12 * (fine - 0.5)) * smoothstep(0.8, 1.8, vZone.x) * (1.0 - 0.5 * vZone.y);
  sand = mix(sand, srgb(34.0, 78.0, 72.0) * (0.8 + 0.4 * fine), 0.75 * weed);
  diffuseColor.rgb = sand * (1.0 - 0.42 * vZone.z);
}`;
