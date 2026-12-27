import type { SceneLooks } from "../../mii/appearance.ts";
// Monopoly: 3D-Brett am Fernseher. Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand, sondern liest die
// Ansicht und spielt innerhalb einer Phase nur die Zeit weiter.
import * as T from "three";
import type { LogKind, MonopolyView } from "../../../shared/monopoly.ts";
import { kit } from "../../hunt/models.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import type { Mount } from "../../three/useScene.ts";
import { aim, drift, halfLifeS, minShotS, overview, type Aim, type Shot } from "../camera.ts";
import * as layout from "../layout.ts";
import { progress, spring, standing, strideAt, type Stride } from "../motion.ts";
import { loadThemes } from "../themes/registry.ts";
import { paletteOf, type ThemeContext, type ThemeFactory, type ThemePart, type ThemeState } from "../themes/types.ts";
import { seatColor } from "../util.ts";
import { createBoard } from "./board.ts";
import { createCards } from "./cards.ts";
import { createDice } from "./dice.ts";
import { disposeModel } from "./models.ts";
import { loadResources, type Resources } from "./resources.ts";
import { createToken, headOf } from "./tokens.ts";

export type Reading = { game: MonopolyView; at: number }; // at: Ankunft der Ansicht, performance.now()
type World = ReturnType<typeof build>;

const shotKeys = ["x", "y", "z", "distance", "elevation", "azimuth"] as const;
const asideS = 2.2; // so lange schaut die Kamera auf einen Neubau
const asideKinds: ReadonlySet<LogKind> = new Set(["build", "sell", "mortgage", "redeem"]);

// Lädt Theme, Bilder und Modelle vor dem Aufbau. Scheitert das Theme, übernimmt classic-city, danach das 2D-Brett.
// `signal` meldet das Verlassen: Was dann noch eintrifft oder nie eingebaut wurde, wird sofort freigegeben.
export async function prepare(plugin: string | undefined, read: () => Reading, signal: AbortSignal): Promise<Mount> {
  const [themes, resources] = await Promise.all([loadThemes(plugin), loadResources(read().game, signal)]);
  const drop = () => resources.dispose();
  if (signal.aborted) drop();
  signal.addEventListener("abort", drop, { once: true });
  return (canvas, avatars) => {
    signal.removeEventListener("abort", drop); // ab hier räumt die Szene auf
    return mount(canvas, themes, resources, read, avatars);
  };
}

function mount(canvas: HTMLCanvasElement, themes: ThemeFactory[], resources: Resources, read: () => Reading, avatars: SceneLooks) {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    resources.dispose(); // kein WebGL
    throw error;
  }
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const report = track("monopoly");
  let world: World | undefined;
  let problem: unknown = Error("Kein Theme gefunden");
  for (const theme of themes) {
    try {
      world = build(renderer, theme, read().game, resources, avatars);
      break;
    } catch (error) {
      console.warn("Monopoly-Theme lässt sich nicht aufbauen", error);
      problem = error;
    }
  }
  if (!world) {
    resources.dispose();
    release(renderer, new T.Scene(), [], report);
    throw problem;
  }
  const { draw, dispose, scene } = world;
  const stop = startLoop(renderer, (frame) => draw(frame, read()), { maxFps: 60, key: () => read().game });
  return () => {
    stop();
    dispose();
    resources.dispose();
    release(renderer, scene, [], report);
  };
}

