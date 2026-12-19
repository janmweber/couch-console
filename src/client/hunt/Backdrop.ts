// Lampionjagd: alles jenseits der Mauern (Spec 3.3) – Himmelskuppel, Wolken, Hügel, Wiese und Bäume.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { depth, width } from "../../shared/hunt.ts";
import { smooth } from "./geometry.ts";
import type { Look } from "./looks.ts";
import { meadowTexture, noise } from "./textures.ts";

const center = [width / 2, 0, depth / 2] as const;

// Verlaufskuppel mit Sonnenschein. Der Horizont hat genau die Nebelfarbe: Beide umgehen das Tone Mapping.
function dome(look: Look) {
  const color = (v: string) => ({ value: new T.Color(v) });
  const mesh = new T.Mesh(
    new T.SphereGeometry(110, 32, 16),
    new T.ShaderMaterial({
      uniforms: {
        top: color(look.sky.top),
        mid: color(look.sky.mid),
        low: color(look.sky.low),
        glow: color(look.sky.glow),
        sun: { value: new T.Vector3(...look.sun.from).normalize() },
        auroraA: color(look.aurora?.[0] ?? "#000000"),
        auroraB: color(look.aurora?.[1] ?? "#000000"),
        aurora: { value: look.aurora ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        void main() {
          vRay = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top, mid, low, glow, sun, auroraA, auroraB;
        uniform float aurora;
        varying vec3 vRay;
        void main() {
          vec3 ray = normalize(vRay);
          vec3 c = mix(low, mid, smoothstep(0.0, 0.2, ray.y));
          c = mix(c, top, smoothstep(0.16, 0.72, ray.y));
          float s = max(0.0, dot(ray, sun));
          c = mix(c, glow, 0.55 * pow(s, 10.0) + 0.45 * pow(s, 160.0));
          if (aurora > 0.5) {
            // Polarlicht: wallende Vorhänge zwischen 12° und 45° Höhe, dazu Sterne im oberen Himmel.
            float az = atan(ray.z, ray.x);
            float band = smoothstep(0.2, 0.34, ray.y) * (1.0 - smoothstep(0.46, 0.8, ray.y));
            float wave = 0.5 + 0.5 * sin(az * 5.0 + ray.y * 9.0) * sin(az * 2.0 - 1.3);
            c = mix(c, mix(auroraA, auroraB, smoothstep(0.25, 0.85, ray.y + 0.2 * wave)), aurora * band * (0.3 + 0.5 * wave));
            vec3 q = floor(ray * 170.0);
            float h = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            c += step(0.9972, h) * smoothstep(0.3, 0.6, ray.y) * 0.85;
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  mesh.position.set(...center);
  mesh.renderOrder = 4; // zuletzt, dann rechnet der Verlauf nur dort, wo Himmel zu sehen ist
  return mesh;
}

// Sammelt Kugeln mit Farbverlauf zu einer Geometrie. `shade` färbt je Punkt nach Lage und Normale.
function blobs() {
  const parts: T.BufferGeometry[] = [];
  const ball = new T.SphereGeometry(1, 13, 9);
  const p = new T.Vector3(),
    n = new T.Vector3(),
    c = new T.Color();
  return {
    add(x: number, y: number, z: number, w: number, h: number, d: number, shade: (c: T.Color, p: T.Vector3, n: T.Vector3) => void) {
      const g = ball.clone();
      g.deleteAttribute("uv");
      const { position, normal } = g.attributes;
      const colors = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        // Auf der Einheitskugel ist der Punkt selbst die Normale: rundum weiche Schattierung.
        p.fromBufferAttribute(position, i).normalize();
        n.set(p.x / w, p.y / h, p.z / d).normalize();
        p.set(x + p.x * w, y + p.y * h, z + p.z * d);
        shade(c, p, n);
        position.setXYZ(i, p.x, p.y, p.z);
        normal.setXYZ(i, n.x, n.y, n.z);
        c.toArray(colors, i * 3);
      }
      g.setAttribute("color", new T.BufferAttribute(colors, 3));
      parts.push(g);
    },
    tube(x: number, y: number, z: number, r: number, top: number, h: number, color: T.Color) {
      const g = new T.CylinderGeometry(top, r, h, 7, 1, true);
      g.deleteAttribute("uv");
      g.translate(x, y, z);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
      g.setAttribute("color", new T.BufferAttribute(colors, 3));
      parts.push(g);
    },
    build(material: T.Material) {
      const mesh = new T.Mesh(mergeGeometries(parts), material);
      for (const g of [...parts, ball]) g.dispose();
      return mesh;
    },
  };
}

export function buildBackdrop(look: Look) {
  const root = new T.Group();
  const random = noise(77);
  root.add(dome(look));

  // --- Wolkenpolster hoch am Horizont: je Wolke eine flache Reihe Kugeln, unten kühl, oben weiß ---
  const clouds = blobs();
  const white = new T.Color(look.sky.cloud),
    shade = new T.Color(look.sky.shade);
  const sun = new T.Vector3(...look.sun.from).normalize();
  for (let i = 0; i < 11; i++) {
    const a = ((i + random() * 0.5) / 11) * Math.PI * 2,
      far = 78 + random() * 14,
      y = 21 + random() * 17,
      size = 5 + random() * 3.5;
    const cx = center[0] + Math.cos(a) * far,
      cz = center[2] + Math.sin(a) * far;
    const n = 5 + Math.floor(random() * 2);
    for (let j = 0; j < n; j++) {
      const s = (j / (n - 1)) * 2 - 1,
        r = size * (0.52 + 0.48 * (1 - s * s)) * (0.85 + random() * 0.3);
      const along = s * size * 1.9;
      clouds.add(
        cx - Math.sin(a) * along, y + r * 0.35, cz + Math.cos(a) * along, r, r * 0.72, r * 0.8,
        (c, _p, normal) => c.copy(shade).lerp(white, smooth(-0.55, 0.45, normal.y + 0.35 * normal.dot(sun))),
      );
    }
  }
  root.add(clouds.build(new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));

  // --- Hügelkette und Wiese ---
  const land = blobs();
  const meadow = new T.Color(look.meadow);
  for (let i = 0; i < 15; i++) {
    const a = ((i + random() * 0.4) / 15) * Math.PI * 2,
      far = 56 + (i % 3) * 9;
    const tone = new T.Color(look.hills[i % look.hills.length]);
    land.add(center[0] + Math.cos(a) * far, -2, center[2] + Math.sin(a) * far, 15 + random() * 7, 5 + (i % 3) * 2.2 + random() * 2, 12, (c, p) =>
      c.copy(meadow).lerp(tone, smooth(0, 4, p.y)));
  }

  // --- Bäume: Wolkenkronen aus mehreren Polstern auf warmen Stämmen, vier Wuchsformen ---
  const bark = new T.Color(look.wood.mid);
  const darkGrass = meadow.clone().lerp(new T.Color(look.shadow), 0.35);
  const disc = new T.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
  const spots: T.Matrix4[] = [];
  const count = 40;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (random() - 0.5) * 0.09;
    const x = center[0] + Math.cos(a) * (21.5 + random() * 4.5),
      z = center[2] + Math.sin(a) * (16.5 + random() * 4.5),
      size = 1.45 + random() * 0.55,
      trunk = 1.7 + random() * 1.1;
    const [dark, light] = look.crowns[i % look.crowns.length].map((v) => new T.Color(v));
    const base = trunk + size * 0.1,
      high = size * 2.5;
    const paint = (c: T.Color, p: T.Vector3, n: T.Vector3) =>
      c.copy(dark).lerp(light, 0.65 * smooth(base - size * 0.4, base + high, p.y) + 0.35 * smooth(-0.6, 0.9, n.y));
    land.tube(x, trunk / 2, z, 0.3, 0.2, trunk + 0.4, bark);
    const turn = random() * 7,
      lobes = 5;
    if (i % 4 === 3 || look.scenery === "harbor") {
      // Schlanke Form: drei Polster übereinander.
      for (const [y, r] of [[0.75, 0.95], [1.75, 0.8], [2.6, 0.52]] as const) land.add(x, base + y * size, z, r * size, r * size * 0.82, r * size, paint);
    } else {
      for (let j = 0; j < lobes; j++) {
        const b = turn + (j * Math.PI * 2) / lobes,
          r = size * (0.68 + random() * 0.18);
        land.add(x + Math.cos(b) * size * 0.72, base + size * (0.62 + (j % 2) * 0.28), z + Math.sin(b) * size * 0.72, r, r * 0.86, r, paint);
      }
      land.add(x, base + size * 1.55, z, size * 0.95, size * 0.8, size * 0.95, paint);
    }
    spots.push(new T.Matrix4().makeScale(size * 1.75, 1, size * 1.75).setPosition(x + 0.5, -0.03, z - 0.3));
  }
  root.add(land.build(new T.MeshLambertMaterial({ vertexColors: true })));
  // Schattenflecken unter den Bäumen.
  root.add(
    new T.Mesh(
      mergeGeometries(spots.map((m) => disc.clone().applyMatrix4(m))),
      new T.MeshLambertMaterial({ color: darkGrass }),
    ),
  );
  disc.dispose();

  const map = meadowTexture(look.meadow);
  map.repeat.set(22, 22);
  const ground = new T.Mesh(new T.CircleGeometry(110, 40), new T.MeshLambertMaterial({ map }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(center[0], -0.05, center[2]);
  ground.renderOrder = 3;
  root.add(ground);
  return root;
}
