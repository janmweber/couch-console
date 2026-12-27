import type { SceneLooks } from "../../mii/appearance.ts";
// Ebbe & Flut: 3D-Brett am TV (Spec 4.1 und 4.2). Wird per import() geladen, nie auf Handys. Hält keinen Spielzustand,
// sondern liest die Ansicht und spielt zwischen zwei Schritten nur die Zeit weiter. Figuren, Fass, Perle, Kamera und Schilder
// sind für alle Bretter gleich, die Kulisse kommt über `CreateStage`.
import * as T from "three";
import { fieldOf, miniOf, nextOf, ranking, rollMs, secondMs, type PartyView } from "../../../shared/party.ts";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { fxOf, joltAt, type Places } from "../fx.ts";
import { centerOf, clamp, createTimeline, driftAt, groundOf, smooth, standOf, walkerAt, whirlAt } from "../motion.ts";
import { seatColor } from "../parts.tsx";
import { createCharms, createWhirl } from "./Charms.ts";
import { figureHeight, partyFigure } from "./Figures.ts";
import { createFx } from "./Fx.ts";
import { createBarrel, createShrine } from "./Props.ts";
import type { CreateStage } from "./stage.ts";

// Wer sich gerade freut oder ärgert
function happy({ phase, effect, active, duel, bonus, awards, seats }: PartyView, seat: number) {
  const own = seat === active;
  if (phase === "finished") return ranking(seats).some((r) => r.place === 1 && r.who.seat === seat);
  if (phase === "pearl" || phase === "shop") return own;
  if (phase === "tower") return own && effect?.kind === "tower" && (effect.taken || effect.level > effect.was);
  if (phase === "clash") return duel?.winner === seat;
  if (phase === "payout") return !!bonus?.ranks?.some((r) => r.seat === seat && r.place === 1 && r.score > 0);
  if (phase === "awards") return !!awards?.at(-1)?.seats.includes(seat);
  if (phase !== "field" && phase !== "item") return false;
  if (effect?.kind === "rain") return true;
  if (effect?.kind === "steal" || effect?.kind === "raid") return effect.blocked ? effect.from === seat : own;
  if (effect?.kind === "curse") return effect.blocked && effect.target === seat;
  return own && (effect?.kind === "gift" || effect?.kind === "shield");
}
function gloomy({ phase, effect, active, duel }: PartyView, seat: number) {
  if (phase === "clash") return !!duel?.winner && duel.winner !== seat && duel.seats.includes(seat);
  if (phase !== "field" && phase !== "item") return false;
  if (effect?.kind === "coins") return seat === active && effect.amount < 0;
  if (effect?.kind === "steal" || effect?.kind === "raid") return seat === (effect.blocked ? effect.seat : effect.from);
  return effect?.kind === "curse" && !effect.blocked && effect.target === seat;
}

