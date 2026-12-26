import type { SceneLooks } from "../mii/appearance.ts";
import * as T from "three";
import { kit } from "../hunt/models.ts";
import { buildBar } from "../tavern/scene/Bar.ts";
import { Rig, type Shot } from "../tavern/scene/Camera.ts";
import { overviewDistance, seatSpot, tableTop } from "../tavern/scene/layout.ts";
import { patron, type Patron } from "../tavern/scene/Patrons.ts";
import { place, project } from "../three/anchors.ts";
import { release, track } from "../three/dispose.ts";
import { startLoop, type Frame } from "../three/loop.ts";

// Die Spelunke als leerer Spieltisch: Raum, Tisch, Lampe, Gäste, Kamera, Renderschleife und Aufräumen.
// Kennt keine Spielregeln. Die Bausteine gehören der Kneipe (tavern/scene) und werden hier nur benutzt.
export type Guest = { seat: number; angle: number; patron: Patron };
export type Look = {
  shot: Shot;
  tint?: number; // dunkelt den Raum ab, 0…1
  shake?: number;
  mood?: { red: number; flicker: number }; // Lampe: Rotstich und unruhiges Pendeln
  plates?: boolean; // Namensschilder über den Köpfen zeigen
};

export function openRoom(
  canvas: HTMLCanvasElement,
  {
    name,
    avatars,
    seats,
    plates,
    panel = 0,
  }: {
    name: string;
    avatars: SceneLooks;
    seats: { seat: number; character: number; color: string }[];
    plates?: Map<number, HTMLElement>; // je Platz, per --x/--y positioniert
    panel?: number; // Anteil der Breite rechts, den das HUD belegt
  },
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  const report = track(name, { signal: avatars.signal, renderer, root: scene });
  const camera = new T.PerspectiveCamera(28, 16 / 9, 0.1, 80);
  const rig = new Rig(camera);
  const scenery = kit();
  const figures = kit(true, avatars);
  const bar = buildBar(scene, scenery);
  // Neben dem HUD steht die Kamera weiter weg als in der Kneipe: dünnerer Dunst, sonst versinken die Gäste.
  scene.fog = new T.FogExp2("#070403", 0.03);
  // Zusätzliches Frontlicht, damit Figuren und Tisch auch aus drei Metern lesbar sind.
  const front = new T.DirectionalLight("#ffdcb0", 0);
  front.position.set(0, 7, 9);
  scene.add(front);

  const guests: Guest[] = seats.map((s, i) => {
    const spot = seatSpot(i, seats.length);
    const p = patron(figures, s.character, spot.angle, s.color, s.seat);
    p.root.position.set(spot.x, 0, spot.z);
    scene.add(p.root);
    return { seat: s.seat, angle: spot.angle, patron: p };
  });

  const owned: { dispose(): void }[] = [scenery, figures];
  const v = new T.Vector3();
  let stop: (() => void) | undefined;

  return {
    scene,
    kit: figures,
    guests,
    light(level: number) {
      front.intensity = level;
    },
    // Kameraeinstellung mit allen Gästen im Bild; oben bleibt Platz für eine HUD-Zeile.
    overview(): Shot {
      return {
        target: new T.Vector3(0, tableTop + 1.1, 0.2),
        distance: overviewDistance(camera.aspect * (1 - panel), seats.length) * 0.9,
        elevation: (40 * Math.PI) / 180,
        azimuth: 0,
      };
    },
    // Wird beim Verlassen mit freigegeben (Karten-, Würfel-Baukästen …).
    own<R extends { dispose(): void }>(resource: R) {
      owned.push(resource);
      return resource;
    },
    // `draw` bewegt die Spielteile und liefert die Kameraeinstellung des Bildes.
    start(draw: (frame: Frame) => Look, key?: () => unknown) {
      stop = startLoop(
        renderer,
        (frame) => {
          const { now, dt, width, height, resized, moving } = frame;
          if (resized || !camera.view)
            // Tischmitte in die freie Fläche links vom HUD rücken.
            camera.setViewOffset(width, height, (panel * width) / 2, 0, width, height);
          const look = draw(frame);
          rig.update(look.shot, dt, moving, look.shake ?? 0);
          bar.update(moving ? now / 1000 : 0, moving, look.tint ?? 0, look.mood);
          renderer.render(scene, camera);
          for (const g of guests) {
            const el = plates?.get(g.seat);
            if (!el) continue;
            g.patron.head.getWorldPosition(v).y += 0.85;
            const point = project(v, camera, width, height);
            place(el, { ...point, visible: point.visible && !!look.plates });
          }
        },
        { key },
      );
    },
    dispose() {
      stop?.();
      for (const el of plates?.values() ?? []) {
        el.style.removeProperty("--x");
        el.style.removeProperty("--y");
        el.style.opacity = "";
      }
      release(renderer, scene, owned, report);
    },
  };
}
export type Room = ReturnType<typeof openRoom>;
