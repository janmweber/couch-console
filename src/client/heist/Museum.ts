// Prozedurales Museums-Diorama: Boden, geschnittene Wände, Vitrinen, Exponate, Schächte, Figuren.
import * as T from "three";
import { candidate } from "../studio/Cast.ts";
import { texture, type Kit } from "../hunt/models.ts";
import { depth, tile, width, type Grid, type LaserDef } from "../../shared/heist.ts";
import type { Exhibit } from "../../shared/heistMaps.ts";

const gold = "#e8b84a";

// Wandhöhe: Rückwand hoch, Innenwände halbhoch, Vorderkante fast flach (Puppenhaus-Schnitt).
function wallHeight(row: number) {
  return row === 0 ? 2.2 : row === depth - 1 ? 0.22 : 0.9;
}

export function marble() {
  const t = texture(512, (c) => {
    c.fillStyle = "#1c2030";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = (i + j) % 2 ? "#262b3e" : "#20253a";
        c.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
      }
    // Adern: deterministische Zufallswege.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    c.lineWidth = 1.3;
    for (let k = 0; k < 26; k++) {
      c.strokeStyle = `rgba(200,210,240,${0.05 + rnd() * 0.09})`;
      let x = rnd() * 512,
        y = rnd() * 512;
      c.beginPath();
      c.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += (rnd() - 0.35) * 40;
        y += (rnd() - 0.5) * 40;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(width / 4, depth / 4);
  return t;
}

export function glowTexture(inner: string) {
  return texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

export function building(k: Kit, g: Grid) {
  const world = new T.Group();
  const walls = new T.Group();
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const t = tile(g, col, row);
      const x = col + 0.5,
        z = row + 0.5;
      if (t === "#") {
        const h = wallHeight(row);
        k.box(walls, "#b9b2a6", x, h / 2, z, 1, h, 1);
        k.box(walls, "#efe6d4", x, h + 0.02, z, 1.001, 0.04, 1.001);
      } else if (t === "~") k.box(walls, "#2e3a55", x, 0.012, z, 0.86, 0.02, 0.86);
      else if (t === "A")
        k.box(walls, "#3a3446", x, 0.008, z, 1, 0.012, 1);
      if (t === "E" || t === "X") {
        k.box(walls, "#0d0f16", x, 0.02, z, 0.82, 0.04, 0.82);
        for (let s = -2; s <= 2; s++)
          k.box(walls, "#4b5266", x + s * 0.15, 0.05, z, 0.05, 0.03, 0.74);
      }
      if (t === "D")
        for (const s of [-1, 1]) {
          const vertical = tile(g, col - 1, row) !== "#";
          k.box(
            walls,
            "#5a5f6e",
            x + (vertical ? 0 : s * 0.47),
            0.6,
            z + (vertical ? s * 0.47 : 0),
            0.08,
            1.2,
            0.08,
          );
        }
    }
  // Sockel der Vitrinen.
  for (const v of g.vitrines) {
    k.box(walls, "#2a2333", v.col + 0.5, 0.25, v.row + 0.5, 0.78, 0.5, 0.78, true);
    k.box(walls, "#c99a3d", v.col + 0.5, 0.51, v.row + 0.5, 0.8, 0.03, 0.8);
  }
  world.add(k.batch(walls));
  return world;
}

export function exhibit(k: Kit, kind: Exhibit, owned: T.Object3D[]) {
  const g = new T.Group();
  if (kind === "krone") {
    k.tube(g, gold, 0, 0.1, 0, 0.17, 0.1, 0.17, 18);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.tube(g, gold, Math.cos(a) * 0.15, 0.22, Math.sin(a) * 0.15, 0.04, 0.14, 0.001, 6);
      k.ball(g, i % 2 ? "#ff3d5a" : "#4fd2ff", Math.cos(a) * 0.17, 0.1, Math.sin(a) * 0.17, 0.035);
    }
  } else if (kind === "statue") {
    k.tube(g, gold, 0, 0.05, 0, 0.12, 0.1, 0.12, 12);
    k.ball(g, gold, 0, 0.22, 0, 0.09, 0.16, 0.08);
    k.ball(g, gold, 0, 0.42, 0, 0.07);
    k.ball(g, gold, 0.09, 0.3, 0, 0.03, 0.1, 0.03).rotation.z = -0.6;
  } else if (kind === "vase") {
    const pts = [
      [0.05, 0],
      [0.12, 0.05],
      [0.15, 0.17],
      [0.1, 0.3],
      [0.07, 0.36],
      [0.09, 0.4],
    ].map(([x, y]) => new T.Vector2(x, y));
    const m = new T.Mesh(
      new T.LatheGeometry(pts, 18),
      new T.MeshLambertMaterial({ color: "#c8673a" }),
    );
    owned.push(m);
    g.add(m);
  } else if (kind === "diamant") {
    const m = new T.Mesh(
      new T.OctahedronGeometry(0.16, 0),
      new T.MeshBasicMaterial({ color: "#c8f6ff" }),
    );
    m.scale.y = 1.3;
    m.position.y = 0.22;
    m.userData.spin = true;
    owned.push(m);
    g.add(m);
  } else {
    k.box(g, gold, 0, 0.25, 0, 0.5, 0.4, 0.04);
    const art = texture(128, (c) => {
      c.fillStyle = "#1d3b5e";
      c.fillRect(0, 0, 128, 128);
      const colors = ["#f2c14e", "#f78154", "#4d9078", "#b4436c", "#5fad56"];
      let seed = 3;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = colors[i % colors.length];
        c.beginPath();
        c.arc(rnd() * 128, rnd() * 128, 10 + rnd() * 30, 0, Math.PI * 2);
        c.fill();
      }
    });
    const m = new T.Mesh(
      new T.PlaneGeometry(0.42, 0.32),
      new T.MeshBasicMaterial({ map: art }),
    );
    m.position.set(0, 0.25, 0.025);
    owned.push(m);
    g.add(m);
  }
  // Nur Kit-Teile zusammenfassen, eigene Meshes bleiben erhalten.
  const kit = new T.Group();
  for (const child of [...g.children])
    if ((child as T.Mesh).userData.tint) kit.add(child);
  if (kit.children.length) g.add(k.batch(kit));
  return g;
}

