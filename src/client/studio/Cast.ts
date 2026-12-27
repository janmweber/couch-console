import * as T from "three";
import { isCharacter } from "../../shared/protocol.ts";
import { seated, type Appearance } from "../mii/appearance.ts";
import { buildMii, heads, legColors, sneaker } from "../mii/meshParts.ts";
import { coats, shirts } from "../Character.tsx";
import type { Kit } from "../hunt/models.ts";

const ink = "#1d1231",
  cream = "#fff0d3",
  gold = "#ffb932",
  rose = "#ff8892";
const sides = [-1, 1];

function eyes(k: Kit, width: number, y: number, z: number, r = 0.073) {
  const g = new T.Group();
  for (const s of sides) {
    k.ball(g, ink, s * width, 0, 0, r, r * 1.35, r * 0.77);
    k.ball(g, "#ffffff", s * width - 0.019, 0.034, r * 0.69, 0.022);
  }
  g.position.set(0, y, z);
  return k.batch(g);
}

// Local +Z points towards the front of the toy. The head can turn independently of the chair.
export function candidate(k: Kit, id: number, turn: number, booth = false, options: Appearance & { seat?: number } = {}) {
  const mii = options.seat === undefined ? undefined : k.looks?.at(options.seat);
  const animal = isCharacter(id) ? id : 0;
  const { box, tube, batch } = k;
  const root = new T.Group(),
    chair = new T.Group(),
    body = new T.Group(),
    head = new T.Group();
  root.rotation.y = turn;
  root.add(body);
  if (!booth) {
    root.add(chair);
    tube(chair, "#262451", 0, 0.055, 0, 0.54, 0.11, 0.44, 36);
    tube(chair, "#97b6ff", 0, 0.14, 0, 0.32, 0.11, 0.12, 32);
    tube(chair, "#8cb0ff", 0, 0.47, 0, 0.1, 0.64, 0.1, 24);
    tube(chair, gold, 0, 0.64, 0, 0.13, 0.055);
    box(chair, "#342568", 0, 0.84, 0, 1.14, 0.24, 0.99, true);
    box(chair, "#8660ef", 0, 0.95, 0, 1.1, 0.17, 0.97, true);
    box(chair, "#372677", 0, 1.33, -0.43, 1.14, 1.06, 0.27, true);
    box(chair, "#845aff", 0, 1.35, -0.405, 1.16, 0.95, 0.27, true);
    for (const s of sides) {
      box(chair, "#5430a4", s * 0.535, 1.11, 0, 0.16, 0.34, 0.8, true);
      box(chair, "#a994ff", s * 0.535, 1.26, 0, 0.19, 0.09, 0.8, true);
    }
    batch(chair);
  }
  // Neben den Stuhl gehört ein Rückenteil auf die Seite, die der Kamera (Welt +z) zugewandt ist.
  const near = turn > 0 ? -1 : 1;
  const hook = booth ? options.chair : ([0.72, 1.14, -0.12] as const);
  const profile: Appearance = {
    ...options, ...(!booth && seated), chair: hook && [hook[0] * near, hook[1], hook[2]],
  };
  const parts = mii
    ? buildMii(k, body, head, mii, profile, !booth)
    : animalParts(k, body, head, animal, booth);
  const { arms, gaze } = parts;
  if (parts.beside) root.add(parts.beside);
  // Tierposen behalten ihren bisherigen Startwert. Miis stehen auch ohne pose() aufrecht.
  if (mii) head.position.y = 2.112;
  const legs = mii && legColors(mii);
  return {
    root,
    // Für eigene Posen anderer Szenen (z. B. Kneipe); das Quizstudio nutzt buzz/pose.
    parts: { body, head, arms, gaze },
    legs,
    headForm: mii && heads[mii.headShape],
    eyeLift: parts.eyeLift, // Feintuning der Augenhöhe, für Masken
    wears: parts.wears,
    shortenHat: parts.shortenHat,
    buzz(t: number, press: number, early: boolean, win: boolean) {
      const cheer = win ? 1 - press : 0;
      body.position.y = cheer * 0.075 * (1 - Math.cos(t * 10)) - press * 0.085;
      head.position.y = 2.112 + 0.018 * Math.sin(t * 2);
      head.rotation.set(
        early ? 0.4 : 0.035 + press * 0.16,
        0.05 * Math.sin(t),
        early ? -0.16 : cheer * 0.09 * Math.sin(t * 6),
      );
      gaze.scale.y = early || t % 4.5 > 4.36 ? 0.12 : 1;
      arms.forEach((a, i) => {
        a.rotation.x = (i === 0 ? -1.98 + 0.91 * press : -1) * (1 - cheer);
        a.rotation.z = sides[i] * (0.15 + cheer * 1.98);
        a.position.z = i === 0 ? 0.285 : 0.13;
      });
    },
    pose(t: number, cheer: boolean, answered: boolean) {
      const lift = cheer ? 0.085 * (1 - Math.cos(t * 10)) : 0;
      body.position.y = lift;
      head.position.y = 2.112 + 0.018 * Math.sin(t * 2);
      head.rotation.set(
        (answered ? 0.1 : 0) + 0.032 * Math.sin(t * 2),
        -0.53 * turn + 0.09 * Math.sin(t * 1.3),
        cheer ? 0.11 * Math.sin(t * 6) : 0.04 * Math.sin(t),
      );
      gaze.scale.y = t % 4.5 > 4.36 ? 0.1 : 1;
      arms.forEach((a, i) => {
        a.rotation.x = cheer ? -0.28 : -0.98;
        a.rotation.z =
          sides[i] * (cheer ? 2.16 + 0.22 * Math.sin(t * 10) : 0.095);
      });
    },
  };
}

