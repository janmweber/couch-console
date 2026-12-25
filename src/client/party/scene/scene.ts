// Ebbe & Flut: 3D-Insel am TV (Spec 4.1 und 4.2). Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand,
// sondern liest die Ansicht und spielt zwischen zwei Schritten nur die Zeit weiter.
import * as T from "three";
import { fieldOf, nextOf, rollMs, type PartyView } from "../../../shared/party.ts";
import { applyLook, lookFor } from "../../hunt/looks.ts";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { clamp, createTimeline, groundOf, pearlAt, smooth, standOf, walkerAt } from "../motion.ts";
import { seatColor } from "../parts.tsx";
import { figureHeight, partyFigure } from "./Figures.ts";
import { createBarrel, createShell } from "./Props.ts";
import { createWorld } from "./World.ts";

const elevation = (47 * Math.PI) / 180;
const wide = { x: 0, z: -0.6, d: 27.5 }; // ganze Insel

export function mount(canvas: HTMLCanvasElement, layer: HTMLElement, read: () => PartyView) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  const report = track("party");
  const scene = new T.Scene();
  const look = { ...lookFor("garten"), fog: { near: 38, far: 110 } };
  applyLook(renderer, scene, look);
  scene.background = new T.Color(look.sky.low);
  const camera = new T.PerspectiveCamera(35, 16 / 9, 0.5, 160);

  const k = kit(true);
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#2b1a10");
    g.addColorStop(1, "#2b1a1000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const world = createWorld(k);
  const barrel = createBarrel();
  const shell = createShell();
  const ringLook = new T.MeshBasicMaterial({ color: "#ffd23f", toneMapped: false });
  const ringShape = new T.RingGeometry(0.84, 1.04, 44).rotateX(-Math.PI / 2);
  const choices = [0, 1].map(() => new T.Mesh(ringShape, ringLook)); // mögliche Wege an einer Abzweigung
  scene.add(world.root, barrel.root, shell.root, ...choices);

  // Die Mitspieler stehen ab „Los geht’s“ fest, erst danach wird die Szene gemountet.
  const cast = read().seats.map(({ seat, character }) => {
    const figure = partyFigure(k, character, seatColor(seat), shade);
    scene.add(figure.root);
    return { seat, figure, at: new T.Vector3(), tag: layer.querySelector<HTMLElement>(`[data-seat="${seat}"]`) };
  });
  const steps = layer.querySelector<HTMLElement>(".mp-steps");

  const clock = createTimeline();
  const goal = new T.Vector3(),
    v = new T.Vector3();
  const eye = { ...wide };
  let fresh = true;

  // Worauf die Kamera schaut.
  function focus(game: PartyView, t: number) {
    const { phase, effect } = game;
    const near = (x: number, z: number, d: number) => ({ x: clamp(x, -9.5, 9.5), z: clamp(z, -4, 3.2), d });
    if (phase === "tide") return near(3.5, -4, 20);
    if (phase === "pearl" && effect?.kind === "pearl") {
      const { x, z } = pearlAt(t < 1_300 ? effect.from : effect.to);
      return near(x, z, 12);
    }
    const own = cast.find((c) => c.seat === game.active);
    if (!own || phase === "round" || phase === "finished" || game.asking === "path") return wide;
    return near(own.at.x, own.at.z, 15);
  }

  function draw({ now, dt, width, height, moving }: Frame) {
    const game = read();
    const t = now / 1000;
    const live = moving && !game.paused;
    const since = clock(game, now); // ms in dieser Phase
    const { phase, effect } = game;
    let walking: { left: number } | undefined;

    for (const c of cast) {
      const who = game.seats.find((s) => s.seat === c.seat)!;
      const walker = walkerAt(game, who, since);
      const washed = phase === "tide" && effect?.kind === "tide" ? effect.washed.find((w) => w.seat === c.seat) : undefined;
      const stand = standOf(game, who, false);
      let sink = 0;
      if (walker) {
        c.at.set(walker.x, walker.y, walker.z);
        walking = walker;
      } else if (washed && moving) {
        const s = smooth(since / 1_800);
        const from = fieldOf(washed.from);
        c.at.set(from.x + (stand.x - from.x) * s, groundOf(washed.from) * (1 - s) + stand.y * s, from.z + (stand.z - from.z) * s);
        sink = 0.55 * Math.sin(Math.PI * s);
      } else c.at.lerp(goal.set(stand.x, stand.y, stand.z), fresh || !moving ? 1 : 1 - Math.exp(-dt * 9));
      const active = c.seat === game.active;
      const push = active && phase === "roll" && moving ? Math.sin(Math.PI * clamp(since / 320)) : 0;
      c.figure.update({
        t,
        dt,
        moving: live,
        at: c.at,
        lift: walker && moving ? walker.lift : -sink,
        turn: walker ? walker.turn : active && (phase === "turn" || phase === "roll") ? 1.1 : 0,
        hop: walker && moving ? walker.hop : 0,
        push,
        cheer: active && phase === "pearl",
        sad: active && phase === "field" && effect?.kind === "coins" && effect.amount < 0,
      });
    }

    const active = cast.find((c) => c.seat === game.active);
    barrel.root.visible = !!active && (phase === "turn" || phase === "roll");
    if (active && barrel.root.visible) {
      const spun = phase === "roll" ? clamp((since - 120) / (rollMs - 420)) : 0;
      goal.set(active.at.x + 0.95, active.at.y, active.at.z + 0.15);
      // Vor dem Wurf liegt immer dieselbe Zahl oben, das Ergebnis kennt der Fernseher erst danach.
      if (phase === "turn") barrel.update(goal, 1, 1, live ? 0.05 * Math.abs(Math.sin(t * 3)) : 0);
      else barrel.update(goal, game.roll!, moving ? 1 - (1 - spun) ** 3 : 1, moving ? 0.35 * Math.abs(Math.sin(spun * 9)) * (1 - spun) : 0);
    }

    // Beim Kauf klappt die Muschel zu, taucht ab und öffnet sich am neuen Platz.
    const move = phase === "pearl" && effect?.kind === "pearl" && moving ? effect : undefined;
    const spot = move && since < 1_250 ? move.from : game.pearl;
    if (spot) {
      const { x, z } = pearlAt(spot);
      const open = !move ? 1 : since < 1_250 ? 1 - smooth((since - 300) / 400) : smooth((since - 1_750) / 450);
      const up = !move ? 1 : since < 1_250 ? 1 - smooth((since - 750) / 450) : smooth((since - 1_300) / 450);
      shell.update(x, z, open, up, t, live);
    }

    const ways = game.asking === "path" && active ? nextOf(game.seats.find((s) => s.seat === game.active)!.at, game.tide) : [];
    choices.forEach((ring, i) => {
      ring.visible = !!ways[i];
      if (!ways[i]) return;
      const { x, z } = fieldOf(ways[i]);
      ring.position.set(x, groundOf(ways[i]) + 0.03, z);
      ring.scale.setScalar(live ? 1 + 0.07 * Math.sin(t * 5) : 1);
    });

    world.update(t, game.paused ? 0 : dt, game.tide, game.toll, live, fresh || !moving);

    const aspect = width / height;
    const aim = moving ? focus(game, since) : wide;
    const pull = fresh || !moving ? 1 : 1 - Math.exp(-dt * 3.2);
    eye.x += (aim.x - eye.x) * pull;
    eye.z += (aim.z - eye.z) * pull;
    eye.d += (aim.d - eye.d) * pull;
    const d = eye.d * Math.max(1, 16 / 9 / aspect);
    camera.aspect = aspect;
    camera.position.set(eye.x, Math.sin(elevation) * d, eye.z + Math.cos(elevation) * d);
    camera.lookAt(eye.x, 0, eye.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);

    for (const { seat, at, tag } of cast) {
      if (!tag) continue;
      const point = project(v.set(at.x, at.y + figureHeight + 0.15, at.z), camera, width, height);
      // Auf einem gemeinsamen Feld stapeln sich die Schilder, sonst verdecken sie einander.
      const who = game.seats.find((s) => s.seat === seat)!;
      if (game.walk?.seat !== seat)
        point.y -= 0.045 * height * game.seats.filter((s) => s.at === who.at && s.seat < seat && s.seat !== game.walk?.seat).length;
      place(tag, point);
    }
    if (steps) {
      const text = walking && walking.left > 0 ? String(walking.left) : "";
      if (steps.textContent !== text) steps.textContent = text;
      if (text && active) place(steps, project(v.set(active.at.x, active.at.y + figureHeight + 0.2, active.at.z), camera, width, height));
    }
    fresh = false;
  }

  const stop = startLoop(renderer, draw, { maxFps: 60 });
  return () => {
    stop();
    release(renderer, scene, [k, shade], report);
  };
}
