// Eisschollen-Arena: Scholle aus Ringen gleicher Segmente (Spec 3.2). Jeder Ring ist ein InstancedMesh. Beim Bruch treiben
// genau diese Instanzen als Bruchstücke davon; es entsteht also nichts Neues, und die nächste Runde setzt sie nur zurück.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { core, radii, type IceFloe } from "../../../shared/ice.ts";
import { texture } from "../../hunt/models.ts";

const thick = 0.7,
  across = 6, // Unterteilungen quer zum Radius
  along = 4, // und entlang des Radius
  sinkS = 0.45, // Restscholle
  driftS = 6, // so lange treiben Bruchstücke
  drownS = 1.4; // davon gehen sie am Ende so lange unter
const snow = new T.Color("#ffffff"),
  ice = new T.Color("#d9f1fb"),
  deep = new T.Color("#4fb3d6"),
  whole = new T.Color("#ffffff"),
  adrift = new T.Color("#5f9fc4"); // dunkler als die Scholle, damit niemand Bruchstücke für sicheres Eis hält

// Seitenversatz der Fugen je Radiusschritt. Beide Seiten eines Segments nutzen ihn gleich, so passen sie ineinander.
const jag = [0, 0.16, -0.1, 0.13, 0];
const jagged = jag.reduce((sum, j) => sum + j, 0) / jag.length;
// Der Rand weicht höchstens 5 cm nach innen ab, damit das Bild nie über die Kante lügt.
const chip = [0, 0.04, 0.015, 0.05, 0.02, 0.045, 0];

