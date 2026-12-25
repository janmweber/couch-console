// Monopoly: 3D-Brett am Fernseher. Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand, sondern liest die
// Ansicht und spielt innerhalb einer Phase nur die Zeit weiter.
import * as T from "three";
import type { MonopolyView } from "../../../shared/monopoly.ts";
import { kit } from "../../hunt/models.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import type { Mount } from "../../three/useScene.ts";
import { follow, minShotS, overview, shotKind, type Shot, type ShotKind } from "../camera.ts";
import * as layout from "../layout.ts";
import { progress, spring, strideAt, type Stride } from "../motion.ts";
import { loadThemes } from "../themes/registry.ts";
import { paletteOf, type ThemeContext, type ThemeFactory, type ThemePart, type ThemeState } from "../themes/types.ts";
import { seatColor } from "../util.ts";
import { createBoard } from "./board.ts";
import { createDice } from "./dice.ts";
import { disposeModel } from "./models.ts";
import { castToken } from "./tokens.ts";

export type Reading = { game: MonopolyView; at: number }; // at: Ankunft der Ansicht, performance.now()
type World = ReturnType<typeof build>;

const shotKeys = ["x", "y", "z", "distance", "elevation", "azimuth"] as const;

// Lädt das Theme vor dem Aufbau. Scheitert es, übernimmt classic-city, danach der Ersatz ohne 3D.
export async function prepare(plugin: string | undefined, read: () => Reading): Promise<Mount> {
  const themes = await loadThemes(plugin);
  return (canvas) => mount(canvas, themes, read);
}

function mount(canvas: HTMLCanvasElement, themes: ThemeFactory[], read: () => Reading) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const report = track("monopoly");
  let world: World | undefined;
  let problem: unknown = Error("Kein Theme gefunden");
  for (const theme of themes) {
    try {
      world = build(renderer, theme, read().game);
      break;
    } catch (error) {
      console.warn("Monopoly-Theme lässt sich nicht aufbauen", error);
      problem = error;
    }
  }
  if (!world) {
    renderer.dispose();
    throw problem;
  }
  const { draw, dispose, scene } = world;
  const stop = startLoop(renderer, (frame) => draw(frame, read()), { maxFps: 60, key: () => read().game });
  return () => {
    stop();
    dispose();
    release(renderer, scene, [], report);
  };
}

