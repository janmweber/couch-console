// Spukvilla: Effekte am TV – Blitz-Helligkeit, Blitz-Silhouette, Leuchtspur der Auflösung.
// Alles entsteht nur aus bereits gesendeten öffentlichen Daten (Spec 2.6.9).
import * as T from "three";
import { lamp } from "../../shared/mansion.ts";
import { glowTexture } from "../heist/Museum.ts";

// Helligkeit des Blitzes über die Zeit seit Beginn (s): eine Hauptspitze und ein schwaches Nachleuchten,
// also höchstens zwei Spitzen pro Sekunde. Reduzierte Bewegung: eine einzige weiche Aufhellung.
export function flashLevel(age: number, reduced: boolean) {
  if (age < 0 || age > 0.6) return 0;
  if (reduced) return 0.55 * Math.sin((Math.PI * Math.min(age, 0.5)) / 0.5);
  const main = Math.max(0, 1 - age / 0.22) ** 2;
  const after = 0.3 * Math.max(0, 1 - Math.abs(age - 0.36) / 0.12);
  return Math.max(main, after);
}

// Pseudozufall aus ganzzahligem Schlüssel (nur Kosmetik, ortlos): gleiche Eingabe, gleicher Wert.
const rnd = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const dustPer = 26,
  dustSlots = 6,
  wispMax = 48;

