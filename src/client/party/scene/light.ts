// Ebbe & Flut: Licht der Bretter – Sonne mit weichen Schatten, kühles Füllicht, Gegenlicht und Himmelsschein. Maßstab ist
// der Look aus hunt/looks.ts.
import * as T from "three";
import type { P3 } from "./craft.ts";

type Beam = { color: string; power: number; at: P3 };
export type LightLook = {
  background: string;
  sky: { top: string; low: string; ground: string; sun: string }; // nur für Spiegelungen
  sun: Beam & { target: P3; box: { x: number; y: number; far: number } }; // box: halbe Breite und Höhe der Schattenkarte
  fill: Beam;
  rim: Beam;
  dome: { sky: string; ground: string; power: number };
  mirror: number; // Stärke der Spiegelungen
};

// Warmer Nachmittag über der Sonnen-Insel
export const afternoon: LightLook = {
  background: "#4fb4dc",
  sky: { top: "#5db4f5", low: "#fff0d2", ground: "#f2cf94", sun: "#fff0c8" },
  sun: { color: "#ffe0a8", power: 3.75, at: [-15, 20, 9.5], target: [0, 0, -1], box: { x: 17.5, y: 12.5, far: 48 } },
  fill: { color: "#b4d6ff", power: 0.6, at: [12, 8, 8] },
  rim: { color: "#ffd0a0", power: 0.9, at: [7, 7, -14] },
  dome: { sky: "#cfe8ff", ground: "#ffd7a0", power: 1.0 },
  mirror: 0.32,
};
// Früher Abend am Vulkan: tiefe, goldene Sonne, violetter Himmel und Lavaschein von hinten. Bewusst hell genug für 3 m Abstand.
export const dusk: LightLook = {
  background: "#4a76ae",
  sky: { top: "#7f8fdc", low: "#ffd0a0", ground: "#d8895c", sun: "#ffcf8c" },
  sun: { color: "#ffd09a", power: 3.7, at: [-15, 19, 13], target: [0, 1, -0.5], box: { x: 18, y: 13.5, far: 52 } },
  fill: { color: "#a9bcff", power: 0.85, at: [12, 9, 9] },
  rim: { color: "#ff9a5c", power: 1.1, at: [6, 7, -14] },
  dome: { sky: "#cdd0ff", ground: "#ffb98a", power: 1.15 },
  mirror: 0.32,
};

// Kleiner Himmel nur für Spiegelungen auf Feldern, Gold und Perle
function reflections(renderer: T.WebGLRenderer, sky: LightLook["sky"]) {
  const room = new T.Scene();
  const dome = new T.SphereGeometry(10, 32, 24);
  const at = dome.attributes.position;
  const color = new Float32Array(at.count * 3);
  const top = new T.Color(sky.top),
    low = new T.Color(sky.low),
    ground = new T.Color(sky.ground),
    c = new T.Color();
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i) / 10;
    c.copy(low).lerp(y > 0 ? top : ground, Math.min(1, Math.abs(y) * 1.6)).toArray(color, i * 3);
  }
  dome.setAttribute("color", new T.BufferAttribute(color, 3));
  const air = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide });
  const ball = new T.SphereGeometry(1.5, 16, 12),
    glare = new T.MeshBasicMaterial({ color: new T.Color(sky.sun).multiplyScalar(14) });
  const sun = new T.Mesh(ball, glare);
  sun.position.set(-5, 6, -3);
  room.add(new T.Mesh(dome, air), sun);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.02);
  pmrem.dispose();
  for (const o of [dome, air, ball, glare]) o.dispose();
  return target;
}

export function createLight(renderer: T.WebGLRenderer, scene: T.Scene, look: LightLook) {
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene.background = new T.Color(look.background);

  const beam = ({ color, power, at }: Beam) => {
    const light = new T.DirectionalLight(color, power);
    light.position.set(...at);
    scene.add(light);
    return light;
  };
  const { target: aim, box } = look.sun;
  const sun = beam(look.sun);
  sun.target.position.set(...aim);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  sun.shadow.intensity = 0.95;
  Object.assign(sun.shadow.camera, { left: -box.x, right: box.x, top: box.y, bottom: -box.y, near: 4, far: box.far });
  beam(look.fill);
  beam(look.rim);
  scene.add(sun.target, new T.HemisphereLight(look.dome.sky, look.dome.ground, look.dome.power));

  const mirrored = reflections(renderer, look.sky);
  scene.environment = mirrored.texture;
  scene.environmentIntensity = look.mirror;
  return {
    dispose() {
      sun.dispose(); // samt Schattenkarte
      mirrored.dispose();
    },
  };
}
