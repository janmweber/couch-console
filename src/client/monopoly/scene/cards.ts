// Monopoly: zwei schräge Kartenstapel und die gezogene Karte. Sie hebt ab, dreht sich zur Kamera und wächst auf die Größe
// des 2D-Overlays, das dann den scharfen Text zeigt. Zum Schluss legt sie sich unter den Stapel (Spec 7.2).
import * as T from "three";
import type { DeckId, MonopolyView } from "../../../shared/monopoly.ts";
import { keepOut } from "../layout.ts";
import { clamp, smooth } from "../motion.ts";
import { cover, write } from "../themes/classic-city/faces.ts";
import type { ThemeContext } from "../themes/types.ts";
import { canvasTexture, paint } from "./canvas.ts";
import type { Resources } from "./resources.ts";

const [width, height] = [1.56, 1.02];
const riseS = 0.55;
const fallS = 0.45;
const topY = 0.18; // Oberkante des Stapels
const reach = 6; // so weit vor der Kamera hängt die Karte
const grown = 1.83; // deckt sich mit .mn-draw bei 30° Blickwinkel
const tilt = { chance: 0.4, chest: -0.4 };
const decks = ["chance", "chest"] as const;

export function createCards(ctx: ThemeContext, pictures: Resources["cards"]) {
  const { edition, palette, kit: k } = ctx;
  const root = new T.Group();
  const looks: Record<DeckId, { sign: string; color: string }> = {
    chance: { sign: "?", color: palette.accent },
    chest: { sign: "★", color: "#6fb7e0" },
  };

  const flat = ctx.own(new T.PlaneGeometry(width, height));
  const lying = ctx.own(new T.PlaneGeometry(width, height).rotateX(-Math.PI / 2));
  const make = (deck: DeckId) => {
    const { sign, color } = looks[deck];
    const label = edition.labels[deck];
    const back = canvasTexture(
      paint(480, 314, (c) => {
        const picture = pictures[deck];
        if (picture) return cover(c, picture, 0, 0, 480, 314);
        c.fillStyle = color;
        c.fillRect(0, 0, 480, 314);
        c.strokeStyle = "#fffaf0";
        c.lineWidth = 10;
        c.strokeRect(18, 18, 444, 278);
        c.fillStyle = "#2b2135";
        write(c, sign, 240, 130, 200, 170, 900);
        write(c, label, 240, 250, 410, 44);
      }),
    );
    // Vorderseite wie das Overlay: heller Grund, Rahmen in der Stapelfarbe, Überschrift
    const front = canvasTexture(
      paint(480, 314, (c) => {
        c.fillStyle = "#fffaf0";
        c.fillRect(0, 0, 480, 314);
        c.strokeStyle = deck === "chance" ? "#ffb13b" : color;
        c.lineWidth = 16;
        c.strokeRect(8, 8, 464, 298);
        c.fillStyle = "#1c1a24";
        write(c, label, 240, 90, 400, 26);
        c.globalAlpha = 0.14;
        write(c, sign, 240, 200, 200, 130, 900);
        c.globalAlpha = 1;
      }),
    );
    return {
      back: ctx.own(new T.MeshLambertMaterial({ map: ctx.own(back), toneMapped: false })),
      front: ctx.own(new T.MeshBasicMaterial({ map: ctx.own(front), toneMapped: false })),
    };
  };
  const faces: Record<DeckId, ReturnType<typeof make>> = { chance: make("chance"), chest: make("chest") };

  for (const deck of decks) {
    const { x, z } = keepOut[deck];
    const pile = new T.Group();
    const paper = new T.Group();
    for (let i = 0; i < 5; i++)
      k.box(paper, i % 2 ? "#e9dfc8" : "#fffaf0", 0.012 * Math.sin(i * 2.3), 0.03 + i * 0.03, 0.012 * Math.cos(i * 1.7), 1.6, 0.028, 1.06);
    k.batch(paper);
    paper.traverse((o) => (o.castShadow = o.receiveShadow = true));
    const top = new T.Mesh(lying, faces[deck].back);
    top.position.y = 0.168;
    top.receiveShadow = true;
    pile.add(paper, top);
    pile.position.set(x, 0.012, z);
    pile.rotation.y = tilt[deck];
    root.add(pile);
  }

  // Die gezogene Karte. Lokal zeigt +z zur Vorderseite.
  const flying = new T.Group();
  const body = new T.Mesh(
    ctx.own(new T.BoxGeometry(width, height, 0.012)),
    ctx.own(new T.MeshLambertMaterial({ color: "#f3ead6" })),
  );
  const front = new T.Mesh(flat, faces.chance.front);
  front.position.z = 0.0075;
  const back = new T.Mesh(flat, faces.chance.back);
  back.position.z = -0.0075;
  back.rotation.x = Math.PI; // so steht die Rückseite auf dem Stapel aufrecht
  flying.add(body, front, back);
  flying.visible = false;
  root.add(flying);

  const start = new T.Vector3();
  const lies = new T.Quaternion();
  const hold = new T.Vector3();
  const shift = new T.Vector3();
  let shown = 0; // Nummer der Karte, die gerade unterwegs ist
  let deck: DeckId = "chance";
  let rise = 0; // 0 liegt auf dem Stapel, 1 hängt vor der Kamera
  return {
    root,
    // `age`: Sekunden seit Beginn der Phase. Die Kamera muss für dieses Bild schon stehen.
    update({ phase, card }: MonopolyView, age: number, camera: T.PerspectiveCamera, dt: number, moving: boolean) {
      const open = phase === "card" ? card : undefined;
      // Ohne Bewegung zeigt das Overlay die Karte allein.
      if (!moving || (!open && !shown)) {
        shown = rise = 0;
        flying.visible = false;
        return;
      }
      if (open) {
        if (shown !== open.n) {
          shown = open.n;
          deck = open.deck;
          front.material = faces[deck].front;
          back.material = faces[deck].back;
          lies.setFromEuler(new T.Euler(Math.PI / 2, tilt[deck], 0, "YXZ"));
        }
        rise = clamp(age / riseS);
      } else {
        rise -= dt / fallS;
        if (rise <= 0) {
          shown = rise = 0;
          flying.visible = false;
          return;
        }
      }
      const e = smooth(rise);
      const { x, z } = keepOut[deck];
      // Hinauf von oben, zurück unter den Stapel
      start.set(x, open ? topY : 0.03, z);
      const fit = Math.min(1, camera.aspect / (16 / 9));
      camera.getWorldDirection(hold).multiplyScalar(reach).add(camera.position);
      hold.add(shift.set(0, -0.17, 0).applyQuaternion(camera.quaternion));
      flying.position.lerpVectors(start, hold, e);
      flying.position.y += 0.6 * Math.sin(Math.PI * e);
      flying.quaternion.slerpQuaternions(lies, camera.quaternion, e);
      flying.scale.setScalar(1 + (grown * fit - 1) * e);
      body.castShadow = e < 0.5;
      flying.visible = true;
    },
  };
}
