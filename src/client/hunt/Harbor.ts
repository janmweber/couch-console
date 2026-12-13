import type { Group } from "three";
import type { Block } from "../../shared/fair.ts";
import type { Kit } from "./models.ts";

const snow = "#e3f6ff",
  ice = "#91e4f4",
  ink = "#233054",
  warm = "#ffea82";
export function landmark(k: Kit, world: Group, bulbs: Group, b: Block) {
  const { box, ball, tube } = k;
  const { kind, x, z, w, d, color } = b;
  const r = w / 2;
  if (kind === "beacon") {
    box(world, ink, x, 0.57, z, w, 1.14, d, true);
    box(world, snow, x, 1.15, z, w + 0.08, 0.22, d + 0.08, true);
    for (let i = 0; i < 5; i++) {
      const radius = 1.79 - i * 0.145;
      tube(
        world,
        i % 2 ? snow : color,
        x,
        1.68 + i * 0.89,
        z,
        radius,
        0.9,
        radius - 0.145,
        18,
      );
      for (const side of [-1, 1]) {
        if (i % 2 === 0)
          box(
            bulbs,
            warm,
            x,
            1.68 + i * 0.89,
            z + side * (radius - 0.08),
            0.39,
            0.55,
            0.13,
            true,
          );
        else
          box(
            world,
            ink,
            x + side * (radius - 0.08),
            1.68 + i * 0.89,
            z,
            0.14,
            0.56,
            0.4,
            true,
          );
      }
    }
    tube(world, ink, x, 5.75, z, 1.6, 0.33, 1.6, 20);
    tube(bulbs, warm, x, 6.52, z, 0.95, 1.31, 0.95, 20);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      tube(world, ink, x + Math.cos(a), 6.51, z + Math.sin(a), 0.062, 1.4);
      ball(
        bulbs,
        warm,
        x + 1.57 * Math.cos(a),
        5.78,
        z + 1.57 * Math.sin(a),
        0.08,
      );
    }
    tube(world, color, x, 7.66, z, 1.45, 1.04, 0.17, 16);
    tube(world, snow, x, 7.98, z, 0.85, 0.64, 0.12, 16);
    ball(bulbs, warm, x, 8.35, z, 0.18);
  } else if (kind === "pine") {
    box(world, "#764852", x, 0.45, z, w, 0.9, d, true);
    box(world, snow, x, 0.91, z, w + 0.04, 0.25, d + 0.04, true);
    for (let i = 0; i < 3; i++) {
      const size = r * (1 - i * 0.217),
        y = 2.14 + i * 1.05;
      tube(world, color, x, y, z, size, 2.4, 0.05, 12);
      tube(world, snow, x, y + 0.31, z, size * 0.88, 2.18, 0.03, 12);
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5 + i;
        ball(
          bulbs,
          j % 2 ? warm : "#ff8fa8",
          x + Math.cos(a) * size * 0.9,
          y - 1,
          z + Math.sin(a) * size * 0.9,
          0.098,
        );
      }
    }
    ball(bulbs, warm, x, 5.65, z, 0.24);
  } else if (kind === "snowman") {
    box(world, ice, x, 0.35, z, w, 0.7, d, true);
    ball(world, snow, x, 1.56, z, 1.63, 1.37, 1.59);
    ball(world, snow, x, 3.37, z, 1.14, 1.07, 1.13);
    tube(world, color, x, 2.56, z, 1.2, 0.36, 1.16, 18);
    box(
      world,
      color,
      x + 0.67,
      2.1,
      z + 1.19,
      0.47,
      1.2,
      0.24,
      true,
    ).rotation.x = -0.58;
    for (const s of [-1, 1]) {
      ball(world, ink, x + 0.38 * s, 3.59, z + 1.054, 0.102);
      tube(world, "#8d574e", x + s * 1.57, 2, z, 0.088, 1.28).rotation.z =
        -s * 0.91;
      ball(world, color, x + s * 2.08, 2.4, z, 0.27, 0.39, 0.27);
    }
    tube(world, "#ff882a", x, 3.31, z + 1.42, 0.206, 0.81, 0).rotation.x =
      Math.PI / 2;
    for (let i = 0; i < 3; i++)
      ball(world, ink, x, 1.18 + i * 0.395, z + 1.54, 0.12);
    tube(world, ink, x, 4.23, z, 1.2, 0.16, 1.2, 20);
    tube(world, ink, x, 4.69, z, 0.798, 0.96, 0.8, 20);
    tube(world, color, x, 4.47, z, 0.814, 0.2, 0.81, 20);
    tube(world, snow, x, 5.2, z, 0.83, 0.116, 0.83, 20);
  }
}
