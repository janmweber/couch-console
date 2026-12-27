// Spukvilla: Lichtkarte (Spec 3.2). Eine Draufsicht-Textur, in die pro Frame die an Wänden abgeschnittenen
// Lampenkegel (fan() aus derselben Sichtlinie wie am Server), Nahlicht und Mondfenster additiv gezeichnet werden.
// Welt- und Figurenmaterialien lesen sie per onBeforeCompile als zusätzlichen diffusen Anteil:
// kein Schattenwurf nötig, kein Licht durch Wände, und der sichtbare Kegel ist exakt die Trefferprüfung.
import * as T from "three";
import { depth, lamp, width } from "../../shared/mansion.ts";
import { isLit } from "../hunt/models.ts";

const N = lamp.rays;

// Kegel-Shader: radialer Abfall (1 − d/6)^1.2 und weicher Rand zur Kegelkante.
const coneVert = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vXZ = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const coneFrag = /* glsl */ `
  uniform vec2 origin;
  uniform float angle;
  uniform float range;
  uniform float halfAngle;
  uniform vec3 color;
  uniform float gain;
  varying vec2 vXZ;
  void main() {
    vec2 d = vXZ - origin;
    float r = length(d);
    float a = abs(atan(sin(atan(d.y, d.x) - angle), cos(atan(d.y, d.x) - angle)));
    float fall = pow(max(0.0, 1.0 - r / range), 1.2);
    float edge = r < 0.4 ? 1.0 : 1.0 - smoothstep(halfAngle * 0.72, halfAngle, a);
    gl_FragColor = vec4(color * fall * edge * gain, 1.0);
  }`;
// Scheibe mit weichem Rand (Nahlicht, Mondfenster).
const discFrag = /* glsl */ `
  uniform vec2 origin;
  uniform float radius;
  uniform vec3 color;
  uniform float gain;
  varying vec2 vXZ;
  void main() {
    float r = length(vXZ - origin) / radius;
    gl_FragColor = vec4(color * gain * pow(max(0.0, 1.0 - r), 1.6), 1.0);
  }`;

// Beidseitig: Die Fächer-Dreiecke laufen von oben gesehen im Uhrzeigersinn.
const additive = {
  blending: T.AdditiveBlending,
  depthTest: false,
  depthWrite: false,
  transparent: true,
  side: T.DoubleSide,
};

export type LampLook = { x: number; z: number; yaw: number; on: number; color: T.Color; pts: { x: number; z: number }[] };