// painted: einmal, sobald das erste Bild wirklich steht
export function mount(
  canvas: HTMLCanvasElement,
  layer: HTMLElement,
  read: () => PartyView,
  createStage: CreateStage,
  avatars: SceneLooks,
  painted: () => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const scene = new T.Scene();
  const report = track("party", { signal: avatars.signal, renderer, root: scene });
  const stage = createStage(renderer, scene, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const elevation = (stage.lens.elevation * Math.PI) / 180,
    azimuth = ((stage.lens.azimuth ?? 0) * Math.PI) / 180;
  const camera = new T.PerspectiveCamera(stage.lens.fov, 16 / 9, 0.5, 160);

  const k = kit(true, avatars);
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#2b1a10");
    g.addColorStop(1, "#2b1a1000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  // Das zweite Fass rollt nur beim Doppelfass.
  const barrels = [createBarrel(), createBarrel()];
  for (const { root } of barrels) root.rotation.y = azimuth; // Die Zahl zeigt immer zur Kamera.
  const charms = createCharms();
  const whirl = createWhirl();
  const fx = createFx();
  const shrine = stage.shrine && createShrine(stage.pedestal, read().board.id === "island");
  const ringLook = new T.MeshBasicMaterial({ color: "#ffd23f", toneMapped: false });
  const ringShape = new T.RingGeometry(0.84, 1.04, 44).rotateX(-Math.PI / 2);
  const choices = [0, 1].map(() => new T.Mesh(ringShape, ringLook)); // mögliche Wege an einer Abzweigung
  scene.add(stage.root, ...barrels.map((b) => b.root), whirl.root, fx.root, ...choices);
  if (shrine) scene.add(shrine.root);

  // Die Mitspieler stehen ab „Los geht’s“ fest, erst danach wird die Szene gemountet.
  const cast = read().seats.map(({ seat, character }) => {
    const figure = partyFigure(k, character, seat, seatColor(seat), shade);
    const charm = charms.guest();
    scene.add(figure.root, charm.root);
    return { seat, figure, charm, at: new T.Vector3(), tag: layer.querySelector<HTMLElement>(`[data-seat="${seat}"]`) };
  });
  const steps = layer.querySelector<HTMLElement>(".mp-steps");
  const signs = (stage.signs ?? []).map(({ key, at }) => ({ at, el: layer.querySelector<HTMLElement>(`[data-sign="${key}"]`) }));

  const clock = createTimeline();
  const goal = new T.Vector3(),
    v = new T.Vector3();
  const eye = { ...stage.wide };
  let fresh = true;
  let told = false;
  let feast: number | undefined; // Beginn der Siegerehrung im Endstand. Dort steht die Uhr des Servers.
  const spotOf = ({ x, y, z }: T.Vector3) => ({ x, y, z });
  const places: Places = {
    seat: (seat) => spotOf(cast.find((c) => c.seat === seat)!.at),
    pearl: (node) => stage.shrine?.(node) ?? centerOf(read().board.id, node),
  };

  // Worauf die Kamera schaut.
  function focus(game: PartyView, since: number) {
    const own = cast.find((c) => c.seat === game.active)?.at;
    const special = stage.shot(game, since, own);
    if (special) return special;
    const { effect } = game;
    if (effect && (game.phase === "item" || game.phase === "field")) {
      if (effect.kind === "swap" || effect.kind === "rain" || effect.kind === "dues") return stage.wide;
      // Bei Klau und Fluch gehören beide ins Bild.
      const target = effect.kind === "steal" ? effect.from : effect.kind === "curse" ? effect.target : undefined;
      const other = cast.find((c) => c.seat === target)?.at;
      if (own && other) return own.distanceTo(other) > 7 ? stage.wide : stage.follow(v.copy(own).lerp(other, 0.5));
    }
    if (!own || game.phase === "round" || game.phase === "finished" || game.asking === "path") return stage.wide;
    return stage.follow(own);
  }

  function draw({ now, dt, width, height, moving }: Frame) {
    const game = read();
    if (miniOf(game)) return; // Ein Minispiel liegt darüber, die Szene bleibt stehen.
    const t = now / 1000;
    const live = moving && !game.paused;
    const since = clock(game, now); // ms in dieser Phase
    const { phase, effect } = game;
    const board = game.board.id;
    let walking: { left: number } | undefined;

    for (const c of cast) {
      const who = game.seats.find((s) => s.seat === c.seat)!;
      const walker = walkerAt(game, who, since);
      const drift = moving ? driftAt(game, who, since) : undefined;
      const stand = standOf(game, who, false);
      if (walker) {
        c.at.set(walker.x, walker.y, walker.z);
        walking = walker;
      } else {
        const { x, y, z } = drift ?? stand;
        c.at.lerp(goal.set(x, y, z), fresh || !moving || drift?.exact ? 1 : 1 - Math.exp(-dt * (drift ? 20 : 9)));
      }
      const active = c.seat === game.active;
      const push = active && phase === "roll" && moving ? Math.sin(Math.PI * clamp(since / 320)) : 0;
      const rolls = active && (phase === "turn" || phase === "roll");
      c.figure.update({
        t,
        dt,
        moving: live,
        at: c.at,
        lift: walker && moving ? walker.lift : (drift?.lift ?? 0),
        turn: walker?.turn ?? drift?.turn ?? (rolls ? stage.barrel(who.at).turn : azimuth),
        hop: walker && moving ? walker.hop : 0,
        push,
        flying: drift?.flying ?? false,
        cheer: happy(game, c.seat),
        sad: gloomy(game, c.seat) || (!!drift && effect?.kind === "rumble"),
      });
      c.charm.update(c.at, walker && moving ? walker.lift : (drift?.lift ?? 0), who.shield, who.cursed, t, dt, live);
    }

    const active = cast.find((c) => c.seat === game.active);
    barrels.forEach((barrel, i) => {
      const value = phase === "roll" ? game.dice?.[i] : undefined;
      barrel.root.visible = !!active && (value !== undefined || (phase === "turn" && i === 0));
      if (!active || !barrel.root.visible) return;
      const beside = stage.barrel(game.seats.find((s) => s.seat === game.active)!.at);
      // Das zweite Fass liegt auf der anderen Seite der Figur.
      const side = i ? -1 : 1;
      goal.set(active.at.x + side * beside.x, active.at.y, active.at.z + side * beside.z);
      // Vor dem Wurf liegt immer dieselbe Zahl oben, das Ergebnis kennt der Fernseher erst danach.
      if (value === undefined) return barrel.update(goal, 1, 1, live ? 0.05 * Math.abs(Math.sin(t * 3)) : 0);
      const spun = clamp((since - 120 - i * secondMs) / (rollMs - 420));
      barrel.update(goal, value, moving ? 1 - (1 - spun) ** 3 : 1, moving ? 0.35 * Math.abs(Math.sin(spun * 9)) * (1 - spun) : 0);
    });

    const vortex = moving ? whirlAt(game, since) : undefined;
    whirl.update(vortex?.at, vortex?.open ?? 0, t);

    // Beim Kauf erlischt die Perle. Hat sie einen neuen Platz, versinkt das Podest und taucht dort wieder auf, sonst
    // leuchtet sie an derselben Stelle neu auf.
    if (shrine && stage.shrine && game.pearl) {
      const sale = phase === "pearl" && effect?.kind === "pearl" && moving ? effect : undefined;
      const gone = !!sale && since < 1_250;
      const { x, y, z } = stage.shrine(gone ? sale.from : game.pearl);
      const open = !sale ? 1 : gone ? 1 - smooth((since - 300) / 400) : smooth((since - 1_750) / 450);
      const up = !sale || sale.from === sale.to ? 1 : gone ? 1 - smooth((since - 750) / 450) : smooth((since - 1_300) / 450);
      shrine.update(x, y, z, open, up, t, live);
    }

    const ways = game.asking === "path" && active ? nextOf(game.board, game.seats.find((s) => s.seat === game.active)!.at) : [];
    choices.forEach((ring, i) => {
      ring.visible = !!ways[i];
      if (!ways[i]) return;
      const { x, z } = fieldOf(board, ways[i]);
      ring.position.set(x, groundOf(board, ways[i]) + 0.03, z);
      ring.scale.setScalar(live ? 1 + 0.07 * Math.sin(t * 5) : 1);
    });

    stage.update(game, { t, dt: game.paused ? 0 : dt, since, moving: live, snap: fresh || !moving, guests: cast.map((c) => c.at) });

    const aspect = width / height;
    const aim = moving ? focus(game, since) : stage.wide;
    const pull = fresh || !moving ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const axis of ["x", "y", "z", "d"] as const) eye[axis] += (aim[axis] - eye[axis]) * pull;
    const d = eye.d * Math.max(1, 16 / 9 / aspect);
    camera.aspect = aspect;
    const shake = live ? Math.max(stage.shake(game, since), joltAt(game, since)) : 0;
    const sway = shake * Math.sin(now * 0.071),
      bob = shake * Math.sin(now * 0.093 + 1);
    const away = Math.cos(elevation) * d;
    camera.position.set(eye.x + sway + Math.sin(azimuth) * away, eye.y + bob + Math.sin(elevation) * d, eye.z + Math.cos(azimuth) * away);
    camera.lookAt(eye.x + sway, eye.y + bob, eye.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (phase === "finished") feast ??= now;
    fx.update(fxOf(game, feast === undefined ? since : now - feast, places, !moving), camera);
    renderer.render(scene, camera);
    if (!told) {
      told = true;
      requestAnimationFrame(painted); // einen Bildwechsel später, dann ist das erste Bild auf dem Schirm
    }

    for (const { seat, at, tag } of cast) {
      if (!tag) continue;
      const point = project(v.set(at.x, at.y + figureHeight + 0.15, at.z), camera, width, height);
      // Auf einem gemeinsamen Feld stapeln sich die Schilder, sonst verdecken sie einander.
      const who = game.seats.find((s) => s.seat === seat)!;
      if (game.walk?.seat !== seat)
        point.y -= 0.045 * height * game.seats.filter((s) => s.at === who.at && s.seat < seat && s.seat !== game.walk?.seat).length;
      place(tag, point);
    }
    for (const { at, el } of signs) {
      if (!el) continue;
      const point = project(v.copy(at), camera, width, height);
      // In der Nahaufnahme kann ein Schild unter das Banner und die oberen Karten geraten, dann bleibt es weg.
      if (point.y < 0.185 * height) point.visible = false;
      place(el, point);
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
    release(renderer, scene, [k, shade, stage, fx], report);
  };
}
