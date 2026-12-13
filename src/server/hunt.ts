import { randomUUID } from "node:crypto";
import {
  clear,
  delta,
  direction,
  diveTime,
  move,
  recovery,
  sees,
  type Arena,
  type Body,
  type HuntView,
} from "../shared/fair.ts";

type Stick = { x: number; z: number; expires: number };
export class Hunt {
  readonly id = randomUUID();
  phase: HuntView["phase"] = "brief";
  arena: Arena;
  members: HuntView["members"];
  bodies: Body[] = [];
  private controls = new Map<number, Stick>();
  private time = 0;
  private caught?: number;
  private notify: () => void;
  constructor(
    players: HuntView["members"],
    notify: () => void,
    runner = players[0].seat,
    arena: Arena = "market",
  ) {
    this.arena = arena;
    this.notify = notify;
    this.members = players.map(({ seat, name }) => ({ seat, name }));
    this.select(runner);
  }
  select(seat: number) {
    if (this.phase !== "brief") return;
    const i = this.members.findIndex((p) => p.seat === seat);
    if (i < 0) return;
    this.members.push(...this.members.splice(0, i));
    this.bodies = this.members.map(({ seat }, index) => ({
      seat,
      x: [0, 0, -1.7, 1.7, 3.4][index],
      z: index ? 11.7 : 5.7,
      yaw: 0,
      speed: 0,
      dive: 0,
    }));
  }
  begin() {
    if (this.phase !== "brief") return;
    this.phase = "lead";
    const origin = performance.now();
    const timer = setInterval(() => {
      this.advance((performance.now() - origin) / 1000);
      this.notify();
      if (this.phase === "finished") clearInterval(timer);
    }, 40);
    timer.unref();
    this.notify();
  }
  input(seat: number, x: number, z: number, jump: boolean) {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      Math.abs(x) > 1 ||
      Math.abs(z) > 1
    )
      return;
    const p = this.bodies.find((p) => p.seat === seat);
    if (
      !p ||
      !(
        this.phase === "chase" ||
        (this.phase === "lead" && p === this.bodies[0])
      )
    )
      return;
    const scale = Math.max(1, Math.hypot(x, z));
    this.controls.set(seat, {
      x: x / scale,
      z: z / scale,
      expires: this.time + 0.32,
    });
    if (jump === true && p !== this.bodies[0] && !p.dive)
      p.dive = diveTime + recovery;
  }
  // Substeps keep a dive shorter than the collision radius even during a late tick.
  advance(to: number) {
    if (this.phase === "finished" || this.phase === "brief") return;
    while (this.time < Math.min(98, to)) {
      const end = Math.min(to, this.time + 1 / 100, this.time < 8 ? 8 : 98);
      const dt = end - this.time;
      for (const p of this.bodies) {
        const runner = p === this.bodies[0];
        if (!runner && this.time < 8) continue;
        const stick = this.controls.get(p.seat);
        const { x, z } =
          stick && stick.expires > this.time ? stick : { x: 0, z: 0 };
        if (p.dive > 0) {
          if (p.dive > recovery) {
            const dir = direction(p.yaw);
            const distance = 10 * Math.min(dt, p.dive - recovery);
            move(p, dir.x * distance, dir.z * distance, this.arena);
            const fox = this.bodies[0];
            if (
              Math.hypot(fox.x - p.x, fox.z - p.z) < 0.98 &&
              clear(p, fox, 0.1, this.arena)
            ) {
              this.caught = p.seat;
              this.time = end;
              this.phase = "finished";
              return;
            }
          }
          p.speed = 0;
          p.dive = Math.max(0, p.dive - dt);
          continue;
        }
        if (runner) {
          if (x || z)
            p.yaw += delta(Math.atan2(x, -z), p.yaw) * (1 - Math.exp(-22 * dt));
          move(p, x * 4.45 * dt, z * 4.45 * dt, this.arena);
          p.speed = Math.hypot(x, z) * 4.45;
        } else {
          p.yaw += x * dt * 3.35;
          const forward = direction(p.yaw);
          const speed = -z * (z > 0 ? 3 : 5.05);
          const side = x * 1.6;
          move(
            p,
            (forward.x * speed - forward.z * side) * dt,
            (forward.z * speed + forward.x * side) * dt,
            this.arena,
          );
          p.speed = Math.hypot(speed, side);
        }
      }
      this.time = end;
      if (end >= 8) this.phase = "chase";
    }
    if (this.time >= 98) this.phase = "finished";
  }
  view(seat: number): HuntView {
    const [fox, ...hunters] = this.bodies;
    const show =
      (this.phase === "lead" || this.phase === "chase") &&
      hunters.some((h) => sees(h, fox, this.arena));
    const bodies =
      seat === fox.seat
        ? this.bodies
        : seat === 0
          ? show
            ? this.bodies
            : hunters
          : hunters.filter((h) => h.seat === seat);
    return {
      id: this.id,
      arena: this.arena,
      members: this.members,
      phase: this.phase,
      tick: this.time,
      seconds: Math.ceil((this.time < 8 ? 8 : 98) - this.time),
      caught: this.caught,
      bodies,
    };
  }
}
