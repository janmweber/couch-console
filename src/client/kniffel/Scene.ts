import type { SceneLooks } from "../mii/appearance.ts";
import * as T from "three";
import { diceCount, type KniffelView } from "../../shared/kniffel.ts";
import { openRoom } from "../saloon/room.ts";
import { inward, seatDistance, tableTop } from "../tavern/scene/layout.ts";
import type { Pose } from "../tavern/scene/Patrons.ts";
import { cup, diceKit } from "../tavern/scene/Props.ts";
import { glow } from "../tavern/scene/Textures.ts";
import { closeUp, seatColor } from "./util.ts";

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => ((x = clamp01(x)), x * x * (3 - 2 * x));
const dieSize = 0.46;
const trayZ = -0.15;
const railZ = 1.58;
const up = new T.Vector3(0, 1, 0);

// Abschnitte des Wurfs: Würfel in den Becher, schütteln, werfen.
const grabbed = 0.14;
const thrown = 0.46;

// Fester Zufall je Wurf und Würfel, damit ein Wiederaufbau der Szene dieselbe Lage zeigt.
function noise(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export type SceneInput = { game: KniffelView; at: number };

// `read` liefert die Host-Ansicht; die Szene hält nur Bewegungen, keinen Spielzustand.
export function mount(
  canvas: HTMLCanvasElement,
  read: () => SceneInput,
  plates: Map<number, HTMLElement>,
  panel: number,
  avatars: SceneLooks,
) {
  const first = read().game;
  const room = openRoom(canvas, {
    name: "kniffel",
    avatars,
    seats: first.seats.map((s) => ({ ...s, color: seatColor(first, s.seat) })),
    plates,
    panel,
  });
  const { scene, guests } = room;
  room.light(3.6);

  // Würfelteller: Filz mit Holzrand.
  const felt = new T.Mesh(
    new T.CylinderGeometry(1.24, 1.24, 0.03, 48),
    new T.MeshLambertMaterial({ color: "#2f6b46", emissive: "#0c2415" }),
  );
  felt.position.set(0, tableTop + 0.01, trayZ);
  const rim = new T.Mesh(new T.TorusGeometry(1.26, 0.07, 10, 64), new T.MeshLambertMaterial({ color: "#8a5529" }));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, tableTop + 0.04, trayZ);
  scene.add(felt, rim);

  // Ablage: Holzleiste mit fünf Mulden und je einem Lichtfleck in Spielerfarbe.
  const slotX = (i: number) => (i - (diceCount - 1) / 2) * 0.54;
  const rail = new T.Mesh(new T.BoxGeometry(2.78, 0.06, 0.58), new T.MeshLambertMaterial({ color: "#8a5529" }));
  rail.position.set(0, tableTop + 0.03, railZ);
  scene.add(rail);
  const slotShape = new T.BoxGeometry(0.49, 0.01, 0.49);
  const slotWood = new T.MeshLambertMaterial({ color: "#2c190c" });
  const shine = new T.PlaneGeometry(0.95, 0.95);
  const shineMap = room.own(glow("rgba(255,255,255,1)", "rgba(255,255,255,0)"));
  const lights = Array.from({ length: diceCount }, (_, i) => {
    const slot = new T.Mesh(slotShape, slotWood);
    slot.position.set(slotX(i), tableTop + 0.06, railZ);
    const light = new T.Mesh(
      shine,
      new T.MeshBasicMaterial({
        map: shineMap,
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    light.rotation.x = -Math.PI / 2;
    light.position.set(slotX(i), tableTop + 0.075, railZ);
    scene.add(slot, light);
    return light;
  });

  const faces = room.own(diceKit());
  const dice = Array.from({ length: diceCount }, () => {
    const mesh = faces.die();
    mesh.scale.setScalar(dieSize / 0.2);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, shown: 0, from: new T.Vector3() };
  });
  const beaker = cup(room.kit);
  scene.add(beaker);

  const throwKey = (g: KniffelView) => g.round * 97 + (g.actor ?? 0) * 13 + g.rolls;
  // Landeplatz im Teller: Fünfeck mit kleinem Versatz, so überschneiden sich keine Würfel.
  function landing(i: number, key: number) {
    const a = ((i + noise(key)) / diceCount) * Math.PI * 2;
    const r = 0.68 + (noise(key * 7 + i) - 0.5) * 0.08;
    return {
      pos: new T.Vector3(Math.sin(a) * r, tableTop + 0.025 + dieSize / 2, trayZ + Math.cos(a) * r),
      yaw: (noise(key * 3 + i * 5) - 0.5) * 1.5,
    };
  }
  const goal = new T.Quaternion();
  const spin = new T.Quaternion();
  const axis = new T.Vector3();
  let wasRolling = -1;

  // Kurze Reaktionen auf den Eintrag: Kniffel jubelt der ganze Tisch, beim Klauen jubelt der Dieb und das Opfer klagt an.
  function pose(game: KniffelView, seat: number): Pose {
    if (game.phase === "finished") return game.winners?.includes(seat) ? "cheer" : "idle";
    const last = game.last;
    if (game.phase === "entry" && last) {
      if (last.kniffel) return "cheer";
      if (last.kind === "steal" || last.kind === "crack") {
        if (last.seat === seat) return "cheer";
        if (last.from === seat) return "accuse";
      }
      if ((last.kind === "dud" || last.kind === "strike") && last.seat === seat) return "relief";
    }
    if (game.actor !== seat) return "idle";
    return game.phase === "rolling" ? "play" : "turn";
  }

  room.start(
    ({ now, dt, moving }) => {
      const { game, at } = read();
      const t = moving ? now / 1000 : 0;
      const beat = game.beat;
      const rolling = game.phase === "rolling" && !!beat && moving;
      const p = rolling ? clamp01((beat.elapsed + (game.paused ? 0 : now - at)) / beat.ms) : 1;
      const smooth = moving ? 1 - Math.exp(-dt * 12) : 1;
      for (const g of guests) g.patron.update(pose(game, g.seat), t + g.seat * 0.7, dt, moving);

      // Becher steht neben dem aktiven Gast und wird beim Wurf über dem Tisch geschüttelt.
      const active = guests.find((g) => g.seat === game.actor);
      beaker.visible = !!active;
      const mouth = new T.Vector3();
      if (active) {
        const inw = inward(active.angle);
        const back = new T.Vector3(-inw.x, 0, -inw.z);
        const side = new T.Vector3(Math.cos(active.angle), 0, Math.sin(active.angle));
        const rest = back.clone().multiplyScalar(seatDistance - 1.25).addScaledVector(side, 0.65).setY(tableTop);
        const air = back.clone().multiplyScalar(seatDistance - 1.5).setY(tableTop + 1);
        const lift = rolling ? ease(p / grabbed) * (1 - ease((p - 0.75) / 0.25)) : 0;
        beaker.position.lerpVectors(rest, air, lift);
        // Öffnung zeigt beim Schütteln nach oben und kippt zum Wurf in den Teller.
        const shaking = rolling && p > grabbed && p < thrown - 0.06;
        const tilt = lift * (p < thrown - 0.06 ? Math.PI : Math.PI * (1 - 0.35 * ease((p - thrown + 0.06) / 0.1)));
        axis.set(back.z, 0, -back.x);
        beaker.quaternion.setFromAxisAngle(axis, -tilt + (shaking ? Math.sin(now * 0.045) * 0.25 : 0));
        if (shaking) beaker.position.y += Math.sin(now * 0.06) * 0.07;
        mouth.copy(air);
      }

      const starting = rolling && wasRolling !== beat.n;
      if (rolling) wasRolling = beat.n;
      const key = throwKey(game);
      const color = game.actor === undefined ? "#ffffff" : seatColor(game, game.actor);
      dice.forEach((d, i) => {
        const { value, held } = game.dice[i];
        const { mesh } = d;
        const light = lights[i].material;
        light.color.set(color);
        light.opacity += ((held ? 0.75 : 0) - light.opacity) * smooth;
        if (starting) d.from.copy(mesh.position);
        if (value === null) {
          mesh.visible = false;
          d.shown = 0;
          return;
        }
        const spot = landing(i, key);
        if (rolling && !held) {
          if (p < thrown) {
            // Alter Wert wandert in den Becher, der neue wird erst darin aufgelegt.
            mesh.visible = !!d.shown && p < grabbed;
            mesh.position.lerpVectors(d.from, mouth, ease(p / grabbed));
            return;
          }
          const u = (p - thrown) / (1 - thrown);
          const e = 1 - (1 - u) ** 3;
          mesh.visible = true;
          if (d.shown !== value) faces.show(mesh, (d.shown = value));
          mesh.position.lerpVectors(mouth, spot.pos, e);
          // Fallen, dann zwei kleiner werdende Hüpfer.
          const hop =
            u < 0.4
              ? (mouth.y - spot.pos.y) * (1 - (u / 0.4) ** 2)
              : u < 0.7
                ? 0.34 * Math.sin((Math.PI * (u - 0.4)) / 0.3)
                : u < 0.9
                  ? 0.1 * Math.sin((Math.PI * (u - 0.7)) / 0.2)
                  : 0;
          const left = 1 - ease(u / 0.92);
          mesh.position.y = spot.pos.y + hop + Math.abs(Math.sin(left * Math.PI * 4)) * 0.12;
          axis.set(spot.pos.z - mouth.z, 0, mouth.x - spot.pos.x).normalize();
          goal.setFromAxisAngle(up, spot.yaw);
          spin.setFromAxisAngle(axis, -left * Math.PI * (4 + (i % 3)));
          mesh.quaternion.copy(spin).multiply(goal);
          return;
        }
        const target = held ? new T.Vector3(slotX(i), tableTop + 0.065 + dieSize / 2, railZ) : spot.pos;
        goal.setFromAxisAngle(up, held ? 0 : spot.yaw);
        if (!d.shown) {
          mesh.position.copy(target);
          mesh.quaternion.copy(goal);
        }
        mesh.visible = true;
        if (d.shown !== value) faces.show(mesh, (d.shown = value));
        mesh.position.lerp(target, smooth);
        mesh.quaternion.slerp(goal, smooth);
      });

      const near = closeUp(game);
      // Akzente nur in der Eintragsphase und nur mit Bewegung (prefers-reduced-motion: harter Schnitt, kein Wackeln).
      const last = game.last;
      const entering = game.phase === "entry" && !!beat && !!last && moving;
      const since = entering ? beat.elapsed + (game.paused ? 0 : now - at) : Infinity;
      const big = entering && !!last.kniffel;
      const theft = entering && (last.kind === "steal" || last.kind === "crack");
      let shot = near
        ? {
            target: new T.Vector3(0, tableTop, 0.5),
            // Ein breiterer Wertungsblock (Klassik) lässt weniger Bild übrig: etwas weiter weg, damit die Gäste im Bild bleiben.
            distance: 8.4 * (1 + Math.max(0, panel - 0.31) * 1.3),
            elevation: (50 * Math.PI) / 180,
            azimuth: 0,
          }
        : room.overview();
      // Kurzer Schwenk auf das Opfer.
      const victim = theft && since < 1500 ? guests.find((g) => g.seat === last.from) : undefined;
      if (victim)
        shot = {
          ...shot,
          target: shot.target.clone().lerp(victim.patron.root.position, 0.4).setY(shot.target.y),
          distance: shot.distance * 0.82,
        };
      return {
        shot,
        shake: big && since < 900 ? 0.07 : theft && since < 350 ? 0.035 : 0,
        mood: big && beat ? { red: 0, flicker: 0.7 * (1 - clamp01(since / beat.ms)) } : undefined,
        plates: !near,
      };
    },
    () => read().game,
  );
  return () => room.dispose();
}