type Figure = ReturnType<typeof candidate>;

// Die Spiele drehen die beiden Achsen selbst. Sohlen und Fußebene folgen dem jeweiligen Original.
export function runningLegs(k: Kit, fig: Figure, pants: string, shoes: string, cut: "small" | "round" | "sport") {
  return sides.map((s) => {
    const leg = new T.Group();
    if (fig.legs) {
      k.tube(leg, fig.legs.pants, 0, -0.37, 0, 0.118, 0.74, 0.142, 14);
      k.ball(leg, fig.legs.pants, 0, 0, 0, 0.142, 0.09, 0.142);
      sneaker(k, leg, fig.legs.shoes, 0, cut === "sport" ? -0.92 : -0.91, 0.045, cut === "small" ? 0.94 : cut === "round" ? 1 : 1.08);
      k.batch(leg);
      leg.position.set(s * 0.19, 0.9, 0);
      fig.root.add(leg);
      return leg;
    }
    const color = shoes;
    k.tube(leg, pants, 0, -0.42, 0, 0.12, 0.84, 0.13, 8);
    if (cut === "sport") {
      k.ball(leg, "#fff6e6", 0, -0.87, 0.08, 0.19, 0.06, 0.27);
      k.ball(leg, color, 0, -0.79, 0.08, 0.185, 0.115, 0.26);
    } else {
      k.ball(leg, color, 0, -0.82, 0.07, cut === "small" ? 0.15 : 0.16, 0.09, cut === "small" ? 0.22 : 0.24);
    }
    k.batch(leg);
    leg.position.set(s * 0.19, 0.9, 0);
    fig.root.add(leg);
    return leg;
  });
}

export function standingLegs(k: Kit, g: T.Group, fig: Figure, color: string) {
  for (const s of sides) {
    const x = s * 0.17;
    if (fig.legs) {
      k.tube(g, fig.legs.pants, x, 0.54, 0, 0.118, 0.72, 0.142, 14);
      sneaker(k, g, fig.legs.shoes, x, 0, 0.045, 0.94);
    } else k.tube(g, color, x, 0.45, 0, 0.12, 0.9, 0.12, 8);
  }
}

