import * as T from "three";
import type { BombView } from "../../../shared/bomb.ts";
import { colors } from "../../duel/Booths.tsx";
import { kit } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop } from "../../three/loop.ts";
import { makeBay } from "./Bays.ts";
import { buildBunker } from "./Bunker.ts";
import { frame } from "./camera.ts";
import { buildCase } from "./Case.ts";
import { bayAnchors, bays, type Region } from "./layout.ts";
import { parts } from "./parts.ts";

// TV-Szene des Bunkers. `read` liefert die öffentliche Host-Ansicht; die Szene hält keinen
// eigenen Spielzustand und ist nach einem Reconnect sofort wieder richtig.
export function mount(
  canvas: HTMLCanvasElement,
  read: () => BombView,
  plates: Map<number, HTMLElement>,
  region: () => Region,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  const report = track("bomb");
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 16 / 9, 0.1, 80);
  const k = kit();
  const p = parts();
  const bunker = buildBunker(scene, k);
  // Die Besetzung ändert sich innerhalb einer Bombe nicht (neue Bombe = neue Szene).
  const first = read();
  const count = first.team.length;
  const box = buildCase(scene, k, p, count);
  bunker.shadow(box.size.w, box.size.d);
  const bayViews = bays(count).map((b, i) => {
    const view = makeBay(p, b, colors[i % colors.length]);
    scene.add(view.group);
    return view;
  });
  const anchors = bayAnchors(count).map(([x, y, z]) => new T.Vector3(x, y, z));
  const v = new T.Vector3();
  let push = 0;
  let dim = 1;

  const stop = startLoop(
    renderer,
    ({ now, dt, width, height, moving }) => {
      const game = read();
      const t = now / 1000;
      const live = (game.phase === "armed" || game.phase === "finale") && !game.paused;
      // In den letzten 10 Sekunden schiebt sich die Kamera langsam heran.
      const pushTarget = moving && live && game.seconds <= 10 ? 1 : 0;
      push += (pushTarget - push) * Math.min(1, dt * 1.5);
      dim += ((game.paused ? 0.35 : 1) - dim) * (moving ? Math.min(1, dt * 4) : 1);
      // Ohne messbare freie Fläche (z. B. während des Umbaus) gilt die ganze Canvas.
      const r = region();
      const area = r.w > 50 && r.h > 50 ? r : { x: 0, y: 0, w: width, h: height };
      frame(camera, count, width, height, area, push);
      bunker.update(t, moving, dim);
      box.update(game, t, moving);
      game.team.forEach((m, i) => bayViews[i]?.update(m, live || game.phase === "intro"));
      renderer.render(scene, camera);
      game.team.forEach((m, i) => {
        const el = plates.get(m.seat);
        if (el && anchors[i]) place(el, project(v.copy(anchors[i]), camera, width, height));
      });
    },
    { key: read },
  );

  return () => {
    stop();
    for (const el of plates.values()) {
      el.style.removeProperty("--x");
      el.style.removeProperty("--y");
      el.style.opacity = "";
    }
    release(renderer, scene, [k, p, box], report);
  };
}
