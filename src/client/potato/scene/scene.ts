// Heiße Kartoffel: 3D-Bühne am TV (Spec 4.1). Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand, sondern
// liest die Ansicht und spielt zwischen zwei Schritten nur die Zeit weiter.
import * as T from "three";
import { flightMs, type PotatoView } from "../../../shared/potato.ts";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { createBits } from "../bits.ts";
import { arcPoint, cheerS, clamp, createTimeline, dropAt, duckAt, quakeAt, spotOf, turnTo } from "../motion.ts";
import { seatColor } from "../parts.tsx";
import { figureHeight, potatoFigure } from "./Figures.ts";
import { createBlast, createSwarm } from "./Fx.ts";
import { createPotato } from "./Potato3d.ts";
import { createSet, skyTexture } from "./Set.ts";

const elevation = (35 * Math.PI) / 180,
  distance = 14.5;

export function mount(canvas: HTMLCanvasElement, layer: HTMLElement, read: () => PotatoView) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const report = track("potato");
  const scene = new T.Scene();
  const sky = skyTexture();
  scene.background = sky;
  const camera = new T.PerspectiveCamera(32, 16 / 9, 0.5, 90);

  const sun = new T.DirectionalLight("#ffe9c4", 2.1);
  sun.position.set(-6, 11, 8);
  const rim = new T.DirectionalLight("#a9c8ff", 0.9);
  rim.position.set(6, 7, -9);
  scene.add(new T.HemisphereLight("#fff6e6", "#d8a878", 1.35), sun, rim);

  const k = kit(true);
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#3a1d0c");
    g.addColorStop(1, "#3a1d0c00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const soot = new T.MeshLambertMaterial({ vertexColors: true, color: "#5a504b" });
  const set = createSet();
  const potato = createPotato(shade);
  const blast = createBlast();
  const swarm = createSwarm();
  const bits = createBits();
  scene.add(set.root, potato.root, blast.root, swarm.root);

  // Die Teilnehmer stehen ab „Los geht’s“ fest, erst danach wird die Szene gemountet.
  const seats = read().seats;
  const cast = seats.map(({ seat, character }, i) => {
    const spot = spotOf(i, seats.length);
    const figure = potatoFigure(k, character, seatColor(seat), spot, shade, soot);
    scene.add(figure.root);
    return { seat, spot, figure, tag: layer.querySelector<HTMLElement>(`[data-seat="${seat}"]`) };
  });

  const timeline = createTimeline();
  let boomed = Infinity; // s seit der letzten hier miterlebten Explosion
  const start = new T.Vector3(), // Abwurfpunkt
    goal = new T.Vector3(),
    eye = new T.Vector3(),
    v = new T.Vector3();

  function draw({ now, dt, width, height, moving }: Frame) {
    const game = read();
    const t = now / 1000;
    const { phase, heat, flight } = game;
    const pace = game.paused ? 0 : dt;
    boomed += pace;
    const { since, fresh, hit } = timeline.advance(game, dt);
    const victim = cast.find((c) => c.seat === hit);
    if (victim) {
      boomed = 0; // vor den Figuren, sonst jubelten sie ein Bild lang
      blast.root.position.set(victim.spot.x, 0.9, victim.spot.z);
      bits.burst(blast.root.position, moving);
    }
    if (fresh && flight) cast.find((c) => c.seat === flight.from)?.figure.hand(start);
    const over = phase === "finished" || phase === "boom";
    const owner = cast.find((c) => c.seat === (game.holder ?? flight?.to));
    let spin = 0;
    potato.root.visible = !over;
    if (owner && !over) {
      owner.figure.hand(goal);
      if (flight) {
        const k = clamp((since * 1000) / flightMs);
        potato.root.position.copy(arcPoint(start, goal, k));
        spin = moving ? k * 3 * Math.PI : 0;
      } else {
        potato.root.position.copy(goal);
        if (phase === "countdown") potato.root.position.y += dropAt(since);
      }
    }

    const p = potato.root.position;
    const landed = phase === "solve" ? 1 - clamp(since / 0.3) : 0;
    for (const c of cast) {
      const own = c === owner;
      const safe = !game.out.includes(c.seat);
      const tossed = flight && c.seat === flight.from ? 1 - clamp((since * 1000) / flightMs) : 0;
      c.figure.update({
        t,
        dt: pace,
        moving: moving && !game.paused,
        turn: over || (own && !flight) ? 0 : turnTo(c.spot, p),
        holding: own && !flight && !over,
        heat,
        reach: flight && (own || tossed > 0) ? 1 : 0,
        hop: moving ? Math.sin(Math.PI * Math.max(tossed, own ? landed : 0)) : 0,
        duck: over && safe ? duckAt(boomed) : 0,
        cheer: over && safe && boomed > cheerS,
        fallen: timeline.hurt.get(c.seat),
      });
    }
    potato.update(heat, t, pace, moving && !game.paused, spin);
    set.update(t, moving);
    blast.update(boomed, moving);
    // Im Fallen vom Himmel qualmt noch nichts, die Stufe ist dann ohnehin 0.
    if (!over) bits.steam(p, heat, !!flight, pace, moving);
    bits.update(pace);
    swarm.update(bits.all);
    if (flight && owner) swarm.aim(start, goal, seatColor(owner.seat));
    else swarm.aim();

    const aspect = width / height;
    const d = distance * Math.max(1, 16 / 9 / aspect);
    camera.aspect = aspect;
    // Folgt der Kartoffel ein kleines Stück.
    eye.x += (clamp(p.x * 0.1, -0.4, 0.4) - eye.x) * (moving ? 1 - Math.exp(-pace * 3) : 0);
    camera.position.set(eye.x, Math.sin(elevation) * d + 0.8, Math.cos(elevation) * d);
    camera.lookAt(eye.x * 0.5, 0.8, 0);
    const power = 0.22 * quakeAt(boomed, moving);
    if (power) {
      camera.position.x += Math.sin(t * 61) * power;
      camera.position.y += Math.sin(t * 73) * power;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    for (const { spot, tag } of cast)
      if (tag) place(tag, project(v.set(spot.x, figureHeight + 0.25, spot.z), camera, width, height));
  }

  const stop = startLoop(renderer, draw, { maxFps: 60 });
  return () => {
    stop();
    release(renderer, scene, [k, soot, shade, sky], report);
  };
}