function animalParts(k: Kit, body: T.Group, head: T.Group, id: number, booth: boolean) {
  const { ball, box, tube, batch } = k;
  const coat = coats[id], shirt = shirts[id];
  ball(body, shirt, 0, 1.36, 0, 0.437, 0.509, 0.39);
  tube(body, cream, 0, 1.69, 0, 0.325, 0.095, 0.34, 24);
  ball(body, gold, 0, 1.42, 0.385, 0.074, 0.074, 0.027);
  ball(head, coat, 0, 0, 0, 0.68, 0.57, 0.566);
  const arms: T.Group[] = [];
  for (const s of sides) {
    if (!booth) {
      ball(body, ink, s * 0.21, 1.05, 0.37, 0.183, 0.16, 0.373);
      ball(body, ink, s * 0.21, 0.9, 0.615, 0.153, 0.239, 0.146);
      box(body, cream, s * 0.21, 0.716, 0.703, 0.344, 0.229, 0.406, true);
      box(body, shirt, s * 0.21, 0.65, 0.705, 0.353, 0.068, 0.42, true);
    }
    const arm = new T.Group();
    arm.position.set(0.387 * s, 1.53, 0.023);
    ball(arm, shirt, 0, -0.119, 0, 0.143, 0.228, 0.15);
    ball(arm, coat, 0, -0.32, 0, 0.144, 0.158, 0.15);
    batch(arm);
    arms.push(arm);
    if (id === 0 || id === 3) {
      tube(
        head,
        id === 0 ? ink : coat,
        s * 0.45,
        0.45,
        0,
        0.265,
        0.662,
        0.028,
        12,
      ).rotation.z = -s * 0.39;
      tube(head, coat, s * 0.456, 0.41, 0, 0.27, 0.54, 0.05, 12).rotation.z =
        -s * 0.39;
      tube(
        head,
        rose,
        s * 0.46,
        0.475,
        0.125,
        0.15,
        0.365,
        0.018,
        10,
      ).rotation.z = -s * 0.39;
    } else if (id === 2) {
      ball(head, coat, s * 0.304, 0.68, 0, 0.186, 0.48, 0.15).rotation.z =
        -s * 0.27;
      ball(head, rose, s * 0.308, 0.705, 0.091, 0.11, 0.35, 0.075).rotation.z =
        -s * 0.27;
    } else if (id === 5) {
      ball(head, coat, s * 0.303, 0.355, 0.193, 0.243);
      ball(head, cream, s * 0.303, 0.371, 0.297, 0.178);
    } else if (id !== 7) {
      const r = id === 4 ? 0.285 : 0.208;
      ball(head, id === 1 ? ink : coat, s * 0.51, 0.365, 0, r, r, 0.168);
      ball(
        head,
        id === 1 ? "#604870" : rose,
        s * 0.509,
        0.368,
        0.087,
        r * 0.674,
        r * 0.67,
        0.11,
      );
    }
    if (id === 0)
      ball(
        head,
        cream,
        s * 0.265,
        -0.188,
        0.247,
        0.367,
        0.258,
        0.302,
      ).rotation.z = s * 0.245;
    if (id === 7)
      ball(head, cream, s * 0.19, -0.045, 0.312, 0.336, 0.41, 0.275);
    if (id === 1)
      ball(
        head,
        "#423351",
        s * 0.264,
        0.037,
        0.473,
        0.167,
        0.226,
        0.103,
      ).rotation.z = -s * 0.49;
    ball(
      head,
      rose,
      s * 0.382,
      -0.126,
      id === 0 ? 0.528 : 0.452,
      0.076,
      0.039,
      0.037,
    );
    // Blanket stitching along the curve of the forehead.
    for (let i = 0; i < 6; i++) {
      const a = 0.39 + i * 0.14;
      box(
        head,
        cream,
        s * 0.388,
        0.472 * Math.sin(a),
        0.468 * Math.cos(a),
        0.064,
        0.014,
        0.017,
      ).rotation.x = -a;
    }
  }
  if (id === 3)
    for (const s of [-1, 0, 1])
      ball(
        head,
        "#683a9f",
        s * 0.14,
        0.43,
        0.328,
        0.04,
        0.16,
        0.036,
      ).rotation.x = -0.8;
  if ([0, 2, 4, 6].includes(id))
    ball(head, cream, 0, -0.135, 0.478, 0.264, 0.17, 0.155);
  if (id === 7) ball(head, gold, 0, -0.109, 0.591, 0.16, 0.085, 0.118);
  else if (id === 5) {
    for (let i = -6; i <= 6; i++)
      ball(
        head,
        ink,
        0.028 * i,
        -0.118 + 0.002 * i * i,
        0.562 - 0.0005 * i * i,
        0.021,
      );
  } else {
    const koala = id === 4;
    ball(
      head,
      ink,
      0,
      koala ? 0 : -0.072,
      id === 3 || id === 1 ? 0.564 : 0.622,
      koala ? 0.119 : 0.084,
      koala ? 0.154 : 0.059,
      0.062,
    );
    for (const s of sides)
      ball(
        head,
        ink,
        s * 0.045,
        -0.181,
        id === 3 || id === 1 ? 0.538 : 0.619,
        0.059,
        0.014,
        0.013,
      ).rotation.z = s * 0.36;
  }
  const gaze =
    id === 5
      ? eyes(k, 0.304, 0.38, 0.45)
      : eyes(k, 0.243, 0.047, id === 1 || id === 7 ? 0.566 : 0.52);
  batch(head);
  head.add(gaze);
  batch(body);
  body.add(head, ...arms);
  return { arms, gaze, beside: undefined, eyeLift: 0, wears: { back: false, leftHand: false }, shortenHat: undefined };
}

