// UNO: 3D-Tisch am Fernseher. Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand, sondern liest die Ansicht
// und spielt nur die Bewegungen dazwischen.
import * as T from "three";
import { effect, type Laid, type UnoEvent, type UnoView } from "../../../shared/uno.ts";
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
import { createFigure, type Mood } from "./figures.ts";
import type { SceneLooks } from "../../mii/appearance.ts";
import { createFlights } from "./flights.ts";
import { loadResources, type Resources } from "./resources.ts";
import { cardShadow } from "./shade.ts";

export type Reading = { game: UnoView; at: number }; // at: Ankunft der Ansicht, performance.now()
type World = ReturnType<typeof build>;

const flat = -Math.PI / 2; // liegende Karte
const upright = -0.42; // Karte im Fächer, oben leicht zur Figur geneigt
// Alle Karten drehen sich um einen Punkt knapp unter dem Fächer, wie in einer Hand. Viele rücken enger zusammen.
const spreadOf = (n: number) => Math.min(0.17, 1.1 / Math.max(1, n));
const fanRadius = 0.42;
const maxEffectS = 3;
const camera0 = { distance: 16.2, elevation: layout.cameraElevation, y: 1.05, z: -0.05 };

// Lädt Theme und eigene Dateien. Verlässt jemand das Spiel vorher, bricht `signal` ab und alles wird wieder frei.
export async function prepare(plugin: string | undefined, read: () => Reading, signal: AbortSignal): Promise<Mount> {
  const [themes, resources] = await Promise.all([loadThemes(plugin), loadResources(read().game, signal)]);
  if (signal.aborted) {
    resources.dispose();
    throw Error("Das Spiel wurde verlassen");
  }
  return (canvas, avatars) => mount(canvas, themes, resources, read, avatars);
}

