import * as T from "three";
import { landmark } from "./Harbor.ts";
import { arenas, type Arena, depth, width } from "../../shared/fair.ts";
import { texture, type Kit } from "./models.ts";
const wood = "#853f45",
  gold = "#ffb849",
  ivory = "#fff1bc",
  rose = "#ff4663",
  navy = "#422752";
const tau = 2 * Math.PI;
export function fair(scene: T.Scene, k: Kit, arena: Arena) {
  const blocks = arenas[arena];
  const winter = arena === "harbor";
  const { box, ball, tube, batch } = k;
  const world = new T.Group(),
    bulbs = new T.Group(),
    ride = new T.Group(),
    lights = new T.Group();
  const lamps: T.Vector3[] = [];
  const flags = new T.Group();
  const light = "#fff1a0";
  const sides = [-1, 1];
  scene.background = new T.Color("#26285a");
  scene.fog = new T.FogExp2(winter ? "#4876a1" : "#595285", 0.019);
  scene.add(new T.HemisphereLight("#fff0ed", "#db8f9b", 1.74));
  const sun = new T.DirectionalLight("#ffe3b2", 2.05);
  sun.position.set(-6, 10, 5);
  scene.add(sun);
  const rim = new T.DirectionalLight("#a3b8ff", 1.38);
  rim.position.set(3, 5, -7);
  scene.add(rim);
  const sky = new T.Mesh(
    new T.SphereGeometry(89, 24, 14),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: winter
        ? `
      varying vec3 v;
      void main(){
       vec3 d=normalize(v);
       float a=atan(d.x,d.z);
       float band=d.y-.24-.07*sin(5.*a)-.05*sin(11.*a);
       float glow=exp(-abs(band)*12.)*(.72+.21*sin(34.*a)+.07*sin(105.*a));
       vec3 sky=mix(vec3(.24,.48,.7),vec3(.035,.081,.26),smoothstep(-.06,.38,d.y));
       gl_FragColor=vec4(sky+vec3(.08,.57,.29)*glow,1.);
      }`
        : "varying vec3 v;void main(){float t=smoothstep(-.05,.45,normalize(v).y);gl_FragColor=vec4(mix(vec3(.82,.43,.59),vec3(.064,.094,.28),pow(t,.47)),1.);}",
    }),
  );
  scene.add(sky);
  function lantern(x: number, y: number, z: number) {
    lamps.push(new T.Vector3(x, y, z));
    tube(bulbs, "#ff9947", x, y, z, 0.225, 0.51, 0.225, 10);
    tube(bulbs, "#ffe690", x, y, z, 0.229, 0.28, 0.229, 10);
    for (const s of sides) tube(world, wood, x, y + s * 0.27, z, 0.155, 0.07);
    tube(world, rose, x, y - 0.39, z, 0.037, 0.19);
  }
  function star(
    g: T.Group,
    x: number,
    y: number,
    z: number,
    r: number,
    c: string,
  ) {
    for (let i = 0; i < 5; i++) {
      const a = (tau * i) / 5;
      tube(
        g,
        c,
        x + Math.sin(a) * r * 0.53,
        y + Math.cos(a) * r * 0.53,
        z,
        0.37 * r,
        r,
        0,
        6,
      ).rotation.z = -a;
    }
    ball(g, c, x, y, z, 0.47 * r);
  }
  function roof(
    x: number,
    z: number,
    r: number,
    y: number,
    h: number,
    col: string,
    segments: number,
  ) {
    for (let i = 0; i < segments; i++) {
      const angle = (tau * i) / segments;
      const m = new T.Mesh(
        new T.CylinderGeometry(0.13, r, h, 2, 1, false, angle, tau / segments),
      );
      m.position.set(x, y + h / 2, z);
      m.userData.tint = new T.Color(i % 2 ? ivory : col);
      world.add(m);
      const a = angle + Math.PI / segments;
      const px = x + r * Math.sin(a),
        pz = z + r * Math.cos(a);
      ball(
        world,
        i % 2 ? ivory : col,
        px,
        y - 0.06,
        pz,
        ((r * Math.PI) / segments) * 1.04,
        0.26,
        0.12,
      ).rotation.y = a;
      ball(bulbs, light, px, y - 0.18, pz, 0.078);
    }
    tube(world, gold, x, y + h + 0.32, z, 0.055, 1);
    ball(bulbs, light, x, y + h + 0.83, z, 0.13);
    tube(world, col, x + 0.47, y + h + 0.51, z, 0.3, 0.92, 0, 4).rotation.z =
      -Math.PI / 2;
  }
  for (const b of blocks) {
    const { x, z, w, d, color } = b;
    if (winter && b.kind !== "shop") {
      landmark(k, world, bulbs, b);
      continue;
    }
    if (b.kind === "ride") {
      box(world, navy, x, 0.28, z, w, 0.56, d, true);
      tube(world, gold, x, 0.54, z, 3, 0.18, 3, 32);
      tube(world, "#ad4767", x, 1.96, z, 1.72, 2.85, 1.72, 24);
      tube(world, navy, x, 3.55, z, 3.25, 0.5, 3.25, 32);
      for (const y of [3.36, 3.72])
        tube(bulbs, "#ffbd42", x, y, z, 3.29, 0.085, 3.29, 32);
      roof(x, z, 3.55, 3.95, 2.36, "#ed4561", 24);
      for (let i = 0; i < 32; i++) {
        const a = (tau * i) / 32;
        ball(
          lights,
          light,
          Math.sin(a) * 3.26,
          3.54,
          Math.cos(a) * 3.26,
          0.092,
        );
        tube(
          ride,
          i % 2 ? ivory : rose,
          Math.sin(a) * 1.69,
          1.87,
          Math.cos(a) * 1.69,
          0.16,
          2.63,
        );
      }
      for (let i = 0; i < 8; i++) {
        const pivot = new T.Group();
        ride.add(pivot);
        pivot.rotation.y = (i * tau) / 8;
        tube(pivot, gold, 0, 2, 2.38, 0.05, 2.85);
        const coat = i % 2 ? "#7de4dc" : ivory,
          y = 1.62 + (i % 2) * 0.34;
        ball(pivot, coat, 0, y, 2.38, 0.58, 0.29, 0.26);
        ball(pivot, coat, 0.39, y + 0.28, 2.38, 0.21, 0.45, 0.2).rotation.z =
          -0.48;
        ball(pivot, coat, 0.62, y + 0.54, 2.38, 0.32, 0.19, 0.19);
        tube(pivot, gold, 0.5, y + 0.8, 2.38, 0.095, 0.31, 0);
        ball(pivot, navy, 0.56, y + 0.57, 2.555, 0.04);
        ball(pivot, rose, -0.58, y + 0.05, 2.38, 0.29, 0.13, 0.14).rotation.z =
          0.52;
        for (const s of sides)
          ball(
            pivot,
            coat,
            s * 0.36,
            y - 0.27,
            2.38,
            0.105,
            0.35,
            0.15,
          ).rotation.z = s * 0.62;
        box(pivot, rose, 0, y + 0.11, 2.38, 0.43, 0.29, 0.58, true);
      }
      continue;
    }
    if (b.kind === "gate") {
      box(world, wood, x, 2.15, z, w, 4.3, d, true);
      box(world, color, x, 2.3, z, 0.87, 3.9, 1.03);
      for (const y of [0.42, 3.8, 4.2])
        box(world, gold, x, y, z, 1.19, 0.25, 1.2, true);
      lantern(x, 4.85, z);
      if (x < 0) {
        box(world, gold, 0, 4.07, z, 5.95, 0.62, 1, true);
        for (let j = -5; j <= 5; j++)
          for (const s of sides)
            ball(bulbs, light, j * 0.48, 4.04, z + s * 0.52, 0.085);
        star(world, 0, 5.28, z, 1.42, gold);
        for (const s of sides) star(bulbs, 0, 5.28, z + s * 0.33, 0.79, light);
      }
      continue;
    }
    if (b.kind === "fish") {
      box(world, color, x, 0.56, z, w, 1.12, d, true);
      box(world, "#84ffe4", x, 1.08, z, 4.13, 0.19, 4.13, true);
      box(world, "#0084ba", x, 1.19, z, 3.8, 0.07, 3.8);
      tube(world, "#318fa9", x, 1.79, z, 0.48, 1.22, 0.31);
      ball(world, color, x, 2.68, z, 1.23, 0.84, 0.71).rotation.z = 0.22;
      ball(world, "#66f8de", x, 2.43, z, 1.12, 0.6, 0.74);
      for (const s of sides) {
        ball(
          world,
          color,
          x - 1.3,
          2.42 + s * 0.38,
          z,
          0.28,
          0.65,
          0.26,
        ).rotation.z = s * 0.56;
        ball(world, ivory, x + 0.55, 2.9, z + s * 0.59, 0.25);
        ball(world, navy, x + 0.6, 2.91, z + s * 0.77, 0.125);
        ball(
          world,
          "#0d99ad",
          x - 0.28,
          2.55,
          z + s * 0.7,
          0.43,
          0.2,
          0.1,
        ).rotation.z = 0.39;
        for (let i = 0; i < 8; i++)
          ball(
            bulbs,
            "#8ff6ff",
            x + s * (0.1 + 0.19 * i),
            1.35 + Math.sin(i * 0.44) * 0.67,
            z + 1,
            0.085,
          );
      }
      tube(world, "#51efd9", x, 3.49, z, 0.36, 0.78, 0, 4);
      for (let i = 0; i < 3; i++)
        ball(
          bulbs,
          "#93ffef",
          x + 1.23 + i * 0.18,
          3.2 + i * 0.45,
          z,
          0.17 - i * 0.03,
        );
      continue;
    }
    if (b.kind === "tent") {
      box(world, color, x, 1.6, z, w, 3.2, d, true);
      for (let j = -3; j <= 3; j++)
        box(world, ivory, x + j * 0.83, 1.6, z, 0.34, 3.16, d + 0.05);
      for (const s of sides) {
        box(world, navy, x, 1.12, z + s * 2.56, 2, 2.24, 0.1, true);
        for (const t of sides)
          ball(
            world,
            color,
            x + t * 0.95,
            1.23,
            z + s * 2.65,
            0.41,
            1.63,
            0.18,
          ).rotation.z = -t * 0.32;
      }
      roof(x, z, 3.94, 3.24, 2.6, color, 16);
      continue;
    }
    const g = new T.Group();
    world.add(g);
    g.position.set(x, 0, z);
    const a = Math.max(w, d),
      broad = Math.min(w, d);
    if (w < d) g.rotation.y = Math.PI / 2;
    box(g, winter ? "#45527d" : wood, 0, 1.28, 0, a, 2.56, broad, true);
    for (const s of sides) {
      box(g, "#502541", 0, 1.72, (s * broad) / 2, a - 0.18, 1.32, 0.08);
      box(g, gold, 0, 1.08, (s * broad) / 2, a + 0.13, 0.12, 0.33, true);
      box(g, color, 0, 0.58, (s * broad) / 2, a - 0.25, 0.7, 0.08);
      for (let j = 0; j < 7; j++) {
        const u = ((j - 3) * (a - 0.45)) / 7;
        box(
          g,
          j % 2 ? "#ffcd79" : "#e8925d",
          u,
          1.44,
          (s * broad) / 2,
          0.27,
          j % 3 === 0 ? 0.53 : 0.35,
          0.24,
        );
        ball(g, j % 2 ? color : "#fd7457", u, 1.84, (s * broad) / 2, 0.13);
      }
      for (const t of sides)
        box(
          g,
          "#ae5d43",
          s * (a / 2 - 0.08),
          1.25,
          (t * broad) / 2,
          0.16,
          2.54,
          0.18,
        );
    }
    for (let j = 0; j < 11; j++) {
      const u = ((j - 5) * (a + 0.48)) / 11;
      const c = winter ? "#e9faff" : j % 2 ? ivory : color;
      for (const s of sides) {
        box(
          g,
          c,
          u,
          2.85,
          s * broad * 0.29,
          (a + 0.5) / 11,
          0.14,
          broad * 0.65,
        ).rotation.x = s * 0.38;
        ball(g, c, u, 2.49, s * (broad / 2 + 0.24), (a + 0.5) / 21, 0.22, 0.11);
      }
    }
    // Lacquered signboards and a repeated lozenge print on the cloth valance.
    for (const s of sides) {
      box(g, color, (s * a) / 2, 1.42, 0, 0.06, 1.18, broad * 0.65, true);
      for (let row = -1; row <= 1; row++)
        box(
          g,
          ivory,
          s * (a / 2 + 0.047),
          1.42,
          row * 0.43,
          0.05,
          0.22,
          0.22,
        ).rotation.x = 0.785;
      for (let i = -2; i <= 2; i++)
        box(
          g,
          ivory,
          (i * a) / 5,
          0.57,
          s * (broad / 2 + 0.05),
          0.195,
          0.195,
          0.04,
        ).rotation.z = 0.785;
    }
    box(g, winter ? "#c9eeff" : gold, 0, 3.14, 0, a + 0.55, 0.16, 0.17, true);
    for (const s of sides)
      lantern(x + s * (w / 2 - 0.36), 2.02, z + d / 2 + 0.23);
  }
  // Boardwalk rails and lamp garlands. All posts outside the playable footprint.
  for (let i = 0; i < 4; i++) {
    const g = new T.Group();
    world.add(g);
    g.rotation.y = (i * Math.PI) / 2;
    const span = i % 2 ? depth : width,
      z = i % 2 ? width : depth;
    for (const y of [0.42, 1.03])
      box(g, wood, 0, y, z + 0.12, span * 2, 0.17, 0.22);
    for (let j = -span; j <= span; j += 2) {
      box(g, wood, j, 0.7, z + 0.16, 0.23, 1.4, 0.28);
      ball(g, gold, j, 1.44, z + 0.16, 0.17);
      if ((j + span) % 6 === 0) {
        tube(g, wood, j, 2.9, z + 5.4, 0.11, 5.8);
        const pos = new T.Vector3(j, 5.7, z + 5.4).applyEuler(g.rotation);
        lantern(pos.x, 5.45, pos.z);
      }
    }
    if (winter) {
      // Snow-capped mountains and small sailboats beyond the harbor railing.
      for (let j = -16; j <= 16; j += 8) {
        const h = 7 + 3 * Math.sin(j + i);
        tube(g, "#42699a", j, h / 2, z + 17, 7, h, 0, 6);
        tube(g, "#f1ffff", j, h * 0.86, z + 17, 2, h * 0.29, 0, 6);
        tube(g, "#a75348", j, -0.05, z + 6, 1.9, 0.86, 2.45, 8).scale.z = 0.8;
        tube(g, wood, j, 2.8, z + 6, 0.067, 5.6);
        tube(
          g,
          j % 16 ? ivory : "#65b9dc",
          j + 0.6,
          3,
          z + 6,
          1.01,
          4.5,
          0,
          3,
        ).rotation.z = 0.22;
      }
      continue;
    }
    for (let j = -24; j <= 24; j += 2) {
      const h = 4 + 2 * Math.cos(j * 11 + i) + Math.sin(j * 3);
      tube(g, "#251e48", j, h / 2, z + 5, h * 0.48, h * 1.6, 0, 8);
      tube(g, "#373366", j + 1, h * 0.7, z + 8, h * 0.6, h * 2.3, 0, 8);
    }
  }
  for (const z of winter ? [-12, 1, 10] : [-11, 0, 10]) {
    for (let i = 0; i < 36; i++) {
      const x = i - 18,
        h = 5.35 + 0.76 * Math.cos((x * Math.PI) / 9);
      const y = 5.35 + 0.76 * Math.cos(((x + 1) * Math.PI) / 9);
      box(world, navy, x + 0.5, (h + y) / 2, z, 1.06, 0.04, 0.04).rotation.z =
        Math.atan(y - h);
      if (i % 3 === 0) lantern(x, h - 0.32, z);
      else
        tube(flags, i % 2 ? gold : rose, x, h - 0.24, z, 0.01, 0.52, 0.33, 3);
    }
  }
  const stars = Array.from(
    { length: 190 },
    (_, i) =>
      new T.Vector3(
        Math.cos(i * 2.4) * 47,
        7 + ((i * 37) % 29),
        Math.sin(i * 2.4) * 47,
      ),
  );
  scene.add(
    new T.Points(
      new T.BufferGeometry().setFromPoints(stars),
      new T.PointsMaterial({ color: ivory, size: 0.14 }),
    ),
  );
  // Painted paving, pooled lantern light and baked occlusion, all in one floor texture.
  const floor = texture(2048, (c) => {
    c.scale(2048 / 36, 2048 / 32);
    c.translate(width, depth);
    c.fillStyle = winter ? "#819ab8" : "#755f79";
    c.fillRect(-18, -16, 36, 32);
    for (let row = 0; row < 64; row++)
      for (let j = -1; j < 36; j++) {
        const x = j - 18 + (row % 2) * 0.5,
          z = row * 0.5 - 16;
        c.fillStyle = (
          winter
            ? ["#abc9da", "#a1c0d8", "#b4cfe4", "#bdd7e5", "#9fbed2"]
            : ["#a78185", "#a98184", "#ab858e", "#ae8888", "#997987"]
        )[Math.abs(row * 31 + j * 17 + row * j) % 5];
        c.beginPath();
        c.roundRect(x + 0.012, z + 0.012, 0.975, 0.475, 0.06);
        c.fill();
      }
    c.strokeStyle = "#ffdd9b88";
    c.lineWidth = 0.09;
    for (const r of [3.9, 4.14, 5.02]) {
      c.beginPath();
      c.arc(0, winter ? -5 : 0, r, 0, tau);
      c.stroke();
    }
    for (const b of blocks) {
      for (let i = 1; i <= 16; i++) {
        c.fillStyle = "#210f3611";
        c.beginPath();
        c.roundRect(
          b.x - b.w / 2 - i * 0.055 + 0.2,
          b.z - b.d / 2 - i * 0.055 - 0.18,
          b.w + i * 0.11,
          b.d + i * 0.11,
          0.18 + i * 0.06,
        );
        c.fill();
      }
    }
    for (const p of lamps) {
      const grad = c.createRadialGradient(p.x, p.z, 0, p.x, p.z, 3.25);
      grad.addColorStop(0, "#ffb5539c");
      grad.addColorStop(1, "#ff984000");
      c.fillStyle = grad;
      c.fillRect(p.x - 3.25, p.z - 3.25, 6.5, 6.5);
    }
  });
  const ground = new T.Mesh(
    new T.PlaneGeometry(36, 32),
    new T.MeshBasicMaterial({ map: floor }),
  );
  ground.rotation.x = -Math.PI / 2;
  // Group the scenery into cells so each frustum rejects off-screen stalls.
  const scenery: T.LOD[] = [];
  function cells(root: T.Group, bright = false) {
    const groups = new Map<string, T.Group>();
    root.updateMatrixWorld();
    const pieces: T.Mesh[] = [];
    root.traverse((o) => {
      if (o instanceof T.Mesh) pieces.push(o);
    });
    for (const m of pieces) {
      const p = m.getWorldPosition(new T.Vector3());
      const key = Math.floor(p.x / 9) + "," + Math.floor(p.z / 9);
      let g = groups.get(key);
      if (!g) {
        g = new T.Group();
        g.position.set(
          Math.floor(p.x / 9) * 9 + 4.5,
          2,
          Math.floor(p.z / 9) * 9 + 4.5,
        );
      }
      groups.set(key, g);
      g.attach(m);
    }
    for (const g of groups.values()) {
      const lod = new T.LOD();
      lod.position.copy(g.position);
      g.position.set(0, 0, 0);
      const far = new T.Group();
      for (const m of g.children) {
        if (!(m instanceof T.Mesh)) continue;
        const copy = new T.Mesh(m.geometry, m.material);
        copy.position.copy(m.position);
        copy.quaternion.copy(m.quaternion);
        copy.scale.copy(m.scale);
        copy.userData.tint = m.userData.tint;
        far.add(copy);
      }
      lod.addLevel(batch(g, bright, true), 0);
      lod.addLevel(batch(far, bright, true, true), 14, 0.08);
      scenery.push(lod);
      scene.add(lod);
    }
  }
  cells(world);
  cells(bulbs, true);
  const grass = new T.Mesh(
    new T.PlaneGeometry(100, 100),
    new T.MeshBasicMaterial({ color: winter ? "#245680" : "#3b395b" }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.04;
  scene.add(grass, ground, batch(flags));
  const wheel = new T.LOD();
  if (!winter) {
    const farRide = ride.clone();
    farRide.traverse((m) => {
      if (m instanceof T.Mesh) m.userData.tint = new T.Color(m.userData.tint);
    });
    wheel.addLevel(batch(ride), 0);
    wheel.addLevel(batch(farRide, false, false, true), 16, 0.1);
    scene.add(wheel, batch(lights, true));
  }
  const cloth = flags.children[0] as T.Mesh<
    T.BufferGeometry,
    T.MeshLambertMaterial
  >;
  const clock = { value: 0 };
  cloth.material = cloth.material.clone();
  cloth.material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock;
    shader.vertexShader =
      "uniform float windTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 float height=5.35+.76*cos(position.x*3.14159/9.0);
 transformed.z+=max(0.,height-position.y)*.45*sin(windTime*3.+position.x*1.35);`,
      );
  };
  // Light halos fade into the sky without casting per-camera shadow maps.
  const halo = texture(64, (c) => {
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "#ffd989");
    grad.addColorStop(0.28, "#ff8b414d");
    grad.addColorStop(1, "#ff772200");
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
  });
  scene.add(
    new T.Points(
      new T.BufferGeometry().setFromPoints(lamps),
      new T.PointsMaterial({
        map: halo,
        size: 2.5,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  return (t: number, quality: number) => {
    for (const lod of scenery) lod.levels[1].distance = quality * 14;
    if (!winter) wheel.levels[1].distance = quality * 16;
    clock.value = t;
    wheel.rotation.y = lights.rotation.y = t * 0.27;
  };
}
