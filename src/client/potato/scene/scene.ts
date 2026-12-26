import type { SceneLooks } from "../../mii/appearance.ts";
// Heiße Kartoffel: 3D-Bühne am TV (Spec 4.1). Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand, sondern
// liest die Ansicht und spielt zwischen zwei Schritten nur die Zeit weiter.
import * as T from "three";
import { flightMs, type Heat, type PotatoView } from "../../../shared/potato.ts";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { createBits } from "../bits.ts";
import { arcPoint, cheerS, clamp, createTimeline, dropAt, duckAt, quakeAt, spotOf, turnTo } from "../motion.ts";
import { seatColor } from "../parts.tsx";
import { figureHeight, potatoFigure } from "./Figures.ts";
import { createBlast, createSwarm } from "./Fx.ts";
import { createGarden } from "./Garden.ts";
import { createPotato } from "./Potato3d.ts";
import { createSet, skyTexture } from "./Set.ts";

const elevation = (35 * Math.PI) / 180,
  distance = 14.5;

// Tageslicht je Hitzestufe: vom hellen Nachmittag bis zum glühenden Abend. Nach dem Knall ist es sofort wieder Tag.
const moods: Record<Heat, { sun: string; power: number; sky: string; ground: string; fill: number; rim: number }> = {
  0: { sun: "#ffeccb", power: 2.5, sky: "#fff6e6", ground: "#d8a878", fill: 1.15, rim: 0.8 },
  1: { sun: "#ffd694", power: 2.5, sky: "#ffeccf", ground: "#cf9468", fill: 1, rim: 0.7 },
  2: { sun: "#ffa256", power: 2.3, sky: "#ffc79c", ground: "#96604a", fill: 0.8, rim: 0.8 },
  3: { sun: "#ff7440", power: 1.7, sky: "#b98cc4", ground: "#61303f", fill: 0.72, rim: 1.3 },
};

export function mount(canvas: HTMLCanvasElement, layer: HTMLElement, read: () => PotatoView, avatars: SceneLooks) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new T.Scene();
  const report = track("potato", { signal: avatars.signal, renderer, root: scene });
  const sky = skyTexture();
  // Eigene Hintergrundfläche: Three behält seine interne Fläche bis renderer.dispose().
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
    map: sky, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  backdrop.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "gl_Position = vec4(position.xy, 1., 1.);");
  };
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1000;
  scene.add(backdrop);
  const camera = new T.PerspectiveCamera(32, 16 / 9, 0.5, 90);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const sun = new T.DirectionalLight(moods[0].sun, moods[0].power);
  sun.position.set(-7, 11, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -8.5, right: 8.5, top: 7, bottom: -7, near: 1, far: 30 });
  const rim = new T.DirectionalLight("#a9c8ff", 0.9);
  rim.position.set(6, 7, -9);
  const fill = new T.HemisphereLight(moods[0].sky, moods[0].ground, moods[0].fill);
  scene.add(fill, sun, rim);

  const k = kit(true, avatars);
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#3a1d0c");
    g.addColorStop(1, "#3a1d0c00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const soot = new T.MeshLambertMaterial({ vertexColors: true, color: "#5a504b" });
  const set = createSet(k);
  const garden = createGarden();
  const potato = createPotato(shade);
  const blast = createBlast();
  const swarm = createSwarm();
  const bits = createBits();
  scene.add(set.root, garden.root, potato.root, blast.root, blast.light, swarm.root);

  // Die Teilnehmer stehen ab „Los geht’s“ fest, erst danach wird die Szene gemountet.
  const seats = read().seats;
  const cast = seats.map(({ seat, character }, i) => {
    const spot = spotOf(i, seats.length);
    const figure = potatoFigure(k, character, seat, seatColor(seat), spot, shade, soot);
    scene.add(figure.root);
    return { seat, spot, figure, tag: layer.querySelector<HTMLElement>(`[data-seat="${seat}"]`) };
  });

  const timeline = createTimeline();
  let boomed = Infinity; // s seit der letzten hier miterlebten Explosion
  const start = new T.Vector3(), // Abwurfpunkt
    goal = new T.Vector3(),
    eye = new T.Vector3(),
    tint = new T.Color(),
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
        spin = moving ? k * 4 * Math.PI : 0;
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
    const mood = moods[over ? 0 : heat];
    const drift = moving ? 1 - Math.exp(-pace * (over ? 5 : 1.6)) : 1;
    sun.color.lerp(tint.set(mood.sun), drift);
    sun.intensity += (mood.power - sun.intensity) * drift;
    fill.color.lerp(tint.set(mood.sky), drift);
    fill.groundColor.lerp(tint.set(mood.ground), drift);
    fill.intensity += (mood.fill - fill.intensity) * drift;
    rim.intensity += (mood.rim - rim.intensity) * drift;
    set.update(t, moving, over ? 0 : heat, drift);
    garden.update(t, moving, over ? 0 : heat, over && boomed > cheerS);
    blast.update(boomed, moving);
    // Im Fallen vom Himmel qualmt noch nichts, die Stufe ist dann ohnehin 0.
    if (!over) bits.steam(p, heat, !!flight, pace, moving);
    if (phase === "finished" && boomed > cheerS && boomed < 7) {
      const happy = cast.filter((c) => !game.out.includes(c.seat));
      const { spot } = happy[Math.floor(Math.random() * happy.length)];
      bits.party(v.set(spot.x, 2.2, spot.z), pace, moving);
    }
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
    release(renderer, scene, [k, sun, soot, shade, sky, ...potato.masks, ...garden.masks], report);
  };
}
