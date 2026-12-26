// Spukvilla: Figuren (Spec 3.1). Jäger = Spielerfigur mit Taschenlampe und Farbring, Geist = transparente
// Variante der Spielerfigur des Geists mit Fresnel-Rand, Schweif und leuchtenden Augen.
import * as T from "three";
import type { Kit } from "../hunt/models.ts";
import { candidate, standingLegs } from "../studio/Cast.ts";

const scale = 0.5;

export type HunterPose = {
  state: "active" | "shock" | "fainted";
  shield: boolean;
  help: boolean;
  walking: boolean;
  lamp: number; // 0..1, Helligkeit der Linse
  online: boolean;
};

export function hunterFigure(k: Kit, character: number, color: string, seat: number) {
  // Die rechte Hand hält schon die Taschenlampe.
  const fig = candidate(k, character, 0, true, { seat, compact: true, taken: ["rightHand"] });
  const root = new T.Group();
  // Beine wie beim Dieb im Museum, damit die Figur steht.
  const legs = new T.Group();
  standingLegs(k, legs, fig, "#1d1a2c");
  fig.root.add(k.batch(legs));
  // Rechter Arm (lokal −x) zeigt nach vorn und hält die Taschenlampe.
  const arm = fig.parts.arms[0];
  arm.rotation.x = -1.25;
  const torch = new T.Group();
  k.tube(torch, "#2a2a33", 0, 0, 0, 0.07, 0.42, 0.08, 10).rotation.x = Math.PI / 2;
  k.tube(torch, "#c99a3d", 0, 0, 0.22, 0.1, 0.06, 0.1, 12).rotation.x = Math.PI / 2;
  k.batch(torch);
  torch.position.set(-0.39, 1.33, 0.45);
  fig.root.add(torch);
  const lensMat = new T.MeshBasicMaterial({ color: "#fff4c8" });
  const lens = new T.Mesh(new T.CircleGeometry(0.085, 16), lensMat);
  lens.position.set(-0.39, 1.33, 0.67);
  fig.root.add(lens);
  fig.root.scale.setScalar(scale);
  fig.root.position.y = -0.05;
  root.add(fig.root);
  // Farbring am Boden in Platzfarbe.
  const ringMat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
  const ring = new T.Mesh(new T.RingGeometry(0.34, 0.46, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  root.add(ring);
  // Hilfe-Signal: pulsierender Farbring plus Ruf-Welle, die nach außen läuft.
  const helpMat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const helpRing = new T.Mesh(new T.RingGeometry(0.62, 0.78, 40), helpMat);
  const waveMat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const wave = new T.Mesh(new T.RingGeometry(0.9, 1.0, 48), waveMat);
  for (const r of [helpRing, wave]) {
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.03;
    r.visible = false;
    root.add(r);
  }
  // Schutz: weicher Schimmer um die Figur.
  const shieldMat = new T.MeshBasicMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.16, depthWrite: false });
  const shell = new T.Mesh(new T.SphereGeometry(0.78, 18, 12), shieldMat);
  shell.position.y = 0.8;
  shell.visible = false;
  root.add(shell);
  // Ohnmacht: kreisende Sternchen über dem Kopf (der Kopf liegt hinter dem Füßen, lokal −z).
  const starMat = new T.MeshBasicMaterial({ color: "#ffe27a" });
  const starGeo = new T.OctahedronGeometry(0.08);
  const stars = new T.Group();
  for (let i = 0; i < 4; i++) {
    const s = new T.Mesh(starGeo, starMat);
    s.position.set(Math.cos((i * Math.PI) / 2) * 0.3, 0, Math.sin((i * Math.PI) / 2) * 0.3);
    stars.add(s);
  }
  stars.position.set(0, 0.55, -0.95);
  stars.visible = false;
  root.add(stars);
  // Getrennt: grau und halbtransparent.
  const grey = new T.MeshLambertMaterial({ color: "#8b8798", transparent: true, opacity: 0.38, depthWrite: false });
  const meshes: T.Mesh[] = [];
  fig.root.traverse((o) => {
    if ((o as T.Mesh).isMesh && o !== lens) meshes.push(o as T.Mesh);
  });
  let wasOffline = false;
  let lie = 0; // 0 steht, 1 liegt
  const rest = fig.wears.back ? 0.3 : 0.17; // Höhe im Liegen, Rucksack und Co. brauchen Platz
  return {
    root,
    update(t: number, dt: number, pose: HunterPose) {
      if (pose.online === wasOffline) {
        wasOffline = !pose.online;
        for (const m of meshes) {
          if (!pose.online) {
            m.userData.material ??= m.material;
            m.material = grey;
          } else if (m.userData.material) m.material = m.userData.material;
        }
        ringMat.opacity = pose.online ? 0.9 : 0.25;
      }
      const down = pose.state === "fainted";
      const shocked = pose.state === "shock";
      lie += ((down ? 1 : 0) - lie) * Math.min(1, dt * 9);
      if (Math.abs(lie - (down ? 1 : 0)) < 0.01) lie = down ? 1 : 0;
      // Liegt auf dem Rücken, den Kopf hinter sich: um die Füße kippen und etwas anheben.
      fig.root.rotation.x = -(Math.PI / 2) * lie;
      fig.root.position.set(shocked ? Math.sin(t * 70) * 0.03 : 0, -0.05 + rest * lie, 0.45 * lie);
      const walking = pose.walking && pose.state === "active";
      fig.parts.body.position.y = walking ? Math.abs(Math.sin(t * 11)) * 0.06 : 0.01 * Math.sin(t * 2);
      fig.parts.head.position.y = 2.112 + 0.015 * Math.sin(t * 2.3);
      // Schock: beide Arme hoch; sonst Lampenarm vorn und Gegenarm schwingt.
      arm.rotation.x = shocked ? -2.8 : down ? -0.2 : -1.25;
      fig.parts.arms[1].rotation.x = shocked ? -2.8 : walking ? Math.sin(t * 11) * 0.5 : 0;
      torch.visible = lens.visible = pose.state === "active";
      lensMat.color.setRGB(0.35 + 0.65 * pose.lamp, 0.33 + 0.62 * pose.lamp, 0.25 + 0.5 * pose.lamp);
      stars.visible = lie > 0.8;
      stars.rotation.y = t * 3;
      stars.position.y = 0.5 + 0.05 * Math.sin(t * 4);
      shell.visible = pose.shield && pose.state === "active" && pose.online;
      shieldMat.opacity = 0.14 + 0.07 * Math.sin(t * 5);
      helpRing.visible = wave.visible = pose.help && pose.online;
      if (helpRing.visible) {
        const s = 1 + 0.25 * Math.abs(Math.sin(t * 6));
        helpRing.scale.set(s, s, 1);
        helpMat.opacity = 0.9;
        const phase = (t * 1.6) % 1;
        wave.scale.set(1 + 2.2 * phase, 1 + 2.2 * phase, 1);
        waveMat.opacity = 0.8 * (1 - phase);
      }
    },
    dispose() {
      for (const mesh of meshes) if (mesh.material === grey) mesh.material = mesh.userData.material;
      grey.dispose();
    },
  };
}