function build(renderer: T.WebGLRenderer, make: ThemeFactory, first: MonopolyView, resources: Resources, avatars: SceneLooks) {
  const { edition } = first;
  const scene = new T.Scene();
  const k = kit(true, avatars);
  const theme = make();
  const owned: { dispose(): void }[] = [];
  let sun: T.DirectionalLight | undefined;
  let mixer: T.AnimationMixer | undefined;
  // Schleife steht schon. Reihenfolge nach Spec 3.5: Theme, dann der ganze Baum, Baukasten und die Schattenkarte.
  // Eigene Bilder und Modelle bleiben hier verschont: Scheitert ein Theme, braucht sie der nächste Versuch noch.
  function dispose() {
    try {
      theme.dispose();
    } catch (error) {
      console.warn("Monopoly-Theme ließ sich nicht sauber abbauen", error);
    }
    if (mixer) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    const seen = disposeModel(scene, new Set<unknown>(resources.owned));
    for (const resource of owned) if (!seen.has(resource)) resource.dispose();
    k.dispose();
    sun?.dispose();
    scene.clear();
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
      images: resources.images,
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
    const { diorama } = resources.models;
    if (diorama) {
      scene.add(diorama.root);
      if (diorama.clips.length) {
        mixer = new T.AnimationMixer(diorama.root);
        for (const clip of diorama.clips) mixer.clipAction(clip).play();
      }
    } else add(theme.buildCenterpiece(ctx));

    // Köpfe für die Besitzstreifen. Die Muster hängen unsichtbar im Baum und werden mit ihm freigegeben.
    const heads = new Map(first.seats.map(({ seat, character }) => [seat, headOf(k, character, seat)]));
    const patterns = new T.Group();
    patterns.visible = false;
    patterns.add(...heads.values());
    scene.add(patterns);

    const cast = first.seats.map(({ seat, character, token }) => {
      const figure = createToken(k, character, seat, seatColor(seat), token === undefined ? undefined : resources.tokens.get(token));
      scene.add(figure.root);
      const at = { x: 0, z: 0, yaw: 0 };
      return { seat, figure, at, start: { x: 0, z: 0 }, move: 0, scale: layout.figureScale(1), placed: false };
    });
    const board = createBoard(ctx, theme, heads, resources);
    const cards = createCards(ctx, resources.cards);
    const dice = createDice();
    scene.add(board.root, cards.root, dice.root);
    owned.push(board);

    const camera = new T.PerspectiveCamera(30, 16 / 9, 1, 160);
    const rig = Object.fromEntries(shotKeys.map((key) => [key, { x: overview[key], v: 0 }])) as Record<
      keyof Shot,
      { x: number; v: number }
    >;
    let view: Aim = { kind: "overview", key: "", shot: overview };
    let since = Infinity; // s seit dem letzten Wechsel der Einstellung
    let heard = first.log.at(-1)?.n ?? 0;
    let aside: { tile: number; left: number } | undefined; // Bau oder Hypothek neben dem Zug her
    let time = 0; // steht in der Pause

    function draw({ now, dt, width, height, moving }: Frame, { game, at }: Reading) {
      const pace = game.paused ? 0 : dt;
      time += pace;
      const p = moving ? progress(game, at, now) : 1;
      const winners = game.phase === "finished" ? (game.results ?? []).filter((r) => r.rank === 1).map((r) => r.seat) : [];
      let chased: { x: number; z: number } | undefined;

      for (const c of cast) {
        const s = game.seats.find((one) => one.seat === c.seat);
        if (!s) continue;
        const out = s.out !== undefined;
        const { count, going, ...stood } = standing(game, s);
        const won = winners.indexOf(c.seat);
        const spot = won < 0 ? stood.spot : layout.podium(won, winners.length);
        const pull = moving ? 1 - Math.exp(-pace * (won < 0 ? 12 : 4)) : 1;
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
          const near = c.placed ? pull : 1;
          c.at.x += (spot.x - c.at.x) * near;
          c.at.z += (spot.z - c.at.z) * near;
        }
        c.placed = true;
        // Unterwegs in Zugrichtung, sonst zum Fernseher hin: So bleiben alle Gesichter sichtbar.
        const wanted = stride?.yaw ?? 0;
        const turn = Math.atan2(Math.sin(wanted - c.at.yaw), Math.cos(wanted - c.at.yaw));
        c.at.yaw += turn * (moving ? 1 - Math.exp(-pace * 14) : 1);
        c.scale += ((won < 0 ? layout.figureScale(count) : layout.podiumScale) - c.scale) * pull;
        const { root } = c.figure;
        root.position.set(c.at.x, layout.tileHeight + (stride?.y ?? 0), c.at.z);
        root.scale.setScalar(c.scale);
        c.figure.update(time, pace, {
          mood: out ? "broke" : won >= 0 ? "cheer" : stride ? "hop" : s.jail !== undefined ? "jail" : "idle",
          hop: stride?.hop ?? 0,
          squash: stride?.squash ?? 0,
          yaw: c.at.yaw,
          active: game.actor === c.seat,
          online: s.online,
          moving: moving && !game.paused,
        });
      }

      board.update(game, pace, moving);
      dice.update(game.dice, game.phase === "rolling" && moving ? p : undefined);
      dice.root.visible = !winners.length;
      if (moving) mixer?.update(pace);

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

      // Neubau oder Hypothek: kurzer Blick auf das Feld, sofern gerade nichts Wichtigeres läuft.
      for (const { n, kind, tile } of game.log) {
        if (n <= heard) continue;
        heard = n;
        if (asideKinds.has(kind) && tile !== undefined) aside = { tile, left: asideS };
      }
      if (aside && (aside.left -= pace) <= 0) aside = undefined;

      // Kamera: höchstens alle 1,2 s eine neue Einstellung, damit schnelle Züge der Bots das Bild nicht reißen.
      since += dt;
      const next: Aim = moving ? aim(game, chased, aside?.tile) : { kind: "overview", key: "overview", shot: overview };
      if (next.key === view.key) view = next;
      else if (since >= minShotS) {
        view = next;
        since = 0;
      }
      const shot = view.kind === "overview" && moving ? drift(view.shot, since) : view.shot;
      const aspect = width / height;
      const room = Math.max(1, 16 / 9 / aspect); // schmalere Bilder: weiter weg
      for (const key of shotKeys)
        if (moving) spring(rig[key], shot[key], dt, halfLifeS[view.kind]);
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
      // Hängt vor der Kamera, deshalb zuletzt
      cards.update(game, (p * (game.clock?.total ?? 0)) / 1000, camera, pace, moving);
      renderer.render(scene, camera);
    }
    return { scene, draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
