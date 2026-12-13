import * as T from "three";
import {
  clamp,
  delta,
  recovery,
  diveTime,
  teams,
  type Body,
} from "../../shared/fair.ts";
import { texture, type Kit } from "./models.ts";
const cream = "#fff2ca",
  ink = "#21192d";
export function plush(index: number, k: Kit) {
  const { ball, tube, box, batch } = k;
  const group = new T.Group(),
    pivot = new T.Group(),
    torso = new T.Group(),
    tail = new T.Group();
  const fox = index === 0,
    coat = fox ? "#ff6717" : "#56536c",
    dark = fox ? "#70302b" : ink;
  const team = teams[index];
  const limbs: T.Group[] = [];
  group.add(pivot);
  pivot.position.y = 0.64;
  // Local forward is -Z. Separate pivots retain the gait and scarf motion.
  ball(torso, coat, 0, 0, 0, 0.37, 0.45, 0.32);
  ball(torso, cream, 0, -0.015, -0.17, 0.285, 0.36, 0.19);
  ball(torso, coat, 0, 0.57, 0, 0.51, 0.45, 0.443);
  ball(torso, cream, 0, 0.445, -0.165, 0.485, 0.295, 0.33);
  for (const s of [-1, 1]) {
    if (fox) {
      tube(torso, ink, s * 0.32, 0.967, 0, 0.19, 0.52, 0.025, 5).rotation.z =
        -s * 0.32;
      tube(torso, coat, s * 0.31, 0.91, 0, 0.212, 0.43, 0.06, 5).rotation.z =
        -s * 0.32;
      ball(
        torso,
        "#ffb798",
        s * 0.33,
        0.968,
        -0.101,
        0.086,
        0.173,
        0.06,
      ).rotation.z = -s * 0.32;
    } else {
      ball(torso, ink, s * 0.37, 0.897, 0.018, 0.155, 0.166, 0.11);
      ball(torso, "#de9d96", s * 0.37, 0.9, -0.045, 0.095, 0.105, 0.065);
      ball(torso, ink, s * 0.243, 0.59, -0.34, 0.148, 0.346, 0.113).rotation.z =
        -s * 0.3;
    }
    ball(torso, ink, s * 0.227, 0.55, -0.444, 0.065, 0.09, 0.052);
    ball(torso, "#ffffff", s * 0.214, 0.581, -0.486, 0.02);
    ball(torso, "#ff9782", s * 0.326, 0.422, -0.395, 0.064, 0.036, 0.03);
    for (const leg of [true, false]) {
      const limb = new T.Group();
      limb.position.set(s * (leg ? 0.165 : 0.342), leg ? -0.215 : 0.117, 0);
      ball(limb, leg ? dark : coat, 0, -0.132, 0, 0.112, 0.187, 0.117);
      ball(limb, dark, 0, -0.264, -0.046, 0.125, 0.11, 0.15);
      batch(limb);
      limbs.push(limb);
      pivot.add(limb);
    }
  }
  if (!fox) ball(torso, cream, 0, 0.59, 0.368, 0.11, 0.41, 0.09);
  // Blanket stitches follow the curve of the stuffed head.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const a = (j - 3) * 0.214;
      const stitch = box(
        torso,
        fox ? "#ffc376" : "#bdaebd",
        side * 0.296,
        0.57 + 0.365 * Math.sin(a),
        0.366 * Math.cos(a),
        0.06,
        0.016,
        0.018,
      );
      stitch.rotation.y = side * 0.51;
      stitch.rotation.x = -a;
    }
  }
  ball(torso, cream, 0, 0.425, -0.445, 0.164, 0.124, 0.129);
  ball(torso, ink, 0, 0.46, -0.57, 0.087, 0.064, 0.053);
  tube(torso, team.color, 0, 0.248, 0, 0.428, 0.21, 0.427, 20);
  box(torso, team.color, 0, 0.014, 0.316, 0.48, 0.41, 0.117, true);
  for (let j = -3; j <= 3; j++)
    box(
      torso,
      cream,
      j * 0.084,
      0.264,
      0.337 - Math.abs(j) * 0.021,
      0.04,
      0.019,
      0.17,
    );
  pivot.add(batch(torso));
  tail.position.set(0, -0.14, 0.229);
  ball(tail, coat, 0, 0, fox ? 0.39 : 0.18, 0.166, 0.17, fox ? 0.436 : 0.23);
  if (fox) ball(tail, cream, 0, 0, 0.72, 0.167, 0.167, 0.254);
  pivot.add(batch(tail));
  const scarf = new T.Group();
  scarf.position.set(-0.3, 0.25, 0.185);
  box(scarf, team.color, 0, 0, 0.22, 0.168, 0.044, 0.51, true);
  box(scarf, cream, 0, 0, 0.395, 0.174, 0.046, 0.039);
  pivot.add(batch(scarf));
  const emblem = texture(128, (c) => {
    c.fillStyle = team.color;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#171331";
    c.font = "bold 99px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(team.mark, 64, 68);
    c.strokeStyle = "#351e50";
    c.lineWidth = 2;
    c.setLineDash([6, 5]);
    c.beginPath();
    c.arc(64, 64, 59, 0, Math.PI * 2);
    c.stroke();
  });
  const badge = new T.Mesh(
    new T.CircleGeometry(0.217, 20),
    new T.MeshBasicMaterial({ map: emblem }),
  );
  badge.position.set(0, 0.59, 0.469);
  pivot.add(badge);
  if (!fox) {
    const patch = new T.Mesh(
      new T.RingGeometry(0.211, 0.244, 20),
      new T.MeshBasicMaterial({ color: ink }),
    );
    patch.position.copy(badge.position);
    pivot.add(patch);
  } else badge.visible = false;
  const shadow = texture(64, (c) => {
    const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0, "#1d0b32ee");
    grad.addColorStop(0.52, "#1d0b3290");
    grad.addColorStop(1, "#1d0b3200");
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
  });
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.7, 1.32),
    new T.MeshBasicMaterial({
      map: shadow,
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.012;
  group.add(contact);
  const dust = new T.Group();
  for (let i = 0; i < 5; i++)
    ball(
      dust,
      "#f3bf97",
      Math.sin(i * 4) * 0.36,
      i * 0.048,
      0.34 + i * 0.124,
      0.118 - i * 0.016,
    );
  group.add(batch(dust));
  let cycle = 0,
    turn = 0,
    last = 0;
  function animate(p: Body, t: number, dt: number) {
    const speed = p.speed / 5;
    const a = p.dive > recovery ? 1 - (p.dive - recovery) / diveTime : 1;
    const dive =
      p.dive > 0 ? Math.min(1, a * 4, Math.max(0, p.dive / 0.49)) : 0;
    const hop = p.dive > recovery ? Math.sin(a * Math.PI) : 0;
    turn +=
      (clamp(delta(p.yaw, last) / Math.max(0.001, dt), -4, 4) - turn) *
      Math.min(1, dt * 11);
    last = p.yaw;
    cycle += dt * (speed * 15 + 1);
    const stride = Math.sin(cycle) * speed;
    group.position.set(p.x, 0, p.z);
    group.rotation.y = -p.yaw;
    pivot.position.y =
      0.63 +
      0.071 * Math.abs(stride) +
      0.017 * Math.sin(t * 4) -
      0.29 * dive +
      0.49 * hop;
    pivot.rotation.set(
      -speed * 0.13 - dive * 1.41,
      0,
      -turn * 0.062 + stride * 0.052,
    );
    limbs.forEach((limb, i) => {
      const leg = i % 2 === 0;
      limb.rotation.x =
        stride * (i < 2 ? 1 : -1) * (leg ? 0.86 : -0.68) +
        (leg ? 0 : dive * 2.88);
      limb.rotation.z = leg ? 0 : (i < 2 ? -1 : 1) * (0.21 + dive * 0.23);
    });
    tail.rotation.set(
      -0.42 + 0.18 * Math.cos(cycle * 2),
      (fox ? 0.77 : 0) + 0.33 * Math.sin(cycle) + turn * 0.1,
      0,
    );
    scarf.rotation.set(
      0.55 - 0.48 * speed + 0.19 * Math.cos(cycle * 2),
      -0.4 + turn * 0.12,
      0.3,
    );
    dust.visible =
      (Math.abs(turn) > 1.65 && speed > 0.23) ||
      (p.dive > 0.65 && p.dive < recovery);
    dust.scale.setScalar(0.85 + 0.28 * Math.sin(cycle * 2));
  }
  return { group, animate };
}
