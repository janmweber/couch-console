// Spukvilla: Volumenkegel (Spec 3.2). Je Lampe ein Fächer aus demselben fan()-Polygon wie die Lichtkarte:
// Ursprung auf Handhöhe (0,9 m), Randpunkte am Boden, additiv mit Abfall nach außen.
import * as T from "three";
import { lamp } from "../../shared/mansion.ts";

const N = lamp.rays;
const vert = /* glsl */ `
  attribute float fade;
  varying float vFade;
  void main() {
    vFade = fade;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const frag = /* glsl */ `
  uniform vec3 color;
  uniform float strength;
  varying float vFade;
  void main() {
    // Nahe am Ursprung dichter, zum Boden hin weich auslaufend.
    float a = pow(vFade, 1.6) * strength;
    gl_FragColor = vec4(color * a, 1.0);
  }`;

export function createBeams() {
  const group = new T.Group();
  const geometries: T.BufferGeometry[] = [];
  const materials: T.Material[] = [];
  const beams = new Map<number, T.Mesh>();
  function make() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(new Float32Array((N + 2) * 3), 3));
    const fade = new Float32Array(N + 2);
    fade[0] = 1;
    geo.setAttribute("fade", new T.Float32BufferAttribute(fade, 1));
    const idx: number[] = [];
    for (let i = 1; i <= N; i++) idx.push(0, i, i + 1);
    geo.setIndex(idx);
    const mat = new T.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { color: { value: new T.Color() }, strength: { value: 0.3 } },
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    geometries.push(geo);
    materials.push(mat);
    group.add(mesh);
    return mesh;
  }
  return {
    group,
    // pts: Randpunkte am Boden (fan()), on: 0..1 Helligkeit (Flackern, Schalten).
    update(seat: number, x: number, z: number, yaw: number, pts: { x: number; z: number }[], on: number, color: T.Color) {
      let mesh = beams.get(seat);
      if (!mesh) beams.set(seat, (mesh = make()));
      mesh.visible = on > 0.01;
      if (!mesh.visible) return;
      const pos = mesh.geometry.attributes.position as T.BufferAttribute;
      const fade = mesh.geometry.attributes.fade as T.BufferAttribute;
      // Lampe in der rechten Hand, leicht vor der Figur.
      pos.setXYZ(0, x + Math.cos(yaw) * 0.22, 0.9, z + Math.sin(yaw) * 0.22);
      pts.forEach((p, i) => {
        pos.setXYZ(i + 1, p.x, 0.02, p.z);
        // Kürzere Strahlen (an der Wand abgeschnitten) bleiben dort heller.
        const d = Math.hypot(p.x - x, p.z - z);
        fade.setX(i + 1, 0.12 * Math.max(0, 1 - d / lamp.range));
      });
      pos.needsUpdate = fade.needsUpdate = true;
      const u = (mesh.material as T.ShaderMaterial).uniforms;
      u.color.value.copy(color);
      u.strength.value = 0.34 * on;
    },
    hide(seat: number) {
      const mesh = beams.get(seat);
      if (mesh) mesh.visible = false;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
export type Beams = ReturnType<typeof createBeams>;