function segment(inner: number, outer: number, width: number) {
  const verts: number[] = [],
    colors: number[] = [],
    uvs: number[] = [];
  const gap = 0.012 / outer;
  const at = (u: number, v: number, y: number, squeeze = 1): [number, number, number] => {
    const angle = gap + (width - 2 * gap) * (u / across) + jag[v] * width;
    const r = (inner + (outer - inner) * (v / along) - (v === along ? chip[u] : 0)) * squeeze;
    return [Math.cos(angle) * r, y, Math.sin(angle) * r];
  };
  type P = [number, number, number];
  const quad = (a: P, b: P, c: P, d: P, top: T.Color, bottom: T.Color) => {
    // a, b oben, c, d unten (bzw. innen/außen); Umlauf a-b-c, a-c-d
    for (const [p, tint] of [
      [a, top],
      [b, top],
      [c, bottom],
      [a, top],
      [c, bottom],
      [d, bottom],
    ] as const) {
      verts.push(...p);
      colors.push(tint.r, tint.g, tint.b);
      uvs.push(p[0] / 6 + 0.5, p[2] / 6 + 0.5);
    }
  };
  for (let u = 0; u < across; u++) {
    for (let v = 0; v < along; v++) {
      const rim = v === along - 1 ? snow : ice;
      quad(at(u, v, 0), at(u + 1, v, 0), at(u + 1, v + 1, 0), at(u, v + 1, 0), ice, rim);
    }
    // Außen- und Innenwand, nach unten leicht eingezogen
    quad(at(u, along, 0), at(u + 1, along, 0), at(u + 1, along, -thick, 0.97), at(u, along, -thick, 0.97), snow, deep);
    if (inner > 0) quad(at(u + 1, 0, 0), at(u, 0, 0), at(u, 0, -thick), at(u + 1, 0, -thick), ice, deep);
  }
  for (let v = 0; v < along; v++) {
    quad(at(0, v, 0), at(0, v + 1, 0), at(0, v + 1, -thick), at(0, v, -thick), ice, deep);
    quad(at(across, v + 1, 0), at(across, v, 0), at(across, v, -thick), at(across, v + 1, -thick), ice, deep);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// Helles Eis mit feinen Kratzern und Lufteinschlüssen.
function iceTexture() {
  const map = texture(512, (c) => {
    c.fillStyle = "#f4fbff";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * 512,
        y = Math.random() * 512,
        r = 24 + Math.random() * 70;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 3 ? "#ffffff99" : "#a9dcf066");
      g.addColorStop(1, "#ffffff00");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * 512,
        y = Math.random() * 512,
        a = Math.random() * Math.PI;
      const length = 10 + Math.random() * 60;
      c.strokeStyle = i % 2 ? "#ffffffcc" : "#8fc9e255";
      c.lineWidth = 0.6 + Math.random() * 1.4;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * length * 0.5 + 6, y + Math.sin(a) * length * 0.5, x + Math.cos(a) * length, y + Math.sin(a) * length);
      c.stroke();
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// Gezackte Risse auf durchsichtigem Grund.
function crackTexture() {
  const map = texture(512, (c) => {
    c.lineCap = "round";
    const run = (x: number, y: number, a: number, length: number, w: number) => {
      const points = [[x, y]];
      for (let n = 0; n < length; n++) {
        a += (Math.random() - 0.5) * 1.1;
        x += Math.cos(a) * 16;
        y += Math.sin(a) * 16;
        points.push([x, y]);
        if (w > 2.5 && Math.random() < 0.24) run(x, y, a + (Math.random() < 0.5 ? 0.9 : -0.9), length * 0.5, w * 0.55);
      }
      for (const [style, extra] of [
        ["#ff7a45aa", 5],
        ["#17324d", 0],
      ] as const) {
        c.strokeStyle = style;
        c.lineWidth = w + extra;
        c.beginPath();
        points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
        c.stroke();
      }
    };
    for (let i = 0; i < 15; i++) run(Math.random() * 512, Math.random() * 512, Math.random() * 6.3, 12, 4);
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// Schräge Lichtbahnen für spiegelglattes Eis. Mit Steigung 1 und Wiederholung um die Kachelbreite ohne Naht.
function glossTexture() {
  const map = texture(256, (c) => {
    for (const [start, width, tone] of [
      [20, 34, "#ffffffd0"],
      [78, 9, "#ffffffa0"],
      [150, 20, "#ffffffb8"],
      [205, 5, "#ffffff90"],
    ] as const) {
      c.strokeStyle = tone;
      c.lineWidth = width;
      for (const x of [start - 256, start, start + 256]) {
        c.beginPath();
        c.moveTo(x - 64, -64);
        c.lineTo(x + 320, 320);
        c.stroke();
      }
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// Schneeflocke in der Mitte des Feldes
function emblemTexture() {
  return texture(512, (c) => {
    c.translate(256, 256);
    c.lineCap = "round";
    c.strokeStyle = "#4fb4e0";
    c.lineWidth = 16;
    c.beginPath();
    c.arc(0, 0, 236, 0, 2 * Math.PI);
    c.stroke();
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 0, 210, 0, 2 * Math.PI);
    c.stroke();
    c.lineWidth = 20;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -172);
      for (const [y, l] of [[-78, 44], [-126, 34]]) {
        c.moveTo(-l, y - l * 0.75);
        c.lineTo(0, y);
        c.lineTo(l, y - l * 0.75);
      }
      c.stroke();
      c.rotate(Math.PI / 3);
    }
  });
}

// Ring in der Ebene mit weltweiten Texturkoordinaten.
function flat(inner: number, outer: number) {
  const geo = inner > 0 ? new T.RingGeometry(inner, outer, 72) : new T.CircleGeometry(outer, 48);
  geo.rotateX(-Math.PI / 2);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 4, position.getZ(i) / 4);
  return geo;
}

function dashes(radius: number) {
  const count = Math.round(radius * 9);
  const arc = (2 * Math.PI) / count;
  const parts = Array.from({ length: count }, (_, i) =>
    new T.RingGeometry(radius - 0.05, radius + 0.05, 3, 1, i * arc, arc * 0.55),
  );
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createFloe() {
  const root = new T.Group();
  const material = new T.MeshLambertMaterial({
    map: iceTexture(),
    vertexColors: true,
    flatShading: true,
    emissive: "#1c2a33",
    side: T.DoubleSide,
    toneMapped: false,
  });
  const cracks = new T.MeshBasicMaterial({
    map: crackTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const glow = new T.MeshBasicMaterial({ color: "#ff5a3c", transparent: true, depthWrite: false, toneMapped: false });
  const shine = glossTexture();
  const gloss = new T.MeshBasicMaterial({ map: shine, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
  // Aufgemaltes Spielfeld, bewusst nur zart blau: Rot ist den Rissen vorbehalten.
  const paint = (options: T.MeshBasicMaterialParameters) => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...options });
  const emblem = paint({ map: emblemTexture(), opacity: 0.6 }),
    lane = paint({ color: "#7fcdf0", opacity: 0.34 });
  const line = new T.MeshBasicMaterial({ color: "#e8391d", transparent: true, depthWrite: false, toneMapped: false });
  const matrix = new T.Matrix4(),
    turn = new T.Quaternion(),
    at = new T.Vector3(),
    one = new T.Vector3(1, 1, 1),
    up = new T.Vector3(0, 1, 0),
    lean = new T.Quaternion(),
    axis = new T.Vector3(),
    shift = new T.Matrix4(),
    tint = new T.Color();

  const rings = radii.map((outer, i) => {
    const inner: number = radii[i + 1] ?? 0;
    const count = inner ? Math.round(outer * 2.1) : 5;
    const width = (2 * Math.PI) / count;
    const mesh = new T.InstancedMesh(segment(inner, outer, width), material, count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    const patch = flat(inner, outer - 0.06);
    const crack = new T.Mesh(patch, cracks),
      heat = new T.Mesh(patch, glow),
      sheen = new T.Mesh(patch, gloss);
    sheen.position.y = 0.005;
    sheen.renderOrder = 1;
    heat.position.y = 0.008;
    crack.position.y = 0.014;
    heat.renderOrder = 1;
    crack.renderOrder = 2;
    const mark = inner ? new T.Mesh(dashes(inner), line) : undefined;
    if (mark) {
      mark.position.y = 0.018;
      mark.renderOrder = 2;
      root.add(mark);
    }
    // Der Ring trägt seine Risse; so gehen sie beim Bruch mit unter.
    const group = new T.Group();
    group.add(mesh, sheen, heat, crack);
    const art = !inner
      ? new T.Mesh(new T.CircleGeometry(1.24, 48).rotateX(-Math.PI / 2), emblem)
      : i % 2
        ? new T.Mesh(new T.RingGeometry(inner + 0.12, inner + (i === 3 ? 1.02 : 0.24), 72).rotateX(-Math.PI / 2), lane)
        : undefined;
    if (art) {
      art.position.y = 0.004;
      group.add(art);
    }
    root.add(group);
    const place = (shake: number, t: number) => {
      for (let n = 0; n < count; n++) {
        turn.setFromAxisAngle(up, -n * width);
        at.set(0, shake * Math.sin(t * 47 + n * 2.4) * 0.5 - shake * 0.5, 0);
        mesh.setMatrixAt(n, matrix.compose(at, turn, one));
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    const dye = (color: T.Color) => {
      for (let n = 0; n < count; n++) mesh.setColorAt(n, color);
      mesh.instanceColor!.needsUpdate = true;
    };
    place(0, 0);
    dye(whole);

    // Schwerpunkt eines Segments in seiner eigenen Lage; um ihn kippt das Bruchstück.
    const middle = (0.5 + jagged) * width,
      reach = (inner + outer) / 2;
    const heart = new T.Vector3(Math.cos(middle) * reach, -thick / 2, Math.sin(middle) * reach);
    const pieces = Array.from({ length: count }, () => ({
      tilt: 0.28 + Math.random() * 0.3,
      push: 0.22 + Math.random() * 0.22, // Abdrift in m/s
      side: (Math.random() - 0.5) * 0.16,
      spin: (Math.random() - 0.5) * 0.24,
    }));
    // `s` Sekunden nach dem Bruch: Außenkante kippt weg, das Stück taucht ein, schwimmt auf, treibt ab und geht unter.
    const drift = (s: number) => {
      const drown = Math.max(0, (s - driftS + drownS) / drownS);
      const y = -thick / 2 - 0.24 * (1 - Math.exp(-4 * s)) - 0.16 * Math.sin(Math.min(Math.PI, s * 3)) - 1.5 * drown * drown;
      pieces.forEach((p, n) => {
        const angle = n * width + middle;
        const cos = Math.cos(angle),
          sin = Math.sin(angle);
        const r = reach + 0.8 * (1 - Math.exp(-1.6 * s)) + p.push * s,
          aside = p.side * s;
        at.set(cos * r - sin * aside, y + 0.05 * Math.sin(s * 2.3 + n * 1.9) * Math.min(1, s), sin * r + cos * aside);
        const slope = p.tilt * (0.3 + 1.1 * Math.exp(-1.6 * s)) + 0.05 * Math.sin(s * 1.9 + n);
        lean.setFromAxisAngle(axis.set(sin, 0, -cos), slope * (1 - Math.exp(-7 * s)));
        lean.multiply(turn.setFromAxisAngle(up, -n * width + p.spin * s));
        shift.makeTranslation(-heart.x, -heart.y, -heart.z);
        mesh.setMatrixAt(n, matrix.compose(at, lean, one).multiply(shift));
      });
      mesh.instanceMatrix.needsUpdate = true;
      dye(tint.copy(whole).lerp(adrift, Math.min(1, s / 0.8)));
    };
    return { outer, inner, mesh, group, crack, heat, sheen, art, mark, place, drift, dye, sunk: Infinity, shaking: false, loose: false };
  });
  let round = -1;

  return {
    root,
    update(floe: IceFloe, current: number, t: number, moving: boolean, slick: boolean) {
      const fresh = current !== round;
      round = current;
      // Spiegelglatt: tieferes Blau mit wandernden Lichtbahnen
      material.color.set(slick ? "#a6dcf8" : "#ffffff");
      if (slick && moving) shine.offset.x = (t * 0.06) % 1;
      const crack = floe.crack ?? 0;
      const pulse = moving ? 0.75 + 0.25 * Math.sin(t * 9) : 1;
      cracks.opacity = Math.min(1, 0.25 + crack * 1.1);
      glow.opacity = (0.1 + 0.3 * crack) * pulse;
      line.opacity = 0.55 + 0.45 * pulse;
      for (const r of rings) {
        const last = r.inner === 0;
        const there = last ? floe.safe > 0 : floe.safe >= r.outer - 0.001;
        if (there) r.sunk = Infinity;
        else if (fresh) r.sunk = -Infinity; // war in dieser Runde nie da
        else if (r.sunk === Infinity) r.sunk = t;
        // Ohne Bewegung (reduced motion) verschwindet ein gebrochener Ring sofort.
        const gone = there ? 0 : moving ? Math.min(1, (t - r.sunk) / (last ? sinkS : driftS)) : 1;
        r.group.visible = gone < 1;
        r.sheen.visible = slick && there;
        if (r.art) r.art.visible = there || last;
        r.group.position.y = last ? -1.3 * gone * gone : 0;
        if (!last && !there && gone < 1) {
          r.drift(t - r.sunk);
          r.loose = true;
        } else if (there && r.loose) {
          r.place(0, t);
          r.dye(whole);
          r.loose = false;
        }
        const size = last && floe.safe < core ? Math.max(0.001, floe.safe / core) : 1;
        r.group.scale.set(size, 1, size);
        // Gewarnt ist immer der äußerste noch stehende Ring.
        const warned = there && floe.next !== undefined && floe.next === r.inner;
        r.crack.visible = r.heat.visible = warned || (last && !there && r.group.visible);
        if (r.mark) r.mark.visible = warned;
        const shaking = warned && moving && size === 1;
        if (there && (shaking || r.shaking)) r.place(shaking ? 0.04 * crack : 0, t);
        r.shaking = shaking;
      }
    },
    dispose() {
      for (const r of rings) r.mesh.dispose(); // Instanzpuffer kennt disposeTree nicht
    },
  };
}