// Silhouette und Live-Figur des Diebs: vorhandene Figur ohne Stuhl plus Maske und Mütze.
export function burglar(k: Kit, character: number) {
  const fig = candidate(k, character, 0, true);
  const root = new T.Group();
  const extra = new T.Group();
  k.box(extra, "#0b0b12", 0, 2.17, 0.27, 0.74, 0.15, 0.16, true);
  k.ball(extra, "#20222d", 0, 2.38, -0.02, 0.62, 0.34, 0.58);
  k.ball(extra, "#d8434f", 0, 2.7, -0.02, 0.12);
  for (const s of [-1, 1]) k.tube(extra, "#151824", s * 0.17, 0.45, 0, 0.12, 0.9, 0.12, 8);
  fig.root.add(k.batch(extra));
  fig.root.scale.setScalar(0.5);
  fig.root.position.y = -0.05;
  root.add(fig.root);
  return root;
}

export function ghostOf(live: T.Object3D) {
  const ghost = live.clone(true);
  const dark = new T.MeshBasicMaterial({ color: "#0a0d1c", transparent: true, opacity: 0.9 });
  const rim = new T.MeshBasicMaterial({ color: "#7de8ff", transparent: true, opacity: 0.7, side: T.BackSide });
  ghost.traverse((o) => {
    if (o instanceof T.Mesh) o.material = dark;
  });
  const outline = live.clone(true);
  outline.traverse((o) => {
    if (o instanceof T.Mesh) o.material = rim;
  });
  outline.scale.multiplyScalar(1.07);
  outline.position.y -= 0.03;
  const g = new T.Group();
  g.add(outline, ghost);
  return { group: g, dark, rim };
}