function build(renderer: T.WebGLRenderer, make: ThemeFactory, first: MonopolyView) {
  const { edition } = first;
  const scene = new T.Scene();
  const k = kit(true);
  const theme = make();
  const owned: { dispose(): void }[] = [];
  let sun: T.DirectionalLight | undefined;
  // Schleife steht schon. Reihenfolge nach Spec 3.5: Theme, dann der ganze Baum, Baukasten und die Schattenkarte.
  function dispose() {
    try {
      theme.dispose();
    } catch (error) {
      console.warn("Monopoly-Theme ließ sich nicht sauber abbauen", error);
    }
    const seen = disposeModel(scene);
    for (const resource of owned) if (!seen.has(resource)) resource.dispose();
    k.dispose();
    sun?.dispose();
  }

  try {
    renderer.toneMapping = T.NoToneMapping;
    renderer.toneMappingExposure = 1;
    const ctx: ThemeContext = {
      renderer,
      scene,
      kit: k,
      edition,
      palette: paletteOf(edition),
      lighting: edition.theme.lighting,
      boardStyle: edition.theme.boardStyle,
      images: {}, // eigene Bilder ab Meilenstein 3
      layout,
      keepOut: layout.keepOut,
      own(resource) {
        owned.push(resource);
        return resource;
      },
    };
    const parts: { part: ThemePart; broken: boolean }[] = [];
    const add = <P extends ThemePart>(part: P) => {
      scene.add(part.root);
      parts.push({ part, broken: false });
      return part;
    };
    sun = add(theme.buildEnvironment(ctx)).sun;
    add(theme.buildBoardFrame(ctx));
    add(theme.buildCenterpiece(ctx));

    const cast = first.seats.map(({ seat, character }) => {
      const figure = castToken(k, character, seatColor(seat));
      scene.add(figure.root);
      const at = { x: 0, z: 0, yaw: 0 };
      return { seat, figure, at, start: { x: 0, z: 0 }, move: 0, scale: layout.figureScale(1), placed: false };
    });
    const board = createBoard(ctx, theme, new Map(cast.map((c) => [c.seat, c.figure.head])));
    const dice = createDice();
    scene.add(board.root, dice.root);
    owned.push(board);

    const camera = new T.PerspectiveCamera(30, 16 / 9, 1, 160);
    const rig = Object.fromEntries(shotKeys.map((key) => [key, { x: overview[key], v: 0 }])) as Record<
      keyof Shot,
      { x: number; v: number }
    >;
    let kind: ShotKind = "overview";
    let since = Infinity; // s seit dem letzten Wechsel der Einstellung
    let time = 0; // steht in der Pause

    function draw({ now, dt, width, height, moving }: Frame, { game, at }: Reading) {
      const pace = game.paused ? 0 : dt;
      time += pace;
      const p = moving ? progress(game, at, now) : 1;
      const travel = game.phase === "moving" ? game.move : undefined;
      let chased: { x: number; z: number } | undefined;

      for (const c of cast) {
        const s = game.seats.find((one) => one.seat === c.seat);
        if (!s) continue;
        const out = s.out !== undefined;
        const going = travel?.seat === c.seat ? travel : undefined;
        // Beim Ziehen steht schon das Ziel in der Ansicht, die Strafe aber erst nach der Ankunft.
        const jailed = s.jail !== undefined || going?.kind === "jail";
        const mates = game.seats.filter(
          (one) =>
            one.out === undefined &&
            one.tile === s.tile &&
            (one.jail !== undefined || (travel?.seat === one.seat && travel.kind === "jail")) === jailed,
        );
        const count = Math.max(1, mates.length);
        const place = Math.max(0, mates.findIndex((one) => one.seat === c.seat));
        const spot = layout.standAt(s.tile, place, count, jailed);
        const drift = moving ? 1 - Math.exp(-pace * 12) : 1;
        let stride: Stride | undefined;
        if (going) {
          if (c.move !== going.n) {
            c.move = going.n;
            // Wer erst jetzt dazukommt, beginnt auf dem Startfeld.
            const from = c.placed ? c.at : layout.standAt(going.from, 0, 1, false);
            c.start = { x: from.x, z: from.z };
          }
          if (moving) stride = strideAt(going, c.start, spot, p);
        }
        if (stride) {
          c.at.x = stride.x;
          c.at.z = stride.z;
          chased = c.at;
        } else if (!out) {
          const pull = c.placed ? drift : 1;
          c.at.x += (spot.x - c.at.x) * pull;
          c.at.z += (spot.z - c.at.z) * pull;
        }
        c.placed = true;
        // Unterwegs in Zugrichtung, sonst zum Fernseher hin: So bleiben alle Gesichter sichtbar.
        const wanted = stride?.yaw ?? 0;
        const turn = Math.atan2(Math.sin(wanted - c.at.yaw), Math.cos(wanted - c.at.yaw));
        c.at.yaw += turn * (moving ? 1 - Math.exp(-pace * 14) : 1);
        c.scale += (layout.figureScale(count) - c.scale) * drift;
        const { root } = c.figure;
        root.position.set(c.at.x, layout.tileHeight + (stride?.y ?? 0), c.at.z);
        root.rotation.y = c.at.yaw;
        root.scale.setScalar(c.scale);
        const winner = game.phase === "finished" && game.results?.some((r) => r.seat === c.seat && r.rank === 1);
        c.figure.update(time, pace, {
          mood: out ? "broke" : winner ? "cheer" : stride ? "hop" : s.jail !== undefined ? "jail" : "idle",
          hop: stride?.hop ?? 0,
          squash: stride?.squash ?? 0,
          active: game.actor === c.seat,
          online: s.online,
          moving: moving && !game.paused,
        });
      }

      board.update(game, pace, moving);
      dice.update(game.dice, game.phase === "rolling" && moving ? p : undefined);

      const state: ThemeState = {
        t: time,
        moving: moving && !game.paused,
        phase: game.phase,
        actorColor: game.actor === undefined ? undefined : seatColor(game.actor),
        party: game.phase === "finished",
      };
      for (const entry of parts) {
        if (entry.broken) continue;
        try {
          entry.part.update?.(pace, state);
        } catch (error) {
          entry.broken = true; // nur dieser Teil ruht, das Brett läuft weiter
          console.warn("Teil des Monopoly-Themes ruht", error);
        }
      }

      // Kamera: höchstens alle 1,2 s eine neue Einstellung, damit schnelle Züge der Bots das Bild nicht reißen.
      since += dt;
      const next = moving ? shotKind(game.phase) : "overview";
      if (next !== kind && since >= minShotS) {
        kind = next;
        since = 0;
      }
      const target = cast.find((c) => c.seat === game.move?.seat)?.at;
      const shot = kind === "follow" && (chased ?? target) ? follow((chased ?? target)!) : overview;
      const aspect = width / height;
      const room = Math.max(1, 16 / 9 / aspect); // schmalere Bilder: weiter weg
      for (const key of shotKeys)
        if (moving) spring(rig[key], shot[key], dt, 0.35);
        else Object.assign(rig[key], { x: shot[key], v: 0 });
      const d = rig.distance.x * room;
      const flat = Math.cos(rig.elevation.x) * d;
      camera.aspect = aspect;
      camera.position.set(
        rig.x.x + Math.sin(rig.azimuth.x) * flat,
        rig.y.x + Math.sin(rig.elevation.x) * d,
        rig.z.x + Math.cos(rig.azimuth.x) * flat,
      );
      camera.lookAt(rig.x.x, rig.y.x, rig.z.x);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    return { scene, draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