const ghostVert = /* glsl */ `
  #include <common>
  #include <clipping_planes_pars_vertex>
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;
const ghostFrag = /* glsl */ `
  #include <common>
  #include <clipping_planes_pars_fragment>
  uniform vec3 base;
  uniform vec3 rim;
  uniform float opacity;
  uniform float glow;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    #include <clipping_planes_fragment>
    float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
    gl_FragColor = vec4(mix(base, rim, f) * glow, opacity * (0.6 + 0.4 * f));
  }`;

function ghostMaterial(clip?: T.Plane) {
  return new T.ShaderMaterial({
    vertexShader: ghostVert,
    fragmentShader: ghostFrag,
    uniforms: {
      base: { value: new T.Color("#c7b8ff") },
      rim: { value: new T.Color("#ffffff") },
      opacity: { value: 0.7 },
      glow: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    clipping: !!clip,
    clippingPlanes: clip ? [clip] : null,
  });
}

export function ghostFigure(k: Kit, character: number, seat?: number) {
  const fig = candidate(k, character, 0, true, { seat, role: "ghost" });
  const root = new T.Group();
  // Unterhalb der Hüfte abgeschnitten (Weltebene, pro Frame nachgeführt), darunter ein wehender Schweif.
  const clip = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const body = ghostMaterial(clip);
  const tailMat = ghostMaterial();
  fig.root.traverse((o) => {
    if ((o as T.Mesh).isMesh) (o as T.Mesh).material = body;
  });
  fig.parts.arms.forEach((a, i) => {
    a.rotation.x = -0.6;
    a.rotation.z = (i ? 1 : -1) * 0.35;
  });
  fig.root.scale.setScalar(scale);
  root.add(fig.root);
  const profile: T.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const y = i / 12;
    profile.push(new T.Vector2(0.05 + 0.2 * Math.sin((y * Math.PI) / 2) + 0.025 * Math.sin(y * 18), y * 0.74));
  }
  const tail = new T.Mesh(new T.LatheGeometry(profile, 20), tailMat);
  tail.position.y = 0.02;
  root.add(tail);
  // Leuchtende Augen (hellgrün, emissiv).
  const eyeMat = new T.MeshBasicMaterial({ color: "#b8ff6a", transparent: true });
  const eyeGeo = new T.SphereGeometry(0.075, 10, 8);
  for (const s of [-1, 1]) {
    const eye = new T.Mesh(eyeGeo, eyeMat);
    eye.position.set(s * 0.22, 2.17 + fig.eyeLift, 0.6);
    fig.root.add(eye);
  }
  const hip = 1.02 * scale; // lokale Hüfthöhe über dem Schwebepunkt
  return {
    root,
    // opacity 0..1, glow ≥ 1, wiggle: Zappeln im Licht.
    update(t: number, opacity: number, glow: number, moving: boolean, scare = 0) {
      const hover = 0.2 + (moving ? 0.06 * Math.sin(t * Math.PI * 2 * 0.7) : 0);
      fig.root.position.y = hover;
      tail.position.y = hover - 0.18;
      tail.rotation.y = moving ? Math.sin(t * 3) * 0.3 : 0;
      tail.scale.set(1 + (moving ? 0.06 * Math.sin(t * 5) : 0), 1, 1);
      root.updateMatrixWorld();
      clip.constant = -(root.position.y + hover + hip);
      for (const m of [body, tailMat]) {
        m.uniforms.opacity.value = opacity;
        m.uniforms.glow.value = glow;
      }
      eyeMat.opacity = Math.min(1, opacity * 1.4);
      // Schreck: wächst auf ×1,4, Augen grell, Arme hoch (0 = ruhig … 1 = voll).
      root.scale.setScalar(1 + 0.4 * scare);
      eyeMat.color.set(scare > 0.5 ? "#f4ffd0" : "#b8ff6a");
      fig.parts.arms.forEach((a, i) => {
        a.rotation.x = -0.6 - 1.7 * scare;
        a.rotation.z = (i ? 1 : -1) * (0.35 + 0.3 * scare);
      });
    },
  };
}