// Laser-Schranke: zwei rote Strahlen übereinander, Emitter-Pfosten, Glühen. Zustand per update().
// Alles sind Meshes, damit disposeScene sie vollständig freigibt (keine Sprites).
export type LaserState = "on" | "warm" | "off" | "jam";
export function laserRig(l: LaserDef) {
  const root = new T.Group();
  const len = l.to - l.from;
  const mid = (l.from + l.to) / 2;
  const horizontal = l.axis === "h";
  const beamMat = new T.MeshBasicMaterial({ color: "#ff2a40", transparent: true, opacity: 0.95 });
  const glowMat = new T.MeshBasicMaterial({
    color: "#ff2a40",
    transparent: true,
    opacity: 0.35,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const grey = new T.MeshBasicMaterial({ color: "#8b909e", transparent: true, opacity: 0.6 });
  const post = new T.MeshLambertMaterial({ color: "#2a2f40" });
  const led = new T.MeshBasicMaterial({ color: "#ff2a40" });
  const beam = new T.CylinderGeometry(0.028, 0.028, len, 8);
  const halo = new T.CylinderGeometry(0.09, 0.09, len, 8);
  const dash = new T.CylinderGeometry(0.022, 0.022, 0.22, 6);
  const at = (a: number, y: number, b: number) =>
    horizontal ? new T.Vector3(b, y, a) : new T.Vector3(a, y, b);
  const lay = (m: T.Mesh) => {
    if (horizontal) m.rotation.z = Math.PI / 2;
    else m.rotation.x = Math.PI / 2;
  };
  const live = new T.Group();
  const jam = new T.Group();
  for (const y of [0.3, 0.72]) {
    const b = new T.Mesh(beam, beamMat);
    const h = new T.Mesh(halo, glowMat);
    lay(b);
    lay(h);
    b.position.copy(at(l.at, y, mid));
    h.position.copy(b.position);
    live.add(b, h);
    for (let d = l.from + 0.15; d < l.to - 0.1; d += 0.5) {
      const m = new T.Mesh(dash, grey);
      lay(m);
      m.position.copy(at(l.at, y, d));
      jam.add(m);
    }
  }
  for (const end of [l.from, l.to]) {
    const p = new T.Mesh(new T.BoxGeometry(0.16, 1.0, 0.16), post);
    p.position.copy(at(l.at, 0.5, end));
    const e = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), led);
    e.position.copy(at(l.at, 0.72, end));
    root.add(p, e);
  }
  root.add(live, jam);
  return {
    root,
    update(state: LaserState, t: number) {
      live.visible = state === "on" || (state === "warm" && Math.floor(t * 14) % 2 === 0);
      jam.visible = state === "jam";
      beamMat.opacity = state === "warm" ? 0.55 : 0.95;
      glowMat.opacity = state === "on" ? 0.28 + 0.08 * Math.sin(t * 40) : 0.15;
      led.color.set(state === "on" ? "#ff2a40" : state === "warm" ? "#ffb347" : state === "jam" ? "#8b909e" : "#3b1a22");
    },
  };
}

// Überwachungskamera: Mast mit schwenkbarem Kopf (Blickrichtung +x, Drehung um y).
export function cameraRig() {
  const root = new T.Group();
  const head = new T.Group();
  const body = new T.MeshLambertMaterial({ color: "#dfe3ee" });
  const led = new T.MeshBasicMaterial({ color: "#46ff9b" });
  const pole = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2.0, 8), new T.MeshLambertMaterial({ color: "#30364a" }));
  pole.position.y = 1.0;
  const shell = new T.Mesh(new T.BoxGeometry(0.46, 0.22, 0.24), body);
  shell.position.x = 0.1;
  const lens = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.1, 12), new T.MeshBasicMaterial({ color: "#0b0f1a" }));
  lens.rotation.z = Math.PI / 2;
  lens.position.x = 0.36;
  const lamp = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), led);
  lamp.position.set(0.05, 0.14, 0);
  head.position.y = 2.08;
  head.add(shell, lens, lamp);
  root.add(pole, head);
  return {
    root,
    head,
    // Gestört: Kopf kippt nach unten, rote Diode blinkt.
    update(down: boolean, t: number) {
      head.rotation.z = down ? -0.7 : 0;
      led.color.set(down ? (Math.floor(t * 4) % 2 ? "#ff2a40" : "#3b1a22") : "#46ff9b");
    },
  };
}