function mount(canvas: HTMLCanvasElement, themes: ThemeFactory[], resources: Resources, read: () => Reading, avatars: SceneLooks) {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    resources.dispose();
    throw error; // ohne WebGL übernimmt der 2D-Tisch
  }
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const report = track("uno");
  let world: World | undefined;
  let problem: unknown = Error("Kein Theme gefunden");
  for (const theme of themes) {
    try {
      world = build(renderer, theme, read().game, resources, avatars);
      break;
    } catch (error) {
      console.warn("UNO-Theme lässt sich nicht aufbauen", error);
      problem = error;
    }
  }
  if (!world) {
    resources.dispose();
    renderer.dispose();
    throw problem;
  }
  const { draw, dispose, scene } = world;
  const stop = startLoop(renderer, (frame) => draw(frame, read()), { maxFps: 60, key: () => read().game });
  return () => {
    stop();
    dispose();
    resources.dispose();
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

function build(renderer: T.WebGLRenderer, make: ThemeFactory, first: UnoView, resources: Resources, avatars: SceneLooks) {
  const { edition } = first;
  const scene = new T.Scene();
  const theme = make();
  const table: TableParts = { theme, scene, owned: [], kept: resources.owned, kit: kit(true, avatars) };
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
      images: resources.images,
      models: resources.models,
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

    const cards = createCards(theme, edition, resources.cards);
    table.cards = cards;
    scene.add(cards.root);
    const stack = new T.Mesh(
      new T.BoxGeometry(layout.card.w * 0.97, 1, layout.card.h * 0.97),
      new T.MeshLambertMaterial({ color: "#efe6d2" }),
    );
    stack.castShadow = stack.receiveShadow = true;
    scene.add(stack);
    // Weiche Schatten unter Stapel und Ablage, knapp über dem Filz und unter dem Rahmen
    const under = cardShadow(ctx.own, layout.card.w, layout.card.h);
    const shades = { pile: under, discard: under.clone() };
    for (const key of ["pile", "discard"] as const) {
      const { x, y, z, yaw } = anchors[key];
      shades[key].position.set(x, y - 0.004, z);
      shades[key].rotation.y = yaw;
      scene.add(shades[key]);
    }
    // Bei reduzierter Bewegung fliegt nichts: Dafür leuchtet kurz ein Rahmen um die neue Karte.
    const halo = new T.Mesh(
      new T.PlaneGeometry(layout.card.w + 0.24, layout.card.h + 0.24).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: "#fff3b0", toneMapped: false }),
    );
    halo.position.set(anchors.discard.x, anchors.discard.y, anchors.discard.z);
    halo.rotation.y = anchors.discard.yaw;
    scene.add(halo);

    const spots = anchors.seats(first.seats.length);
    const crew = first.seats.map(({ seat, character, token }, i) => {
      const spot = spots[i];
      const figure = createFigure(table.kit, character, seat, seatColor(seat), token === undefined ? undefined : resources.tokens.get(token));
      const yaw = figure.turn(spot.yaw);
      figure.root.position.set(spot.x, spot.y, spot.z);
      figure.root.rotation.y = yaw;
      scene.add(figure.root);
      // `fan` ist die Ruhelage für Effekte und Flüge, der Fächer selbst folgt den Händen.
      return { seat, spot, yaw, fan: layout.fan({ ...spot, yaw }), figure, mood: undefined as { is: Mood; until: number } | undefined };
    });
    const memberOf = (seat?: number) => crew.find((c) => c.seat === seat);

    const camera = new T.PerspectiveCamera(30, 16 / 9, 1, 80);
    const flights = createFlights(first);
    let last: UnoView | undefined;
    let time = 0; // steht in der Pause
    let flash = 0;
    let near = 0; // 0 ruhig, 1 herangefahren
    let jolt = 0; // 1 → 0, kurzes Beben nach großen Strafen
    const middle: Anchor = { x: 0, y: layout.tableHeight, z: 0, yaw: 0 };

    // Neue Ereignisse: Mienen, Lichteffekte und das Aufblitzen des Rings
    function react(event: UnoEvent, game: UnoView, moving: boolean) {
      if (event.kind === "color" || event.kind === "reverse") flash = 1;
      if (!moving) return; // Haltungen, die nach Sekunden enden, blieben sonst bis zur nächsten Ansicht stehen
      const who = memberOf(event.seat);
      const other = memberOf(event.other);
      const act = (c: typeof who, is: Mood, seconds: number) => c && (c.mood = { is, until: time + seconds });
      switch (event.kind) {
        case "play":
        case "jump":
        case "discard":
          act(who, "throw", 0.4);
          break;
        case "swap":
          act(who, "throw", 0.6);
          act(other, "throw", 0.6);
          break;
        case "rotate":
          for (const c of crew) act(c, "throw", 0.6);
          break;
        case "skip":
          act(other, "shock", 0.9);
          break;
        case "penalty":
          act(who, "shock", 1.4);
          if ((event.amount ?? 0) >= 4) {
            jolt = 1;
            if (other !== who) act(other, "cheer", 0.9);
          }
          break;
        case "caught":
          act(who, "shock", 1.6);
          act(other, "cheer", 1);
          break;
        case "uno":
        case "win":
          act(who, "cheer", 1.6);
      }

      const color = event.color ?? game.color;
      const show = (kind: EffectKind, from: Anchor = middle, to?: Anchor, amount = event.amount) => {
        try {
          const shown = theme.onCardEffect(kind, { ...ctx, from, to, color: color && edition.colors[color].hex, amount, moving });
          if (shown) add(shown, Math.min(maxEffectS, shown.seconds));
        } catch (error) {
          console.warn("UNO-Effekt ausgelassen", error);
        }
      };
      // Eine Ziehkarte wirkt schon beim Ablegen, mit der Höhe des ganzen Stapels.
      const drawn = (event.kind === "play" || event.kind === "jump") && effect(edition.cards[event.card ?? ""], "draw");
      if (drawn) show(drawn.amount >= 4 ? "plus4" : "plus2", anchors.discard, undefined, game.penalty || drawn.amount);
      const kind = effectFor(event);
      if (!kind) return;
      if (kind === "reverse" || kind === "rotate") show(kind);
      else if (kind === "wild") show(kind, anchors.discard);
      else if (kind === "jump") show(kind, who?.fan, anchors.discard);
      else if (kind === "skip" || kind === "swap") show(kind, who?.fan, other?.fan);
      else if (kind === "uno" || kind === "win") show(kind, who?.fan, who?.fan);
      else show(kind, anchors.discard, who?.fan); // Strafen und Erwischen treffen die Person selbst
    }

    // Karte `i` von `n` im Fächer einer Person
    const local = new T.Vector3();
    const turn = new T.Euler(0, 0, 0, "YXZ");
    function inFan({ x, y, z, yaw }: Anchor, i: number, n: number): CardPose {
      const middle = i - (n - 1) / 2;
      const angle = middle * spreadOf(n);
      local.set(Math.sin(angle) * fanRadius, (Math.cos(angle) - 1) * fanRadius, middle * 0.005).applyEuler(turn.set(upright, yaw, 0));
      return { x: x + local.x, y: y + local.y, z: z + local.z, yaw, tilt: upright, turn: -angle, scale: layout.fanScale };
    }
    // Fächer dort, wo die Hände der Figur gerade sind
    const palm = new T.Vector3();
    const inHand = ({ spot, yaw, fan, figure }: (typeof crew)[number]): Anchor => {
      palm.copy(figure.grip).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw);
      return { x: spot.x + palm.x, y: spot.y + palm.y, z: spot.z + palm.z, yaw: fan.yaw };
    };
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
        if (!moving) for (const c of crew) c.mood = undefined;
        for (const event of flights.read(game, time, moving)) react(event, game, moving);
      }
      flash = moving ? Math.max(0, flash - pace / 0.7) : 0;

      const winners = game.phase === "finished" ? (game.results ?? []).filter((r) => r.rank === 1).map((r) => r.seat) : [];
      const active = memberOf(game.actor ?? winners[0]); // am Ende schauen alle zur Person, die gewonnen hat
      for (const c of crew) {
        const seat = game.seats.find((s) => s.seat === c.seat);
        if (c.mood && time > c.mood.until) c.mood = undefined;
        const mood: Mood = winners.includes(c.seat)
          ? "cheer"
          : !seat?.online
            ? "sleep"
            : (c.mood?.is ?? (active === c && game.actor !== undefined ? "turn" : "idle"));
        const eye = active && active !== c ? active.spot : middle;
        const wanted = Math.atan2(eye.x - c.spot.x, eye.z - c.spot.z) - c.yaw;
        const look = Math.max(-0.8, Math.min(0.8, Math.atan2(Math.sin(wanted), Math.cos(wanted))));
        c.figure.update(time, pace, { mood, look, holding: !!seat?.handCount, moving: moving && !game.paused });
      }

      // Stapel, Ablage und alle Fächer. Erst nach den Figuren, die Karten folgen ihren Händen.
      const thick = 0.012 + game.pileCount * 0.005;
      stack.visible = shades.pile.visible = game.pileCount > 0;
      shades.discard.visible = game.discard.length > 0;
      stack.scale.y = thick;
      stack.position.set(anchors.pile.x, anchors.pile.y + thick / 2, anchors.pile.z);
      const onPile: CardPose = { ...anchors.pile, y: anchors.pile.y + thick + 0.004, tilt: flat, turn: 0, scale: 1 };
      if (stack.visible) cards.back(onPile);

      const elapsed = game.clock ? game.clock.total - game.clock.left + (game.paused ? 0 : now - at) : 0;
      const dealing = game.phase === "deal" && moving ? dealt(elapsed, crew.length, game.rules.startingHand) : undefined;
      const carried = flights.carried(time);
      crew.forEach((c, i) => {
        const { seat } = c;
        const held = game.seats.find((s) => s.seat === seat)?.handCount ?? 0;
        // Wandert gerade eine Hand hierher, liegt sie noch nicht da.
        const coming = carried.some((h) => h.to === seat);
        const count = dealing ? dealing.arrived[i] : coming ? 0 : Math.max(0, held - flights.pending(seat, time));
        const n = Math.min(layout.fanMost, count);
        const hand = inHand(c);
        for (let j = 0; j < n; j++) cards.back(inFan(hand, j, n));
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

      halo.visible = !moving && !!game.top && (game.phase === "settle" || game.phase === "choose");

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
      // Abgelaufene Effekte sofort freigeben, bei reduzierter Bewegung auch laufende.
      const over = parts.filter((entry) => entry.left <= 0 || (!moving && entry.left < Infinity));
      if (over.length) {
        parts = parts.filter((entry) => !over.includes(entry));
        for (const { part } of over) dropPart(table, part.root);
      }

      const close = moving && (winners.length > 0 || game.seats.some((s) => s.uno)) ? 1 : 0;
      near += (close - near) * (moving ? 1 - Math.exp(-dt * 1.8) : 1);
      const aspect = width / height;
      const d = (camera0.distance - 0.8 * near) * Math.max(1, 16 / 9 / aspect); // schmalere Bilder: weiter weg
      camera.aspect = aspect;
      camera.position.set(0, camera0.y + Math.sin(camera0.elevation) * d, camera0.z + Math.cos(camera0.elevation) * d);
      camera.lookAt(0, camera0.y, camera0.z);
      jolt = moving ? Math.max(0, jolt - pace / 0.45) : 0;
      camera.position.x += 0.05 * jolt * jolt * Math.sin(time * 55);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    return { scene, draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
