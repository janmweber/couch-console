import * as T from "three";
import { maxStrikes, stageCount, type BombView } from "../../../shared/bomb.ts";
import type { Kit } from "../../hunt/models.ts";
import { caseSize, lid, lidFrame, tray } from "./layout.ts";
import type { Parts } from "./parts.ts";
import { sevenSegment } from "./segments.ts";

const olive = "#4a5a34";
const oliveDark = "#36432a";

// Aufgeklappter Hartschalenkoffer: Wanne für die Schächte, Deckel mit Countdown,
// Strike-LEDs, Zünder-Pips und Warnlicht.
export function buildCase(scene: T.Scene, k: Kit, p: Parts, count: number) {
  const { w, d } = caseSize(count);
  const wall = 0.1;
  const shell = new T.Group();
  k.box(shell, oliveDark, 0, tray.floor / 2, 0, w, tray.floor, d, true);
  k.box(shell, "#1d211c", 0, tray.floor - 0.005, 0, w - 2 * wall, 0.012, d - 2 * wall);
  k.box(shell, olive, 0, tray.height / 2, d / 2 - wall / 2, w, tray.height, wall, true);
  k.box(shell, olive, 0, tray.height / 2, -d / 2 + wall / 2, w, tray.height, wall, true);
  k.box(shell, olive, w / 2 - wall / 2, tray.height / 2, 0, wall, tray.height, d, true);
  k.box(shell, olive, -w / 2 + wall / 2, tray.height / 2, 0, wall, tray.height, d, true);
  // Schnallen und Griff vorn
  for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) {
    k.box(shell, "#a9b0b8", x, tray.height * 0.55, d / 2 + 0.03, 0.22, 0.14, 0.05);
    k.box(shell, "#6f767e", x, tray.height * 0.72, d / 2 + 0.05, 0.16, 0.05, 0.05);
  }
  k.box(shell, "#1f231d", 0, tray.height * 0.5, d / 2 + 0.07, 0.9, 0.06, 0.06, true);
  scene.add(k.batch(shell));

  // Deckel, an der Hinterkante angeschlagen und nach hinten gekippt.
  const { hinge } = lidFrame(count);
  const lidGroup = new T.Group();
  lidGroup.position.set(0, hinge.y, hinge.z);
  lidGroup.rotation.x = -lid.tilt;
  scene.add(lidGroup);
  const h = lid.height;
  const panel = new T.Group();
  k.box(panel, olive, 0, h / 2, -lid.thick / 2, w, h, lid.thick, true);
  k.box(panel, "#20241f", 0, h / 2, 0.006, w - 0.2, h - 0.2, 0.012);
  // Display-Rahmen und Typenschild
  k.box(panel, "#0b0c0e", 0, h * 0.6, 0.035, 1.45, 0.7, 0.06, true);
  k.box(panel, "#c9b26a", 0, h * 0.2, 0.02, 1.1, 0.16, 0.02);
  k.box(panel, "#2f3530", 0, h * 0.2, 0.032, 0.9, 0.05, 0.005);
  // Fassungen für LEDs
  const ledX = Math.min(w / 2 - 0.35, 1.25);
  const socket = (x: number, y: number, r: number) =>
    (k.tube(panel, "#111316", x, y, 0.02, r, 0.04).rotation.x = Math.PI / 2);
  for (let i = 0; i < maxStrikes; i++) socket(ledX + 0.05, h * (0.78 - i * 0.18), 0.085);
  for (let i = 0; i < stageCount; i++) socket(-ledX - 0.05, h * (0.78 - i * 0.18), 0.07);
  // Warnlicht-Sockel
  k.tube(panel, "#1d2024", 0, h + 0.06, -lid.thick / 2, 0.17, 0.12);
  lidGroup.add(k.batch(panel));

  const digits = sevenSegment(p, 2, 0.42, "#ff3b4e", "#1c0709");
  digits.group.position.set(0, h * 0.6, 0.07);
  lidGroup.add(digits.group);
  const ledOff = "#3a1418";
  const strikes = Array.from({ length: maxStrikes }, (_, i) =>
    p.ball(lidGroup, ledOff, ledX + 0.05, h * (0.78 - i * 0.18), 0.05, 0.06, true),
  );
  const pips = Array.from({ length: stageCount }, (_, i) =>
    p.ball(lidGroup, "#2a2e33", -ledX - 0.05, h * (0.78 - i * 0.18), 0.05, 0.05, true),
  );

  // Warnlicht: Kuppel mit eigenem Material (Farbe pro Frame) und Punktlicht.
  const domeMat = new T.MeshBasicMaterial({ color: "#5a1018", transparent: true, opacity: 0.92 });
  const dome = p.dome(lidGroup, domeMat, 0, h + 0.12, -lid.thick / 2, 0.2);
  const beacon = new T.PointLight("#ff2a3a", 0, 7, 1.4);
  beacon.position.set(0, h + 0.35, -lid.thick / 2);
  lidGroup.add(beacon);
  const red = new T.Color("#ff2a3a");
  const green = new T.Color("#36e08a");
  const dark = new T.Color("#3a0c12");

  return {
    size: { w, d },
    update(game: BombView, t: number, moving: boolean) {
      digits.set(String(Math.min(99, game.seconds)).padStart(2, "0"));
      strikes.forEach((m, i) => (m.material = p.mat(i < game.strikes ? "#ff3b4e" : ledOff, true)));
      pips.forEach((m, i) => {
        const stage = i + 1;
        const done =
          stage < game.stage ||
          (stage === game.stage &&
            (game.phase === "cleared" || game.phase === "finale" || game.outcome === "defused"));
        m.material = p.mat(done ? "#36e08a" : stage === game.stage ? "#ffbc22" : "#2a2e33", true);
      });
      // Puls: 1 Hz, in den letzten 10 s 4 Hz; aus in Pause und nach einem entschärften Zünder.
      let level = 0;
      let color = red;
      const live = (game.phase === "armed" || game.phase === "finale") && !game.paused;
      if (game.outcome === "defused") {
        level = 0.8;
        color = green;
      } else if (game.outcome === "exploded") level = 1;
      else if (live) {
        const hz = game.seconds <= 10 ? 4 : 1;
        level = moving ? 0.15 + 0.85 * Math.max(0, Math.sin(t * Math.PI * 2 * hz)) ** 2 : 0.8;
      } else if (game.phase === "intro" && !game.paused) level = 0.3;
      domeMat.color.copy(dark).lerp(color, level);
      beacon.color.copy(color);
      beacon.intensity = level * 2.2;
    },
    dispose() {
      domeMat.dispose();
    },
  };
}
