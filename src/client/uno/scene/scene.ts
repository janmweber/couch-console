// UNO: 3D-Tisch am Fernseher. Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand, sondern liest die Ansicht
// und spielt nur die Bewegungen dazwischen.
import * as T from "three";
import type { Laid, UnoEvent, UnoView } from "../../../shared/uno.ts";
import { kit } from "../../hunt/models.ts";
import { track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import type { Mount } from "../../three/useScene.ts";
import * as layout from "../layout.ts";
import { dealt, ease, lerp, lift, resting, thud } from "../motion.ts";
import { loadThemes } from "../themes/registry.ts";
import {
  paletteOf,
  type Anchor,
  type EffectKind,
  type TableAnchors,
  type ThemeContext,
  type ThemeFactory,
  type ThemePart,
  type ThemeState,
} from "../themes/types.ts";
import { seatColor } from "../util.ts";
import { createCards, type CardPose } from "./cards.ts";
import { disposeRenderer, disposeTable, dropPart, type TableParts } from "./dispose.ts";
import { castFigure, type Mood } from "./figures.ts";
import { createFlights } from "./flights.ts";

export type Reading = { game: UnoView; at: number }; // at: Ankunft der Ansicht, performance.now()
type World = ReturnType<typeof build>;

const flat = -Math.PI / 2; // liegende Karte
const upright = -0.62; // Karte im Fächer, zur Kamera gekippt
const maxEffectS = 3;
const camera0 = { distance: 16.2, elevation: (48 * Math.PI) / 180, y: 1.05, z: -0.05 };

export async function prepare(plugin: string | undefined, read: () => Reading): Promise<Mount> {
  const themes = await loadThemes(plugin);
  return (canvas) => mount(canvas, themes, read);
}

function mount(canvas: HTMLCanvasElement, themes: ThemeFactory[], read: () => Reading) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const report = track("uno");
  let world: World | undefined;
  let problem: unknown = Error("Kein Theme gefunden");
  for (const theme of themes) {
    try {
      world = build(renderer, theme, read().game);
      break;
    } catch (error) {
      console.warn("UNO-Theme lässt sich nicht aufbauen", error);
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
    disposeRenderer(renderer, scene, report);
  };
}

// Effekt zu einem Ereignis. `other` ist bei Strafen und beim Aussetzen die Gegenseite.
function effectFor({ kind, amount = 0 }: UnoEvent): EffectKind | undefined {
  if (kind === "penalty") return amount >= 4 ? "plus4" : "plus2";
  if (kind === "color") return "wild";
  if (kind === "skip" || kind === "reverse" || kind === "swap" || kind === "rotate" || kind === "jump") return kind;
  if (kind === "uno" || kind === "caught" || kind === "win") return kind;
}

function build(renderer: T.WebGLRenderer, make: ThemeFactory, first: UnoView) {
  const { edition } = first;
  const scene = new T.Scene();
  const theme = make();
  const table: TableParts = { theme, scene, owned: [], kit: kit(true) };
  const dispose = () => disposeTable(table);
  try {
    renderer.toneMapping = T.NoToneMapping;
    renderer.toneMappingExposure = 1;
    const ctx: ThemeContext = {
      renderer,
      scene,
      kit: table.kit,
      edition,
      palette: paletteOf(edition),
      lighting: edition.theme.lighting,
      tableStyle: edition.theme.tableStyle,
      images: {},
      seats: first.seats.map(({ seat }) => ({ seat, color: seatColor(seat) })),
      layout,
      own(resource) {
        table.owned.push(resource);
        return resource;
      },
    };
    type Running = { part: ThemePart; left: number; broken: boolean };
    let parts: Running[] = [];
    const add = <P extends ThemePart>(part: P, left = Infinity) => {
      scene.add(part.root);
      parts.push({ part, left, broken: false });
      return part;
    };
    table.sun = add(theme.buildEnvironment(ctx)).sun;
    const anchors: TableAnchors = {
      seats: layout.seats,
      pile: layout.pile,
      discard: layout.discard,
      ...add(theme.buildTable(ctx)).anchors,
    };
    add(theme.buildDirectionRing(ctx));

    const cards = createCards(theme, edition);
    table.cards = cards;
    scene.add(cards.root);
    const stack = new T.Mesh(
      new T.BoxGeometry(layout.card.w * 0.97, 1, layout.card.h * 0.97),
      new T.MeshLambertMaterial({ color: "#efe6d2" }),
    );
    stack.castShadow = stack.receiveShadow = true;
    scene.add(stack);

    const spots = anchors.seats(first.seats.length);
    const crew = first.seats.map(({ seat, character }, i) => {
      const spot = spots[i];
      const figure = castFigure(table.kit, character);
      figure.root.position.set(spot.x, spot.y, spot.z);
      figure.root.rotation.y = spot.yaw;
      scene.add(figure.root);
      return { seat, spot, fan: layout.fan(spot), figure, mood: undefined as { is: Mood; until: number } | undefined };
    });
    const memberOf = (seat?: number) => crew.find((c) => c.seat === seat);

    const camera = new T.PerspectiveCamera(30, 16 / 9, 1, 80);
    const flights = createFlights(first);
    let last: UnoView | undefined;
    let time = 0; // steht in der Pause
    let flash = 0;
    let near = 0; // 0 ruhig, 1 herangefahren
    const middle: Anchor = { x: 0, y: layout.tableHeight, z: 0, yaw: 0 };

    // Neue Ereignisse: Mienen, Lichteffekte und das Aufblitzen des Rings
    function react(event: UnoEvent, game: UnoView, moving: boolean) {
      const who = memberOf(event.seat);
      const other = memberOf(event.other);
      const act = (is: Mood, seconds: number) => who && (who.mood = { is, until: time + seconds });
      if (event.kind === "play" || event.kind === "jump" || event.kind === "discard") act("throw", 0.4);
      if (event.kind === "swap") {
        act("throw", 0.6);
        if (other) other.mood = { is: "throw", until: time + 0.6 };
      }
      if (event.kind === "rotate") for (const c of crew) c.mood = { is: "throw", until: time + 0.6 };
      if (event.kind === "penalty" || event.kind === "caught") act("shock", 1.3);
      if (event.kind === "uno") act("cheer", 1.4);
      if (event.kind === "color" || event.kind === "reverse") flash = 1;
      const kind = effectFor(event);
      if (!kind || !moving) return;
      const central = kind === "reverse" || kind === "wild" || kind === "rotate";
      // Getroffen wird bei Strafen die Person selbst, beim Aussetzen die andere.
      const target = kind === "skip" ? other : who;
      const color = event.color ?? game.color;
      try {
        const effect = theme.onCardEffect(kind, {
          ...ctx,
          from: central ? middle : (who?.fan ?? middle),
          to: central ? undefined : target?.fan,
          color: color && edition.colors[color].hex,
          amount: event.amount,
          moving,
        });
        if (effect) add(effect, Math.min(maxEffectS, effect.seconds));
      } catch (error) {
        console.warn("UNO-Effekt ausgelassen", error);
      }
    }

    // Karte `i` von `n` im Fächer einer Person
    const local = new T.Vector3();
    const turn = new T.Euler(0, 0, 0, "YXZ");
    function inFan({ x, y, z, yaw }: Anchor, i: number, n: number): CardPose {
      const spread = Math.min(0.16, 1.15 / Math.max(1, n));
      const angle = (i - (n - 1) / 2) * spread;
      const radius = 1.5;
      local.set(Math.sin(angle) * radius, (Math.cos(angle) - 1) * radius, i * 0.006).applyEuler(turn.set(upright, yaw, 0));
      return { x: x + local.x, y: y + local.y, z: z + local.z, yaw, tilt: upright, turn: -angle, scale: layout.fanScale };
    }
    const between = (a: CardPose, b: CardPose, p: number, high: number): CardPose => {
      const q = ease(p);
      return {
        x: lerp(a.x, b.x, q),
        y: lerp(a.y, b.y, q) + lift(q, high),
        z: lerp(a.z, b.z, q),
        yaw: lerp(a.yaw, b.yaw, q),
        tilt: lerp(a.tilt, b.tilt, q),
        turn: lerp(a.turn, b.turn, q),
        scale: lerp(a.scale, b.scale, q),
      };
    };

    function draw({ now, dt, width, height, moving }: Frame, { game, at }: Reading) {
      const pace = game.paused ? 0 : dt;
      time += pace;
      if (game !== last) {
        last = game;
        for (const event of flights.read(game, time, moving)) react(event, game, moving);
      }
      flash = moving ? Math.max(0, flash - pace / 0.7) : 0;

      // Stapel, Ablage und alle Fächer
      const thick = 0.012 + game.pileCount * 0.005;
      stack.visible = game.pileCount > 0;
      stack.scale.y = thick;
      stack.position.set(anchors.pile.x, anchors.pile.y + thick / 2, anchors.pile.z);
      const onPile: CardPose = { ...anchors.pile, y: anchors.pile.y + thick + 0.004, tilt: flat, turn: 0, scale: 1 };
      if (stack.visible) cards.back(onPile);

      const elapsed = game.clock ? game.clock.total - game.clock.left + (game.paused ? 0 : now - at) : 0;
      const dealing = game.phase === "deal" && moving ? dealt(elapsed, crew.length, game.rules.startingHand) : undefined;
      const carried = flights.carried(time);
      crew.forEach(({ seat, fan }, i) => {
        const held = game.seats.find((s) => s.seat === seat)?.handCount ?? 0;
        // Wandert gerade eine Hand hierher, liegt sie noch nicht da.
        const coming = carried.some((h) => h.to === seat);
        const count = dealing ? dealing.arrived[i] : coming ? 0 : Math.max(0, held - flights.pending(seat, time));
        const n = Math.min(layout.fanMost, count);
        for (let j = 0; j < n; j++) cards.back(inFan(fan, j, n));
      });
      for (const { seat, p } of dealing?.flying ?? []) cards.back(between(onPile, inFan(crew[seat].fan, 0, 1), p, 0.7));
      for (const { seat, p } of flights.drawing(time)) {
        const who = memberOf(seat);
        if (who) cards.back(between(onPile, inFan(who.fan, 0, 1), p, 0.7));
      }
      for (const hand of carried) {
        const [from, to] = [memberOf(hand.from), memberOf(hand.to)];
        const n = Math.min(layout.fanMost, hand.count);
        if (from && to) for (let j = 0; j < n; j++) cards.back(between(inFan(from.fan, j, n), inFan(to.fan, j, n), hand.p, hand.high));
      }
      cards.flush();
      cards.discard(game.discard, ({ n }: Laid, i) => {
        const { turn: rest, dx, dz } = resting(n);
        const { x, y, z, yaw } = anchors.discard;
        const end: CardPose = { x: x + dx, y: y + 0.012 * (i + 1), z: z + dz, yaw, tilt: flat, turn: rest, scale: 1 };
        const flight = flights.play(n, time);
        if (!flight) return end;
        const from = memberOf(flight.seat);
        if (flight.p < 1 && from) return between({ ...inFan(from.fan, 0, 1), turn: rest - 2.4 }, end, flight.p, 0.9);
        return { ...end, scale: 1 + 0.05 * thud(flight.since) };
      });

      const winners = game.phase === "finished" ? (game.results ?? []).filter((r) => r.rank === 1).map((r) => r.seat) : [];
      const active = memberOf(game.actor);
      for (const c of crew) {
        const seat = game.seats.find((s) => s.seat === c.seat);
        if (c.mood && time > c.mood.until) c.mood = undefined;
        const mood: Mood = winners.includes(c.seat)
          ? "cheer"
          : !seat?.online
            ? "sleep"
            : (c.mood?.is ?? (active === c ? "turn" : "idle"));
        const eye = active && active !== c ? active.spot : middle;
        const wanted = Math.atan2(eye.x - c.spot.x, eye.z - c.spot.z) - c.spot.yaw;
        const look = Math.max(-0.8, Math.min(0.8, Math.atan2(Math.sin(wanted), Math.cos(wanted))));
        c.figure.update(time, pace, { mood, look, moving: moving && !game.paused });
      }

      const state: ThemeState = {
        t: time,
        moving: moving && !game.paused,
        phase: game.phase,
        direction: game.direction,
        color: game.color && { id: game.color, hex: edition.colors[game.color].hex },
        flash,
        penalty: game.penalty,
        actor: game.actor,
        party: game.phase === "finished",
      };
      for (const entry of parts) {
        entry.left -= pace;
        if (entry.broken) continue;
        try {
          entry.part.update?.(pace, state);
        } catch (error) {
          entry.broken = true; // nur dieser Teil ruht
          console.warn("Teil des UNO-Themes ruht", error);
        }
      }
      // Abgelaufene Effekte sofort freigeben. 
      const over = parts.filter((entry) => entry.left <= 0);
      if (over.length) {
        parts = parts.filter((entry) => entry.left > 0);
        for (const { part } of over) dropPart(table, part.root);
      }

      const close = moving && (winners.length > 0 || game.seats.some((s) => s.uno)) ? 1 : 0;
      near += (close - near) * (moving ? 1 - Math.exp(-dt * 1.8) : 1);
      const aspect = width / height;
      const d = (camera0.distance - 0.8 * near) * Math.max(1, 16 / 9 / aspect); // schmalere Bilder: weiter weg
      camera.aspect = aspect;
      camera.position.set(0, camera0.y + Math.sin(camera0.elevation) * d, camera0.z + Math.cos(camera0.elevation) * d);
      camera.lookAt(0, camera0.y, camera0.z);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    return { scene, draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
