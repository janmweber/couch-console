import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { texture, type Kit } from "../hunt/models.ts";

const tau = Math.PI * 2;
const gold = "#ffca59",
  blue = "#86edff",
  purple = "#a082ff",
  dark = "#1d1752";

function marquee(c: CanvasRenderingContext2D) {
  c.translate(512, 512);
  const bg = c.createRadialGradient(0, 0, 20, 0, 0, 510);
  bg.addColorStop(0, "#8851ef");
  bg.addColorStop(0.64, "#442497");
  bg.addColorStop(0.8, "#1d144d");
  bg.addColorStop(1, "#070b30");
  c.fillStyle = bg;
  c.fillRect(-512, -512, 1024, 1024);
  for (let i = 0; i < 60; i++) {
    c.rotate(tau / 60);
    c.fillStyle = "#a58dff36";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-14, -355);
    c.lineTo(14, -355);
    c.fill();
    c.fillStyle = i % 5 ? blue : gold;
    c.fillRect(-3, -397, 6, i % 5 ? 14 : 31);
  }
  for (const [r, color] of [
    [351, gold],
    [410, blue],
    [499, purple],
  ] as const) {
    c.strokeStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 18;
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
  for (let i = 0; i < 36; i++) {
    c.rotate(tau / 36);
    c.fillStyle = "#fff6ce";
    c.shadowColor = "#ff993e";
    c.shadowBlur = 24;
    c.beginPath();
    c.arc(0, -453, 10, 0, tau);
    c.fill();
  }
}
function sign(c: CanvasRenderingContext2D) {
  c.translate(256, 256);
  c.textAlign = "center";
  c.fillStyle = gold;
  c.font = "900 112px sans-serif";
  c.fillText("✦", 0, -60);
  c.font = "900 74px sans-serif";
  c.fillText("QUIZ", 0, 15);
  c.fillStyle = "#fff8ea";
  c.fillText("DUELL", 0, 88);
}