export function createFx(scene: T.Scene, windows: { x: number; z: number }[]) {
  // Staub im Kegel: Punkte, deren Abstand je Winkel an den Rand des fan()-Polygons geklemmt wird – sie bleiben im Licht.
  const dustTex = glowTexture("rgba(255,244,214,0.9)");
  const dustPos = new Float32Array(dustSlots * dustPer * 3).fill(-50);
  const dustGeo = new T.BufferGeometry();
  dustGeo.setAttribute("position", new T.BufferAttribute(dustPos, 3));
  const dustMat = new T.PointsMaterial({
    map: dustTex,
    size: 0.13,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: "#ffeccb",
    opacity: 0.55,
  });
  const dustPoints = new T.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);
  const slots = new Map<number, number>();
  const dusty = new Set<number>();
  // Ektoplasma-Wisps: kleine aufsteigende Funken über jedem Fleck der Sprint-Spur.
  const wispPos = new Float32Array(wispMax * 3).fill(-50);
  const wispGeo = new T.BufferGeometry();
  wispGeo.setAttribute("position", new T.BufferAttribute(wispPos, 3));
  const wispTex = glowTexture("rgba(190,255,205,0.95)");
  const wispMat = new T.PointsMaterial({
    map: wispTex,
    size: 0.2,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: "#b8ffd0",
    opacity: 0.8,
  });
  const wispPoints = new T.Points(wispGeo, wispMat);
  wispPoints.frustumCulled = false;
  scene.add(wispPoints);
  const wisps: { x: number; z: number; born: number; seed: number }[] = [];
  // Lang gezogener Schatten am Boden, vom nächsten Fenster weg.
  const shade = glowTexture("rgba(6,3,14,0.92)");
  const shadowMat = new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, opacity: 0 });
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  shadow.visible = false;
  scene.add(shadow);
  // Ektoplasma-Flecken der Sprint-Spur: nur aus öffentlichen spur-Ereignissen (0,5-m-Raster), 1,5 s sichtbar.
  const blobTex = glowTexture("rgba(150,255,175,0.95)");
  const blobGeo = new T.PlaneGeometry(1, 1);
  const blobs = new Map<number, { mesh: T.Mesh; born: number; seed: number }>();
  // Aufsammel-Ring und Funken bei aufgesammelten Batterien.
  const ringGeo = new T.RingGeometry(0.42, 0.5, 40);
  const sparkGeo = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(new Float32Array(12 * 3), 3));
  const pops: { ring: T.Mesh; sparks: T.Points; born: number }[] = [];
  // Leuchtspur der Auflösung.
  const trailMat = new T.LineBasicMaterial({ color: "#b9a4ff", transparent: true, opacity: 0.9 });
  let trail: T.Line | undefined;
  return {
    // Staub je Lampe: nur innerhalb des Kegelpolygons (pts aus fan(): Strahl i liegt bei yaw − half + 2·half·i/n).
    dust(seat: number, look: { x: number; z: number; yaw: number }, pts: { x: number; z: number }[], t: number, still: boolean) {
      let slot = slots.get(seat);
      if (slot === undefined) slots.set(seat, (slot = slots.size % dustSlots));
      const n = pts.length - 1;
      if (n < 2) return this.dustOff(seat);
      dusty.add(seat);
      const range = pts.map((p) => Math.hypot(p.x - look.x, p.z - look.z));
      for (let j = 0; j < dustPer; j++) {
        const key = seat * 131 + j;
        const u = Math.min(0.97, Math.max(0.03, rnd(key) + (still ? 0 : 0.05 * Math.sin(t * 0.6 + j))));
        const idx = u * n,
          i0 = Math.min(n - 1, Math.floor(idx));
        const rmax = range[i0] + (range[i0 + 1] - range[i0]) * (idx - i0);
        const f = still ? rnd(key + 1) : (rnd(key + 1) + t * 0.03 * (0.5 + rnd(key + 2))) % 1;
        const r = Math.min(rmax, 0.6 + (lamp.range - 0.6) * f);
        const a = look.yaw - lamp.half + 2 * lamp.half * u;
        const o = (slot * dustPer + j) * 3;
        dustPos[o] = look.x + Math.cos(a) * r;
        dustPos[o + 1] = 0.25 + rnd(key + 3) * 0.85 + (still ? 0 : 0.04 * Math.sin(t * 1.3 + j));
        dustPos[o + 2] = look.z + Math.sin(a) * r;
      }
      dustGeo.attributes.position.needsUpdate = true;
    },
    dustOff(seat: number) {
      const slot = slots.get(seat);
      if (slot === undefined || !dusty.delete(seat)) return;
      for (let j = 0; j < dustPer; j++) dustPos[(slot * dustPer + j) * 3 + 1] = -50;
      dustGeo.attributes.position.needsUpdate = true;
    },
    silhouette(x: number, z: number, strength: number) {
      shadow.visible = strength > 0.01;
      if (!shadow.visible) return;
      const w = windows.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
      const dir = Math.atan2(z - w.z, x - w.x);
      const len = 2.6;
      shadow.position.set(x + Math.cos(dir) * len * 0.45, 0.012, z + Math.sin(dir) * len * 0.45);
      shadow.rotation.set(-Math.PI / 2, 0, -dir);
      shadow.scale.set(len, 0.8, 1);
      shadowMat.opacity = strength;
    },
    // Neuer Ektoplasma-Fleck (id = Ereignis-id, einmal je Fleck).
    spur(id: number, x: number, z: number, now: number, still = false) {
      if (blobs.has(id)) return;
      const mat = new T.MeshBasicMaterial({
        map: blobTex,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        color: "#9dffb8",
      });
      const mesh = new T.Mesh(blobGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.045, z);
      mesh.scale.setScalar(1.15);
      scene.add(mesh);
      blobs.set(id, { mesh, born: now, seed: rnd(id) });
      if (!still) for (let i = 0; i < 2; i++) wisps.push({ x: x + (rnd(id * 3 + i) - 0.5) * 0.5, z: z + (rnd(id * 5 + i) - 0.5) * 0.5, born: now, seed: rnd(id * 7 + i) });
      while (wisps.length > wispMax) wisps.shift();
    },
    // Flecken altern lassen: Deckkraft fällt über 1,5 s, danach weg.
    sweep(now: number) {
      for (const [id, b] of blobs) {
        const age = (now - b.born) / 1.5;
        if (age >= 1) {
          scene.remove(b.mesh);
          (b.mesh.material as T.Material).dispose();
          blobs.delete(id);
        } else {
          // Der Fleck breitet sich aus, zerfasert (leichte Drehung) und wechselt von Grün zu kühlem Türkis.
          const m = b.mesh.material as T.MeshBasicMaterial;
          m.opacity = 0.85 * (1 - age) ** 1.4;
          m.color.setRGB(0.62 - 0.2 * age, 1 - 0.1 * age, 0.72 + 0.1 * age);
          b.mesh.scale.setScalar(0.95 + 0.5 * age + 0.15 * b.seed);
          b.mesh.rotation.z = b.seed * 6 + age * 0.6;
        }
      }
      // Wisps steigen 0,5–0,9 m auf und verglühen nach 1,2 s.
      let wi = 0;
      for (let i = wisps.length - 1; i >= 0; i--) if ((now - wisps[i].born) / 1.2 >= 1) wisps.splice(i, 1);
      for (const w of wisps) {
        const age = (now - w.born) / 1.2;
        wispPos[wi * 3] = w.x + Math.sin(now * 2 + w.seed * 9) * 0.06;
        wispPos[wi * 3 + 1] = 0.15 + age * (0.5 + 0.4 * w.seed);
        wispPos[wi * 3 + 2] = w.z;
        wi++;
      }
      for (; wi < wispMax; wi++) wispPos[wi * 3 + 1] = -50;
      wispGeo.attributes.position.needsUpdate = true;
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const age = (now - p.born) / 0.7;
        if (age >= 1) {
          scene.remove(p.ring, p.sparks);
          (p.ring.material as T.Material).dispose();
          p.sparks.geometry.dispose();
          (p.sparks.material as T.Material).dispose();
          pops.splice(i, 1);
          continue;
        }
        p.ring.scale.setScalar(0.5 + age * 2.4);
        (p.ring.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - age);
        const pos = p.sparks.geometry.attributes.position as T.BufferAttribute;
        for (let j = 0; j < 12; j++) {
          const a = (j / 12) * Math.PI * 2 + 0.4 * j;
          const r = (0.2 + 0.7 * age) * (0.6 + 0.4 * ((j * 7) % 5) / 4);
          pos.setXYZ(j, p.sparks.userData.x + Math.cos(a) * r, 0.2 + age * (0.5 + (j % 3) * 0.25), p.sparks.userData.z + Math.sin(a) * r);
        }
        pos.needsUpdate = true;
        (p.sparks.material as T.PointsMaterial).opacity = 1 - age;
      }
    },
    // Batterie aufgesammelt: Ring und Funken an der Kachelmitte.
    pickup(x: number, z: number, now: number) {
      const ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: "#7dff9a", transparent: true, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.05, z);
      const sparks = new T.Points(
        sparkGeo.clone(),
        new T.PointsMaterial({ color: "#caffd6", size: 0.14, transparent: true, depthWrite: false, sizeAttenuation: true }),
      );
      sparks.userData = { x, z };
      sparks.frustumCulled = false;
      scene.add(ring, sparks);
      pops.push({ ring, sparks, born: now });
    },
    trail(points: { x: number; z: number }[] | undefined) {
      if (!points || points.length < 2) {
        if (trail) trail.visible = false;
        return;
      }
      if (trail && trail.userData.count === points.length) {
        trail.visible = true;
        return;
      }
      if (trail) {
        scene.remove(trail);
        trail.geometry.dispose();
      }
      trail = new T.Line(
        new T.BufferGeometry().setFromPoints(points.map((p) => new T.Vector3(p.x, 0.06, p.z))),
        trailMat,
      );
      trail.userData.count = points.length;
      scene.add(trail);
    },
    dispose() {
      dustGeo.dispose();
      dustMat.dispose();
      dustTex.dispose();
      wispGeo.dispose();
      wispMat.dispose();
      wispTex.dispose();
      blobTex.dispose();
      blobGeo.dispose();
      ringGeo.dispose();
      sparkGeo.dispose();
      for (const b of blobs.values()) (b.mesh.material as T.Material).dispose();
      for (const p of pops) {
        (p.ring.material as T.Material).dispose();
        p.sparks.geometry.dispose();
        (p.sparks.material as T.Material).dispose();
      }
      shade.dispose();
      shadowMat.dispose();
      shadow.geometry.dispose();
      trailMat.dispose();
      trail?.geometry.dispose();
    },
  };
}
