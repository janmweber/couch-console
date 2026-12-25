// Ebbe & Flut: warmer Nachmittag über der Sonnen-Insel – Sonne mit weichen Schatten, kühles Füllicht, Gegenlicht und
// Himmelsschein. Maßstab ist der Look aus hunt/looks.ts.
import * as T from "three";

const sky = { top: "#5db4f5", low: "#fff0d2", sand: "#f2cf94" };

// Kleiner Himmel nur für Spiegelungen auf Feldern, Gold und Perle
function reflections(renderer: T.WebGLRenderer) {
  const room = new T.Scene();
  const dome = new T.SphereGeometry(10, 32, 24);
  const at = dome.attributes.position;
  const color = new Float32Array(at.count * 3);
  const top = new T.Color(sky.top),
    low = new T.Color(sky.low),
    sand = new T.Color(sky.sand),
    c = new T.Color();
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i) / 10;
    c.copy(low).lerp(y > 0 ? top : sand, Math.min(1, Math.abs(y) * 1.6)).toArray(color, i * 3);
  }
  dome.setAttribute("color", new T.BufferAttribute(color, 3));
  const air = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide });
  const ball = new T.SphereGeometry(1.5, 16, 12),
    glare = new T.MeshBasicMaterial({ color: new T.Color("#fff0c8").multiplyScalar(14) });
  const sun = new T.Mesh(ball, glare);
  sun.position.set(-5, 6, -3);
  room.add(new T.Mesh(dome, air), sun);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.02);
  pmrem.dispose();
  for (const o of [dome, air, ball, glare]) o.dispose();
  return target;
}

export function createLight(renderer: T.WebGLRenderer, scene: T.Scene) {
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene.background = new T.Color("#4fb4dc");

  const sun = new T.DirectionalLight("#ffe0a8", 3.75);
  sun.position.set(-15, 20, 9.5);
  sun.target.position.set(0, 0, -1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  sun.shadow.intensity = 0.95;
  Object.assign(sun.shadow.camera, { left: -17.5, right: 17.5, top: 12.5, bottom: -12.5, near: 4, far: 48 });
  const fill = new T.DirectionalLight("#b4d6ff", 0.6);
  fill.position.set(12, 8, 8);
  const rim = new T.DirectionalLight("#ffd0a0", 0.9);
  rim.position.set(7, 7, -14);
  scene.add(sun, sun.target, fill, rim, new T.HemisphereLight("#cfe8ff", "#ffd7a0", 1.0));

  const target = reflections(renderer);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.32;
  return {
    dispose() {
      sun.dispose(); // samt Schattenkarte
      target.dispose();
    },
  };
}
