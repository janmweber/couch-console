// Ein Boxer aus einer vorhandenen Couch-Console-Figur: schwebender Rumpf mit Kopf, freie Handschuhe.
// Alle Animationen werden prozedural aus den Zeitstempeln der Server-Ansicht berechnet (kein eigener Spielzustand).
import * as T from "three";
import { kit } from "../hunt/models.ts";
import { candidate } from "../studio/Cast.ts";
import type { BoxEvent, FighterView, Outcome, Phase } from "../../shared/boxing.ts";

export const SCALE = 0.8; // Figur ≈ 1,7 m Kopfhöhe
export const GAP = 1.45; // Abstand der beiden Boxer (Mitte zu Mitte)
export const HEAD_Y = 2.112 * SCALE;

const sides = { left: 1, right: -1 } as const; // linke Hand liegt lokal bei +x
const rest = {
  idle: (s: number) => new T.Vector3(0.3 * s, 1.3, 0.42),
  guard: (s: number) => new T.Vector3(0.16 * s, 1.62, 0.56),
};
const ease = {
  out: (u: number) => 1 - (1 - u) ** 3,
  inOut: (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
  in: (u: number) => u * u,
};
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

// Gedämpfte Feder für Kopf- und Handschuh-Reaktionen.
class Spring {
  readonly x = new T.Vector3();
  readonly v = new T.Vector3();
  readonly k: number;
  readonly d: number;
  constructor(k: number, d: number) {
    this.k = k;
    this.d = d;
  }
  kick(dir: T.Vector3) {
    this.v.add(dir);
  }
  step(dt: number) {
    const a = this.x.clone().multiplyScalar(-this.k).addScaledVector(this.v, -this.d);
    this.v.addScaledVector(a, dt);
    this.x.addScaledVector(this.v, dt);
  }
}

let shadowTexture: T.CanvasTexture | undefined;
let shadowUsers = 0;
function shadowMap() {
  if (!shadowTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    r.addColorStop(0, "rgba(0,0,0,0.55)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    shadowTexture = new T.CanvasTexture(c);
  }
  shadowUsers++;
  return shadowTexture;
}

export function boxer(character: number, gloveColor: string) {
  const k = kit();
  const rig = new T.Group(); // Ecke und Blickrichtung (+z lokal = zum Gegner)
  const sway = new T.Group(); // Lean, Ducken, Fallen
  const figure = candidate(k, character, 0, true);
  for (const arm of figure.arms) arm.visible = false;
  // Boxerhose mit Gürtel in Spielerfarbe.
  const trunks = new T.Group();
  k.tube(trunks, gloveColor, 0, 1.0, 0, 0.31, 0.24, 0.39, 24);
  k.tube(trunks, "#fff3d6", 0, 1.13, 0, 0.395, 0.05, 0.4, 24);
  k.batch(trunks);
  figure.body.add(trunks);
  const scaled = new T.Group();
  scaled.scale.setScalar(SCALE);
  scaled.add(figure.root);
  sway.add(scaled);
  rig.add(sway);
  figure.head.position.y = 2.112;

  // Eigene Materialien des Kits: dürfen pro Boxer transparent werden (Geisterbild in der eigenen Kachel).
  const bodyMaterials = new Set<T.Material>();
  figure.root.traverse((o) => {
    if (o instanceof T.Mesh) bodyMaterials.add(o.material as T.Material);
  });
  for (const m of bodyMaterials) m.transparent = true; // Opazität ist dann nur ein Uniform
  // Tiefen-Vorpass für das Geisterbild: schreibt nur die vorderste Fläche in den Tiefenpuffer (nach allen
  // deckenden Objekten), damit der halbtransparente Körper als eine Schicht erscheint statt Ohren und
  // Gesicht von hinten übereinander zu stapeln.
  const depthOnly = new T.MeshBasicMaterial({ colorWrite: false, transparent: true });
  const twins: T.Mesh[] = [];
  const meshes: T.Mesh[] = [];
  figure.root.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const twin = new T.Mesh(mesh.geometry, depthOnly);
    twin.renderOrder = 1;
    twin.visible = false;
    mesh.add(twin);
    twins.push(twin);
  }

  // Handschuhe: deckend, eigenes Material in Spielerfarbe mit leichtem Leuchten.
  const gloveMaterial = new T.MeshLambertMaterial({
    color: gloveColor,
    emissive: new T.Color(gloveColor).multiplyScalar(0.22),
  });
  const cuffMaterial = new T.MeshLambertMaterial({ color: "#fff8ec" });
  const sphere = new T.SphereGeometry(1, 18, 12);
  const cuff = new T.CylinderGeometry(0.105, 0.115, 0.12, 14);
  cuff.rotateX(Math.PI / 2);
  const gloves = (["left", "right"] as const).map((hand) => {
    const g = new T.Group();
    const fist = new T.Mesh(sphere, gloveMaterial);
    fist.scale.set(0.176, 0.16, 0.208);
    const thumb = new T.Mesh(sphere, gloveMaterial);
    thumb.scale.set(0.07, 0.07, 0.09);
    thumb.position.set(-sides[hand] * 0.13, 0.03, 0.04);
    const band = new T.Mesh(cuff, cuffMaterial);
    band.position.z = -0.2;
    g.add(fist, thumb, band);
    g.position.copy(rest.idle(sides[hand]));
    rig.add(g);
    return { hand, group: g, spring: new Spring(220, 16) };
  });

  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.3, 1.3),
    new T.MeshBasicMaterial({ map: shadowMap(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  rig.add(shadow);

  const head = new Spring(180, 14); // Kopf-Feder (k = 180, d = 14)
  const body = new Spring(90, 12);
  let leanX = 0,
    squintUntil = 0,
    koAt = -1,
    pose = 0; // 0 = Idle, 1 = Deckung (weich überblendet)
  const tmp = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();

  // Zielpunkt beim Gegner (in der neutralen Position, Ausweichen lässt den Schlag ins Leere gehen).
  function target(zone: "head" | "body", s: number) {
    return zone === "head"
      ? new T.Vector3(0.06 * s, HEAD_Y - 0.02, GAP - 0.48)
      : new T.Vector3(0.1 * s, 1.08, GAP - 0.34);
  }

  return {
    rig,
    // Halbtransparent in der eigenen Kachel; Handschuhe bleiben deckend.
    ghost(on: boolean) {
      for (const m of bodyMaterials) {
        m.opacity = on ? 0.35 : 1;
        m.depthWrite = !on;
      }
      // Reihenfolge: deckende Szene → andere Boxer (0) → Tiefen-Vorpass (1) → Geisterbild (2).
      for (const t of twins) t.visible = on;
      for (const m of meshes) m.renderOrder = on ? 2 : 0;
      shadow.visible = !on;
    },
    // Einmal pro neuem Kampfereignis aufgerufen; `self` = Ecke dieses Boxers.
    react(e: BoxEvent, self: 0 | 1, wall: number) {
      if (e.kind === "ko" && e.corner === self) koAt = e.at;
      if (e.corner !== self) return;
      const lateral = e.punch === "hook" ? (e.hand === "left" ? 1 : -1) : 0;
      if (e.kind === "hit") {
        const power = (e.punch === "upper" ? 2.6 : e.punch === "hook" ? 2.2 : 1.5) * (e.graze ? 0.5 : 1);
        if (e.zone === "head") {
          head.kick(tmp.set(lateral * power * 0.8, e.punch === "upper" ? power * 0.6 : 0, -power));
          squintUntil = wall + 320;
        } else body.kick(tmp.set(0, -0.4, -power * 0.7));
      } else if (e.kind === "block") {
        for (const g of gloves) g.spring.kick(tmp.set(0, 0.2, -1.6));
        body.kick(tmp.set(0, 0, -0.5));
      }
    },
    update(
      f: FighterView,
      ctx: {
        tv: number; // geschätzte Kampfuhr
        wall: number; // performance.now()
        dt: number;
        phase: Phase;
        outcome?: Outcome;
        self: 0 | 1;
      },
    ) {
      const { tv, wall, dt } = ctx;
      const seconds = wall / 1000;
      const won = ctx.outcome?.winner === ctx.self;
      const lost = ctx.outcome?.winner !== undefined && !won;
      const ending = ctx.phase === "result" || ctx.phase === "finished";
      // Lean: ±0,45 m und Rollen ±14°, Übergang ≈ 90 ms.
      const leanTarget = -f.lean * 0.45;
      leanX += (leanTarget - leanX) * (1 - Math.exp(-dt / 0.03));
      head.step(dt);
      body.step(dt);
      for (const g of gloves) g.spring.step(dt);
      const guarding = f.guard && f.lean === 0 && !(f.action && tv < f.action.end);
      pose += ((guarding ? 1 : 0) - pose) * (1 - Math.exp(-dt / 0.05));
      const stunned = f.stun > tv;
      const freq = f.tired ? 1.2 : 1.8;
      const bob = 0.028 * Math.sin(seconds * Math.PI * 2 * freq);
      sway.position.set(leanX, bob + body.x.y, body.x.z);
      sway.rotation.set(
        pose * 0.14,
        0,
        (leanX / 0.45) * -0.24 + (stunned ? 0.07 * Math.sin(seconds * 26) : 0),
      );
      // Rumpfdrehung beim Schlagen.
      const act = f.action && tv >= f.action.start && tv < f.action.end ? f.action : undefined;
      let twist = 0;
      if (act) {
        const s = sides[act.hand];
        const wind = clamp01((tv - act.start) / (act.impact - act.start));
        const back = clamp01((tv - act.impact) / Math.max(1, act.end - act.impact));
        const amount = act.kind === "hook" ? 0.44 : 0.21; // 25° bzw. 12°
        twist = tv < act.impact ? (wind < 0.6 ? -s * 0.21 * ease.out(wind / 0.6) : s * amount * ease.in((wind - 0.6) / 0.4)) : s * amount * (1 - ease.inOut(back));
        if (act.kind === "upper" && tv < act.impact) sway.position.y += -0.08 * Math.sin(Math.PI * wind);
      }
      sway.rotation.y = twist;
      // Kopf: Feder-Reaktion, bei Deckung eingezogen, bei Niederlage hängend.
      figure.head.position.set(head.x.x / SCALE, 2.112 - pose * 0.06 + head.x.y / SCALE, head.x.z / SCALE);
      figure.head.rotation.set(
        -head.x.z * 1.6 + (ending && lost ? 0.45 : 0) + pose * 0.12,
        0.05 * Math.sin(seconds * 0.9),
        -head.x.x * 1.4,
      );
      figure.gaze.scale.y = wall < squintUntil || koAt >= 0 || seconds % 4.4 > 4.28 ? 0.15 : 1;

      // Handschuhe.
      for (const g of gloves) {
        const s = sides[g.hand];
        const base = a.copy(rest.idle(s)).lerp(rest.guard(s), pose);
        if (f.tired) base.y -= 0.08;
        base.y += bob * 0.6 + 0.012 * Math.sin(seconds * 3.1 + s);
        base.x += 0.015 * Math.cos(seconds * 2.3 + s);
        let p = base;
        if (act && act.hand === g.hand) p = punchPath(act, base, s, tv);
        if (ending && won) {
          // Sieg: Handschuhe hoch.
          p = b.set(0.34 * s, 2.25 + 0.06 * Math.sin(seconds * 9 + s), 0.1);
        }
        g.group.position.copy(p).add(g.spring.x);
        g.group.rotation.set(0, 0, 0);
        if (act && act.hand === g.hand && act.kind === "hook" && tv < act.end)
          g.group.rotation.z = s * 0.9;
      }
      if (ending && won) sway.position.y += Math.abs(Math.sin(seconds * 5)) * 0.12;
      // K. o.: nach hinten kippen (600 ms) und liegen bleiben.
      if (koAt >= 0 && lost) {
        const u = clamp01((tv - koAt) / 600);
        sway.rotation.x = -1.35 * ease.in(u);
        sway.position.y = -0.55 * ease.in(u);
        sway.position.z = -0.5 * u;
      }
    },
    resetKo() {
      koAt = -1;
    },
    dispose() {
      depthOnly.dispose();
      gloveMaterial.dispose();
      cuffMaterial.dispose();
      sphere.dispose();
      cuff.dispose();
      shadow.geometry.dispose();
      (shadow.material as T.Material).dispose();
      if (--shadowUsers === 0) {
        shadowTexture?.dispose();
        shadowTexture = undefined;
      }
      k.dispose();
    },
  };

  // Telegraph (zurückziehen) → Stoß zum Ziel (mit 8 % Überschwingen) → zurück in die Grundhaltung.
  function punchPath(
    act: NonNullable<FighterView["action"]>,
    base: T.Vector3,
    s: number,
    tv: number,
  ) {
    const goal = target(act.zone, s);
    const pulled = c.copy(base).add(tmp.set(0.03 * s, 0.03, -0.15));
    if (act.kind === "upper") pulled.y -= 0.2;
    if (tv < act.impact) {
      const u = clamp01((tv - act.start) / Math.max(1, act.impact - act.start));
      if (u < 0.6) return b.copy(base).lerp(pulled, ease.out(u / 0.6));
      const v = ease.in((u - 0.6) / 0.4);
      if (act.kind === "jab") return b.copy(pulled).lerp(goal, v);
      // Haken: Bogen von außen. Uppercut: von unten steil nach oben.
      const control =
        act.kind === "hook"
          ? tmp.set(s * 0.6, (pulled.y + goal.y) / 2, (pulled.z + goal.z) / 2)
          : tmp.set(goal.x, pulled.y - 0.25, goal.z - 0.1);
      return b
        .copy(pulled)
        .multiplyScalar((1 - v) ** 2)
        .addScaledVector(control, 2 * (1 - v) * v)
        .addScaledVector(goal, v * v);
    }
    const w = clamp01((tv - act.impact) / Math.max(1, act.end - act.impact));
    if (w < 0.15) {
      const over = Math.sin((w / 0.15) * Math.PI) * 0.08;
      return b.copy(goal).add(tmp.copy(goal).sub(pulled).normalize().multiplyScalar(over));
    }
    return b.copy(goal).lerp(base, ease.inOut((w - 0.15) / 0.85));
  }
}
export type Boxer = ReturnType<typeof boxer>;