export function createLightMap(windows: { x: number; z: number }[], pool = "#3d4f9a") {
  const target = new T.WebGLRenderTarget(512, 344, { depthBuffer: false });
  target.texture.colorSpace = T.NoColorSpace;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0.1, 50);
  camera.position.set(width / 2, 20, depth / 2);
  camera.up.set(0, 0, -1);
  camera.lookAt(width / 2, 0, depth / 2);
  const base = new T.Color(0, 0, 0);
  const geometries: T.BufferGeometry[] = [];
  const materials: T.Material[] = [];

  function cone() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(new Float32Array((N + 2) * 3), 3));
    const idx: number[] = [];
    for (let i = 1; i <= N; i++) idx.push(0, i, i + 1);
    geo.setIndex(idx);
    const mat = new T.ShaderMaterial({
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      uniforms: {
        origin: { value: new T.Vector2() },
        angle: { value: 0 },
        range: { value: lamp.range },
        halfAngle: { value: lamp.half },
        color: { value: new T.Color() },
        gain: { value: 1 },
      },
      ...additive,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    geometries.push(geo);
    materials.push(mat);
    scene.add(mesh);
    return mesh;
  }
  function disc(radius: number) {
    const geo = new T.CircleGeometry(radius, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new T.ShaderMaterial({
      vertexShader: coneVert,
      fragmentShader: discFrag,
      uniforms: {
        origin: { value: new T.Vector2() },
        radius: { value: radius },
        color: { value: new T.Color() },
        gain: { value: 1 },
      },
      ...additive,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    geometries.push(geo);
    materials.push(mat);
    scene.add(mesh);
    return mesh;
  }
  // Mondlicht-Pfützen unter den Nordfenstern.
  const moon = windows.map((w) => {
    const m = disc(1.5);
    m.position.set(w.x, 0, w.z + 0.9);
    const u = (m.material as T.ShaderMaterial).uniforms;
    u.origin.value.set(w.x, w.z + 0.9);
    u.color.value.set(pool);
    return m;
  });
  const lamps = new Map<number, { cone: T.Mesh; near: T.Mesh }>();
  // Pack-Glühen: grüne Pfütze unter jeder Batterie-Laterne.
  const glows: T.Mesh[] = [];

  return {
    texture: target.texture,
    // Lampen dieses Frames: interpolierte Position, Kegelpolygon, Helligkeit 0..1.
    update(list: Map<number, LampLook>, flash: number, moonGain: number, packs: { x: number; z: number }[] = []) {
      packs.forEach((p, i) => {
        let m = glows[i];
        if (!m) {
          m = disc(1.7);
          (m.material as T.ShaderMaterial).uniforms.color.value.set("#2fbf63");
          glows[i] = m;
        }
        m.visible = true;
        m.position.set(p.x, 0, p.z);
        (m.material as T.ShaderMaterial).uniforms.origin.value.set(p.x, p.z);
      });
      for (let i = packs.length; i < glows.length; i++) glows[i].visible = false;
      for (const [seat, look] of list) {
        let l = lamps.get(seat);
        if (!l) {
          l = { cone: cone(), near: disc(lamp.near) };
          lamps.set(seat, l);
        }
        const pos = l.cone.geometry.attributes.position as T.BufferAttribute;
        pos.setXYZ(0, look.x, 0, look.z);
        look.pts.forEach((p, i) => pos.setXYZ(i + 1, p.x, 0, p.z));
        pos.needsUpdate = true;
        const cu = (l.cone.material as T.ShaderMaterial).uniforms;
        cu.origin.value.set(look.x, look.z);
        cu.angle.value = look.yaw;
        cu.color.value.copy(look.color);
        cu.gain.value = look.on;
        l.cone.visible = look.on > 0.01;
        l.near.position.set(look.x, 0, look.z);
        const nu = (l.near.material as T.ShaderMaterial).uniforms;
        nu.origin.value.set(look.x, look.z);
        nu.color.value.copy(look.color).multiplyScalar(0.55);
        nu.gain.value = 1;
      }
      for (const [seat, l] of lamps)
        if (!list.has(seat)) l.cone.visible = l.near.visible = false;
        else l.near.visible = true;
      for (const m of moon) (m.material as T.ShaderMaterial).uniforms.gain.value = moonGain;
      // Blitz: globaler bläulicher Grundwert.
      base.setRGB(0.25 * flash, 0.3 * flash, 0.48 * flash);
    },
    render(renderer: T.WebGLRenderer) {
      const prev = renderer.getRenderTarget();
      const clear = renderer.getClearColor(new T.Color());
      const alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearColor(base, 1);
      renderer.clear(true, false, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(prev);
      renderer.setClearColor(clear, alpha);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      target.dispose();
    },
  };
}
export type LightMap = ReturnType<typeof createLightMap>;

// Materialien der Welt und der Figuren lesen die Lichtkarte als zusätzlichen diffusen Anteil.
// Wandflächen tasten 0,1 m entlang ihrer Normalen versetzt ab: Eine Wand leuchtet nur auf der Seite,
// die der Kegel erreicht.
export function patchMaterial(material: T.Material, light: T.Texture, gain = 1.6) {
  if (material.userData.lightPatched) return;
  material.userData.lightPatched = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lightTex = { value: light };
    shader.uniforms.lightGain = { value: gain };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLmPos;\nvarying vec3 vLmNormal;")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvLmPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvLmNormal = normalize(mat3(modelMatrix) * objectNormal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D lightTex;\nuniform float lightGain;\nvarying vec3 vLmPos;\nvarying vec3 vLmNormal;",
      )
      .replace(
        "#include <opaque_fragment>",
        `vec2 lmXZ = vLmPos.xz + normalize(vLmNormal).xz * 0.1;
        vec3 lm = texture2D(lightTex, vec2(lmXZ.x / ${width.toFixed(1)}, 1.0 - lmXZ.y / ${depth.toFixed(1)})).rgb;
        outgoingLight += diffuseColor.rgb * lm * lightGain;
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => "mansion-light";
  material.needsUpdate = true;
}

// Alle beleuchteten Materialien eines Teilbaums anbinden (Kit-Material, Böden, Figuren).
export function patchTree(root: T.Object3D, light: T.Texture) {
  root.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) if (isLit(m)) patchMaterial(m, light);
  });
}
