// Ebbe & Flut: Zahlenfass und Podest des Schatzes (Leuchtperle am Strand, Feuerkristall am Vulkan).
import * as T from "three";
import { barrelMax } from "../../../shared/party.ts";
import { texture } from "../../hunt/models.ts";

const radius = 0.5;
const face = (2 * Math.PI) / barrelMax;

// Zehnseitiges Fass, auf jeder Daube eine Zahl. Es liegt quer und dreht um die x-Achse.
export function createBarrel() {
  const staves = texture(1024, (c) => {
    const w = 1024 / barrelMax;
    for (let i = 0; i < barrelMax; i++) {
      c.fillStyle = i % 2 ? "#e2ae6b" : "#efc283";
      c.fillRect(i * w, 0, w + 1, 1024);
      c.save();
      c.translate((i + 0.5) * w, 512);
      // Auf dem liegenden Fass zeigt die Texturbreite nach oben, die Zahl steht deshalb quer in der Textur.
      c.rotate(Math.PI / 2);
      c.scale(3.6, 1); // Die Daube ist schmal und lang, die Zahl soll es nicht sein.
      c.fillStyle = "#4a2410";
      c.font = "900 92px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(i + 1), 0, 6);
      c.restore();
    }
    c.fillStyle = "#d8a02c";
    for (const y of [40, 924]) c.fillRect(0, y, 1024, 60);
  });
  const lid = new T.MeshLambertMaterial({ color: "#b9783c" });
  const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, 0.95, barrelMax).rotateZ(Math.PI / 2), [
    new T.MeshLambertMaterial({ map: staves, flatShading: true }),
    lid,
    lid,
  ]);
  mesh.castShadow = mesh.receiveShadow = true;
  const root = new T.Group();
  root.add(mesh);
  root.visible = false;
  return {
    root,
    // `value` liegt am Ende der Kamera zugewandt (45° von oben). spin: 0 beim Anstoß bis 1 im Stillstand. Beim Anstoß
    // liegt immer die 1 vorn, so wie das Fass vorher bereitstand.
    update(at: T.Vector3, value: number, spin: number, bounce: number) {
      root.position.set(at.x, at.y + radius + bounce, at.z);
      mesh.rotation.x = (value - 0.5) * face - Math.PI / 4 - (1 - spin) * (6 * Math.PI + (value - 1) * face);
    },
  };
}

// Offene Jakobsmuschel: ein gewölbter, gerippter Fächer mit welliger Kante
function scallop() {
  const across = 48,
    along = 10;
  const at: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const a = (i / across - 0.5) * 2.5,
        s = j / along;
      const rib = Math.cos((i / across) * 2 * Math.PI * 9);
      const r = 0.74 * s * (1 + 0.035 * rib * s) * (1 - 0.1 * a * a);
      at.push(Math.sin(a) * r, Math.cos(a) * r, -0.26 * Math.sin(Math.PI * 0.62 * s) + 0.2 * s * s + 0.022 * rib * s);
    }
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i,
        b = a + across + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const sparkles = 12;

// Sechsseitiger Kristall mit Spitzen oben und unten
const crystal = () => new T.LatheGeometry([[0.001, -0.36], [0.19, -0.17], [0.21, 0.13], [0.001, 0.43]].map(([x, y]) => new T.Vector2(x, y)), 6);

// Feuerkristall mit drei Splittern, die sich mit ihm drehen
function fireCrystal() {
  const look = new T.MeshStandardMaterial({ color: "#ff3b2f", roughness: 0.12, metalness: 0.3, emissive: "#c01400", emissiveIntensity: 0.35, flatShading: true });
  const gem = new T.Mesh(crystal(), look);
  const shard = crystal().scale(0.4, 0.4, 0.4);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * Math.PI;
    const bit = new T.Mesh(shard, look);
    bit.position.set(0.28 * Math.sin(a), -0.17, 0.28 * Math.cos(a));
    bit.rotation.set(0.5 * Math.cos(a), 0, -0.5 * Math.sin(a));
    gem.add(bit);
  }
  return gem;
}

// Perlmutt: warm, mit leichtem Farbspiel. Ein Band aus Glanzflecken macht die Drehung sichtbar.
function seaPearl() {
  const sheen = texture(256, (c) => {
    c.fillStyle = "#fff4dc";
    c.fillRect(0, 0, 256, 256);
    c.filter = "blur(14px)";
    ["#ffb9d2", "#fff6e2", "#b9e6ff", "#ffcf74", "#fff6e2", "#ffb39c", "#cdf0cf", "#ffd98c"].forEach((tone, i) => {
      c.fillStyle = tone;
      c.beginPath();
      c.ellipse(16 + i * 32, 128 + 50 * Math.sin(i * 2.1), 22, 74, 0.5, 0, 2 * Math.PI);
      c.fill();
    });
  });
  return new T.Mesh(new T.SphereGeometry(0.3, 36, 24), new T.MeshStandardMaterial({ map: sheen, roughness: 0.16, emissive: "#ff9f3a", emissiveIntensity: 0.16 }));
}