// NPC-Wache: kleine Figur mit Mütze und Laterne, Blickrichtung +x. Farbe = Platzfarbe des steuernden Spielers.
export function guardFigure(color: string) {
  const root = new T.Group();
  const body = new T.MeshLambertMaterial({ color });
  const dark = new T.MeshLambertMaterial({ color: "#1c2236" });
  const skin = new T.MeshLambertMaterial({ color: "#f0c9a0" });
  const lamp = new T.MeshBasicMaterial({ color: "#ffe27a" });
  const star = new T.MeshBasicMaterial({ color: "#ffd84a" });
  const legGeo = new T.BoxGeometry(0.13, 0.42, 0.15);
  const legs = [-1, 1].map((s) => {
    const pivot = new T.Group();
    pivot.position.set(0, 0.42, s * 0.09);
    const leg = new T.Mesh(legGeo, dark);
    leg.position.y = -0.21;
    pivot.add(leg);
    root.add(pivot);
    return pivot;
  });
  const torso = new T.Mesh(new T.CapsuleGeometry(0.2, 0.34, 4, 10), body);
  torso.position.y = 0.72;
  const head = new T.Mesh(new T.SphereGeometry(0.16, 12, 9), skin);
  head.position.y = 1.14;
  const cap = new T.Mesh(new T.CylinderGeometry(0.17, 0.19, 0.1, 12), dark);
  cap.position.y = 1.29;
  const brim = new T.Mesh(new T.BoxGeometry(0.2, 0.03, 0.3), dark);
  brim.position.set(0.12, 1.24, 0);
  const arm = new T.Mesh(new T.BoxGeometry(0.28, 0.08, 0.08), body);
  arm.position.set(0.18, 0.78, 0.2);
  const lantern = new T.Mesh(new T.SphereGeometry(0.075, 10, 8), lamp);
  lantern.position.set(0.34, 0.74, 0.2);
  const stars = new T.Group();
  for (let i = 0; i < 3; i++) {
    const m = new T.Mesh(new T.OctahedronGeometry(0.06, 0), star);
    m.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.25, 0, Math.sin((i / 3) * Math.PI * 2) * 0.25);
    stars.add(m);
  }
  stars.position.y = 1.55;
  stars.visible = false;
  root.add(torso, head, cap, brim, arm, lantern, stars);
  return {
    root,
    set(stunned: boolean, walking: boolean, t: number) {
      stars.visible = stunned;
      stars.rotation.y = t * 4;
      lamp.color.set(stunned ? "#4b4f5e" : "#ffe27a");
      body.color.set(stunned ? "#6d7385" : color);
      const swing = walking && !stunned ? Math.sin(t * 10) * 0.6 : 0;
      legs[0].rotation.z = swing;
      legs[1].rotation.z = -swing;
      root.position.y = walking && !stunned ? Math.abs(Math.sin(t * 10)) * 0.04 : 0;
      root.rotation.z = stunned ? 0.12 : 0;
    },
    setColor(c: string) {
      color = c;
    },
  };
}

// Rotierende Warnleuchte für die Rückwand: rote Lampe plus drehender additiver Lichtkegel.
export function sirenRig() {
  const root = new T.Group();
  const lampMat = new T.MeshBasicMaterial({ color: "#ff2a40" });
  const baseMesh = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 0.12, 12), new T.MeshLambertMaterial({ color: "#2a2f40" }));
  const lamp = new T.Mesh(new T.SphereGeometry(0.15, 12, 8), lampMat);
  lamp.position.y = 0.17;
  const geo = new T.ConeGeometry(0.9, 3.6, 14, 1, true);
  geo.translate(0, -1.8, 0);
  geo.rotateZ(Math.PI / 2);
  const ray = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: "#ff2a40",
      transparent: true,
      opacity: 0.22,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const spin = new T.Group();
  spin.position.y = 0.17;
  spin.add(ray);
  root.add(baseMesh, lamp, spin);
  root.visible = false;
  return {
    root,
    update(on: boolean, t: number) {
      root.visible = on;
      spin.rotation.y = t * 6;
    },
  };
}