export function buildSet(scene: T.Scene, k: Kit) {
  const { box, ball, tube, batch } = k;
  const hall = new T.Group(),
    light = new T.Group(),
    crowd = new T.Group();
  const radial = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "white");
    g.addColorStop(0.25, "#ffffff77");
    g.addColorStop(1, "#ffffff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  function plane(
    map: T.Texture,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    opacity = 1,
    shine = false,
  ) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: shine ? T.AdditiveBlending : T.NormalBlending,
      }),
    );
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  function shadow(x: number, z: number, r: number) {
    plane(radial, "#050021", x, 0.015, z, r * 2.9, r * 2.28, 0.97).rotation.x =
      -Math.PI / 2;
  }
  const floor = new Reflector(new T.PlaneGeometry(32, 26), {
    color: 0x27244c,
    textureWidth: 640,
    textureHeight: 256,
    multisample: 0,
    clipBias: 0.001,
  });
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  function hoop(r: number, y: number, z: number, color: string, flat = false) {
    const hoop = new T.Mesh(
      new T.TorusGeometry(r, 0.024, 6, 128),
      new T.MeshBasicMaterial({ color }),
    );
    hoop.position.set(0, y, z);
    if (flat) hoop.rotation.x = -Math.PI / 2;
    scene.add(hoop);
  }
  for (const r of [3.8, 4, 5.75])
    hoop(r, 0.006, -0.68, r === 4 ? blue : purple, true);
  box(hall, "#0e0a36", 0, 3, -8, 36, 14, 0.2);
  const dial = new T.Mesh(
    new T.CircleGeometry(2.62, 128),
    new T.MeshBasicMaterial({ map: texture(1024, marquee) }),
  );
  dial.position.set(0, 2.1, -5);
  scene.add(dial);
  hoop(2.86, 2.1, -5, blue);
  hoop(3.21, 2.1, -5, purple);
  const beam = texture(128, (c) => {
    const fade = c.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, "white");
    fade.addColorStop(1, "#ffffff00");
    c.fillStyle = fade;
    c.beginPath();
    c.moveTo(59, 0);
    c.lineTo(69, 0);
    c.lineTo(128, 128);
    c.lineTo(0, 128);
    c.fill();
  });
  const spots = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const h = 0.29 * (i + 1),
        z = -2.56 - i * 0.41;
      box(hall, dark, s * 4.18, h / 2, z, 1.9, h, 0.43);
      box(light, "#a8a6ff", s * 4.18, h - 0.14, z + 0.22, 1.85, 0.172, 0.03);
      plane(
        radial,
        "#743aff",
        s * 4.18,
        h - 0.14,
        z + 0.245,
        3.8,
        0.89,
        0.54,
        true,
      );
    }
    for (const x of [3.04, 5.34]) {
      box(hall, "#292286", s * x, 3.3, -4.41, 0.4, 8, 0.74).rotation.z =
        s * 0.087;
      box(light, blue, s * x, 3.3, -4, 0.057, 8, 0.04).rotation.z = s * 0.087;
    }
    for (let row = 0; row < 5; row++) {
      const z = -2.1 - row * 0.93,
        y = 0.24 + row * 0.66;
      box(hall, dark, s * 9, y * 0.5, z, 7, y, 1);
      box(
        light,
        row % 2 ? purple : blue,
        s * 9,
        y - 0.11,
        z + 0.51,
        7,
        0.046,
        0.026,
      );
      for (let j = 0; j < 5; j++) {
        const x = s * (5.77 + j * 0.83 + (row % 2) * 0.36);
        const fur = ["#513364", "#806480", "#38316a", "#402e6c", "#265883"][
          (j + row * 3) % 5
        ];
        ball(crowd, "#282863", x, y + 0.24, z, 0.326, 0.36, 0.25);
        ball(crowd, fur, x, y + 0.647, z, 0.342, 0.308, 0.32);
        for (const side of [-1, 1]) {
          ball(crowd, fur, x + side * 0.225, y + 0.88, z, 0.095);
          ball(
            crowd,
            dark,
            x + side * 0.12,
            y + 0.65,
            z + 0.299,
            0.037,
            0.053,
            0.038,
          );
        }
        ball(crowd, "#90618f", x, y + 0.557, z + 0.306, 0.098, 0.061, 0.041);
      }
    }
    for (let j = 0; j < 9; j++) {
      const x = s * (3.52 + 0.56 * j),
        y = 3.19 + 0.106 * Math.sin(j * 0.75);
      ball(light, "#fffde5", x, y, -4.59, 0.065);
      plane(radial, j % 2 ? blue : "#fff1af", x, y, -4.48, 1.09, 1.09, 1, true);
    }
    for (const x of [2.28, 5.34, 7.52]) {
      const spot = plane(
        beam,
        x === 5.34 ? "#a56aff" : "#4d9aff",
        s * x,
        2.12,
        -1.96,
        2.68,
        6.83,
        0.52,
        true,
      );
      spot.rotation.z = (x === 5.34 ? -0.42 : 0.47) * s;
      spots.push({ spot, angle: spot.rotation.z });
    }
    plane(
      radial,
      "#5651ff",
      s * 3.52,
      0.012,
      -0.2,
      6,
      6,
      0.46,
      true,
    ).rotation.x = -Math.PI / 2;
    plane(
      radial,
      "#ae42ff",
      s * 1.78,
      0.013,
      -0.6,
      2.4,
      6,
      0.32,
      true,
    ).rotation.x = -Math.PI / 2;
    // Slim inward-facing displays on the two sides of the lectern.
    for (let i = 0; i < 3; i++)
      box(
        light,
        i ? blue : gold,
        s * 1.03,
        1.49 - i * 0.077,
        -0.19,
        i ? 0.438 : 0.26,
        0.023,
        0.012,
      ).rotation.y = s * 0.811;
    tube(hall, "#a4baff", 0.917 * s, 0.723, -0.257, 0.046, 1.364);
    box(
      hall,
      dark,
      s * 0.963,
      1.413,
      -0.246,
      0.682,
      0.445,
      0.11,
      true,
    ).rotation.y = s * 0.811;
    box(
      light,
      "#6546ba",
      s * 1.011,
      1.413,
      -0.204,
      0.602,
      0.34,
      0.014,
    ).rotation.y = s * 0.811;
  }
  tube(hall, dark, 0, 0.136, -0.6, 1.02, 0.261, 0.839, 48);
  tube(light, blue, 0, 0.158, -0.6, 0.951, 0.042, 0.924, 48);
  tube(hall, "#4f3ba5", 0, 0.799, -0.6, 0.542, 1.14, 0.794, 48);
  tube(hall, gold, 0, 1.304, -0.6, 0.92, 0.123, 0.93, 48);
  tube(hall, dark, 0, 1.383, -0.6, 0.947, 0.079, 0.947, 48);
  tube(light, gold, 0, 0.298, -0.6, 0.62, 0.034, 0.62, 48);
  plane(texture(512, sign), "white", 0, 0.802, 0.196, 1.286, 1.286).rotation.x =
    -0.19;
  shadow(0, -0.6, 1.3);
  scene.add(batch(hall), batch(light, true), batch(crowd));
  return { floor, shadow, spots };
}