// Podest des Schatzes: Steinstufen mit Goldrand. Am Strand dahinter eine goldene Muschel und davor die Perle, am Vulkan
// Obsidianzacken und der Feuerkristall.
export function createShrine(tone = "#ffe9bf", sea = true) {
  const root = new T.Group();
  const stone = new T.MeshStandardMaterial({ color: tone, roughness: 0.6 });
  const gold = new T.MeshStandardMaterial({ color: "#ffbf3a", roughness: 0.28, metalness: 0.55, emissive: "#c46a00", emissiveIntensity: 0.12, side: T.DoubleSide });
  const solid = (geometry: T.BufferGeometry, material: T.Material, y: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const step = (r: number, h: number) =>
    new T.LatheGeometry([[r + 0.03, -0.3], [r, h - 0.05], [r - 0.02, h - 0.015], [r - 0.06, h], [0, h]].map(([x, y]) => new T.Vector2(x, y)), 40);
  solid(step(0.64, 0.14), stone, 0);
  solid(new T.TorusGeometry(0.585, 0.032, 10, 48).rotateX(Math.PI / 2), gold, 0.145);
  solid(step(0.45, 0.17), stone, 0.12);
  solid(new T.TorusGeometry(0.4, 0.03, 10, 44).rotateX(Math.PI / 2), gold, 0.295);
  solid(new T.CylinderGeometry(0.15, 0.24, 0.16, 24), gold, 0.36);
  if (sea) {
    const shell = solid(scallop(), gold, 0.36);
    shell.position.z = -0.12;
    shell.rotation.x = -0.38;
  } else {
    const obsidian = new T.MeshStandardMaterial({ color: "#2b1f2c", roughness: 0.22, metalness: 0.35, flatShading: true });
    for (const [x, z, high, lean] of [[-0.42, -0.14, 0.78, 0.22], [0, -0.34, 1.2, 0], [0.42, -0.14, 0.78, -0.22], [-0.27, -0.29, 0.5, 0.1], [0.27, -0.29, 0.5, -0.1]]) {
      const spike = solid(new T.ConeGeometry(0.13, high, 5), obsidian, 0.12 + high / 2);
      spike.position.x = x;
      spike.position.z = z;
      spike.rotation.z = lean;
    }
  }

  const pearl = sea ? seaPearl() : fireCrystal();
  pearl.castShadow = true;

  const soft = (stops: [number, string][]) =>
    texture(128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [at, tone] of stops) g.addColorStop(at, tone);
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
  const add = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false } as const;
  const halo = new T.Sprite(new T.SpriteMaterial({ map: soft(sea ? [[0, "#ffdc82"], [0.4, "#ffb63c88"], [0.7, "#ff9d1e22"], [1, "#ff9d1e00"]] : [[0, "#ffb070"], [0.4, "#ff5a1e88"], [0.7, "#ff2a0022"], [1, "#ff2a0000"]]), opacity: sea ? 0.4 : 0.22, ...add }));
  const pool = new T.Mesh(
    new T.PlaneGeometry(2.7, 2.7).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: soft(sea ? [[0, "#ffc24a"], [0.45, "#ffae3266"], [1, "#ff9d1e00"]] : [[0, "#ff6a24"], [0.45, "#ff451466"], [1, "#ff2a0000"]]), opacity: 0.26, ...add }),
  );
  pool.position.y = 0.05;
  const orbit = new T.Mesh(new T.TorusGeometry(0.4, 0.014, 8, 56), new T.MeshBasicMaterial({ color: sea ? "#ffd766" : "#ff8a3a", toneMapped: false }));

  const star = texture(64, (c) => {
    c.fillStyle = "#fff3c4";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI,
        r = i % 2 ? 7 : 30;
      c.lineTo(32 + Math.sin(a) * r, 32 + Math.cos(a) * r);
    }
    c.fill();
  });
  const dust = new T.Group();
  const flakes = Array.from({ length: sparkles }, () => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: star, color: sea ? "#ffffff" : "#ff8c42", ...add }));
    dust.add(s);
    return s;
  });
  root.add(pearl, halo, pool, orbit, dust);
  return {
    root,
    // open: Perle 0 verborgen bis 1 schwebend, up: 0 im Boden versunken bis 1 am Platz
    update(x: number, y: number, z: number, open: number, up: number, t: number, moving: boolean) {
      root.visible = up > 0.01;
      root.position.set(x, y - (1 - up) * 1.3, z);
      root.scale.setScalar(0.5 + 0.5 * up);
      const lit = open > 0.02;
      pearl.visible = halo.visible = pool.visible = orbit.visible = dust.visible = lit;
      if (!lit) return;
      const time = moving ? t : 0;
      pearl.position.set(0, 0.5 + 0.3 * open + 0.035 * Math.sin(time * 1.7), 0.08);
      pearl.scale.setScalar(open);
      pearl.rotation.set(0.35, time * 0.9, 0);
      halo.position.copy(pearl.position);
      halo.scale.setScalar(open * (1.45 + 0.1 * Math.sin(time * 2.1)));
      pool.scale.setScalar(open);
      orbit.position.copy(pearl.position);
      orbit.scale.setScalar(open);
      orbit.rotation.set(Math.PI / 2 - 0.35 + 0.12 * Math.sin(time * 0.9), 0.16 * Math.cos(time * 0.9), 0);
      flakes.forEach((s, i) => {
        const age = (time * 0.24 + i * 0.618) % 1,
          a = i * 2.4 + time * 0.35;
        const r = 0.3 + 0.3 * ((i * 0.37) % 1);
        s.position.set(Math.sin(a) * r, 0.25 + age * 1.25, Math.cos(a) * r);
        s.scale.setScalar(open * 0.15 * Math.sin(Math.PI * age) * (0.7 + 0.3 * Math.sin(time * 5 + i * 2)));
      });
    },
  };
}
