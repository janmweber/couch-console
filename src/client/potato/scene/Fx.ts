// Heiße Kartoffel: Explosion, Teilchen und Zielbogen. Alles fester Vorrat, im Betrieb wird nichts angelegt.
import * as T from "three";
import { bitLimit, sizeOf, type Bit } from "../bits.ts";
import { texture } from "../../hunt/models.ts";
import { ink, spikes } from "../face.ts";
import { arcPoint, blastS, cloudAt, clouds, fireAt, popAt, waveAt } from "../motion.ts";

export function createBlast() {
  const root = new T.Group();
  root.visible = false;
  const ball = new T.SphereGeometry(1, 20, 14);
  const fireMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const fire = new T.Mesh(ball, fireMat);
  root.add(fire);
  const smoke = Array.from({ length: clouds }, (_, i) => {
    const material = new T.MeshLambertMaterial({ color: i % 3 ? "#b3aaa4" : "#857c77", transparent: true, depthWrite: false });
    const mesh = new T.Mesh(ball, material);
    root.add(mesh);
    return { mesh, material };
  });
  const wave = new T.Mesh(
    new T.RingGeometry(0.8, 1, 48),
    new T.MeshBasicMaterial({ color: "#fff0c2", transparent: true, depthWrite: false, toneMapped: false }),
  );
  wave.rotation.x = -Math.PI / 2;
  root.add(wave);
  const shout = new T.Sprite(new T.SpriteMaterial({ map: shoutTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  shout.renderOrder = 2;
  root.add(shout);
  // Bleibt immer in der Szene, siehe Potato3d.ts.
  const light = new T.PointLight("#ffb45a", 0, 14, 1.4);
  const from = new T.Color("#fff3b0"),
    to = new T.Color("#ff5a1f");
  return {
    root,
    light,
    // s: Sekunden seit der Explosion.
    update(s: number, moving: boolean) {
      root.visible = s < blastS;
      light.intensity = moving && s < 0.6 ? 60 * (1 - s / 0.6) ** 2 : 0;
      if (!root.visible) return;
      light.position.set(root.position.x, 1.6, root.position.z + 0.8);
      const ring = waveAt(s, moving);
      wave.position.y = 0.05 - root.position.y;
      wave.scale.setScalar(ring.size);
      wave.material.opacity = ring.opacity;
      const pop = popAt(s, moving);
      shout.visible = pop.opacity > 0;
      shout.scale.setScalar(3.6 * pop.size);
      shout.position.set(0, 0.9, 0);
      shout.material.opacity = pop.opacity;
      const flame = fireAt(s, moving);
      fire.visible = flame.opacity > 0;
      fire.scale.setScalar(flame.size);
      fireMat.color.lerpColors(from, to, flame.hot);
      fireMat.opacity = flame.opacity;
      smoke.forEach(({ mesh, material }, i) => {
        const c = cloudAt(i, s, moving);
        mesh.position.set(c.x, c.y, c.z);
        mesh.scale.setScalar(c.size);
        material.opacity = c.opacity;
      });
    },
  };
}

function shoutTexture() {
  return texture(512, (c) => {
    c.translate(256, 256);
    c.lineJoin = "round";
    for (const [size, fill] of [[3.75, "#ff5a1f"], [2.9, "#ffc93c"], [2.05, "#fff6cf"]] as const) {
      c.save();
      c.rotate(size);
      c.scale(size, size);
      c.translate(-60, -46);
      const star = new Path2D(spikes);
      c.fillStyle = fill;
      c.fill(star);
      if (size > 3) {
        c.lineWidth = 3;
        c.strokeStyle = ink;
        c.stroke(star);
      }
      c.restore();
    }
    c.rotate(-0.12);
    c.font = "900 118px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 26;
    c.strokeStyle = ink;
    c.strokeText("BUMM!", 0, 6, 420);
    c.fillStyle = "#fff";
    c.fillText("BUMM!", 0, 6, 420);
  });
}

export function createSwarm() {
  const root = new T.Group();
  const ball = new T.IcosahedronGeometry(1, 1);
  const make = (material: T.Material, count: number) => {
    const mesh = new T.InstancedMesh(ball, material, count);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, new T.Color()); // legt den Farbpuffer an, bevor das Material übersetzt wird
    root.add(mesh);
    return mesh;
  };
  const dull = make(new T.MeshLambertMaterial(), bitLimit);
  const bright = make(new T.MeshBasicMaterial({ toneMapped: false }), bitLimit);
  const dots = 18;
  const arc = make(new T.MeshBasicMaterial({ toneMapped: false }), dots);
  const matrix = new T.Matrix4(),
    color = new T.Color(),
    spot = new T.Vector3(),
    turn = new T.Quaternion(),
    scale = new T.Vector3();
  const put = (mesh: T.InstancedMesh, x: number, y: number, z: number, size: number, tint: string) => {
    matrix.compose(spot.set(x, y, z), turn, scale.setScalar(size));
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, color.set(tint));
  };
  const flush = (mesh: T.InstancedMesh) => {
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  };
  return {
    root,
    update(bits: Bit[]) {
      dull.count = bright.count = 0;
      for (const b of bits) {
        const size = sizeOf(b);
        if (size > 0) put(b.kind === "smoke" || b.kind === "chunk" ? dull : bright, b.x, b.y, b.z, size, b.color);
      }
      flush(dull);
      flush(bright);
    },
    // Dünner Bogen zum Ziel, solange die Kartoffel fliegt.
    aim(from?: T.Vector3, to?: T.Vector3, tint = "#fff") {
      arc.count = 0;
      if (from && to)
        for (let i = 1; i < dots; i++) {
          const p = arcPoint(from, to, i / dots);
          put(arc, p.x, p.y, p.z, 0.05, tint);
        }
      flush(arc);
    },
  };
}