export function presenter(k: Kit) {
  const { ball, tube, box, batch } = k;
  const root = new T.Group(),
    head = new T.Group(),
    body = new T.Group();
  const brown = "#b56139";
  ball(body, "#352470", 0, 1.64, 0, 0.553, 0.644, 0.43);
  ball(body, cream, 0, 1.8, 0.26, 0.304, 0.392, 0.211);
  ball(head, brown, 0, 0, 0, 0.796, 0.671, 0.607);
  for (const s of sides) {
    tube(head, brown, s * 0.557, 0.445, 0, 0.258, 0.605, 0.027, 12).rotation.z =
      -s * 0.5;
    ball(head, cream, 0.321 * s, -0.03, 0.333, 0.423, 0.474, 0.292);
    ball(head, "#ff9379", s * 0.491, -0.223, 0.565, 0.09, 0.05, 0.024);
    ball(
      body,
      "#5840aa",
      s * 0.496,
      1.746,
      0.141,
      0.217,
      0.365,
      0.207,
    ).rotation.z = s * 0.408;
    ball(body, "#ff2863", s * 0.116, 1.863, 0.48, 0.135, 0.11, 0.08);
  }
  ball(body, "#b41551", 0, 1.862, 0.536, 0.071);
  ball(head, gold, 0, -0.167, 0.646, 0.117, 0.146, 0.119);
  box(head, gold, 0, 0.031, 0.675, 0.14, 0.037, 0.05);
  const gaze = eyes(k, 0.322, 0.031, 0.616, 0.112);
  batch(head);
  head.add(gaze);
  for (const s of sides) {
    const rim = new T.Mesh(
      new T.TorusGeometry(0.298, 0.025, 10, 48),
      new T.MeshPhongMaterial({ color: gold, specular: 0xffffff }),
    );
    rim.position.set(s * 0.322, 0.033, 0.682);
    head.add(rim);
  }
  const card = new T.Group();
  box(card, gold, 0, 0, 0, 0.544, 0.38, 0.043, true);
  box(card, ink, 0, 0, 0.025, 0.486, 0.326, 0.032, true);
  box(card, gold, 0, 0, 0.045, 0.138, 0.138, 0.022).rotation.z = Math.PI / 4;
  ball(card, brown, -0.25, -0.097, 0.009, 0.127);
  batch(card);
  card.position.set(-0.449, 1.65, 0.673);
  ball(body, brown, 0.555, 1.483, 0.576, 0.187, 0.134, 0.188);
  root.add(batch(body), head, card);
  return {
    root,
    pose(t: number) {
      head.position.y = 2.53 + 0.022 * Math.sin(t * 2);
      head.rotation.set(
        0.04 * Math.sin(t * 2),
        0.255 * Math.sin(t * 0.92),
        0.044 * Math.sin(t),
      );
      card.rotation.z = 0.174 + 0.092 * Math.sin(t * 2);
      gaze.scale.y = t % 5 > 4.86 ? 0.12 : 1;
    },
  };
}
