// UNO: Karten im Raum. Alle Rücken sind eine einzige InstancedMesh, Vorderseiten entstehen erst beim Ablegen.
import * as T from "three";
import type { ColorId, Laid, PublicEdition } from "../../../shared/uno.ts";
import { canvasTexture, paint } from "../../monopoly/scene/canvas.ts";
import { cardImage, filesOf, paintBack, paintFace, type CardFiles } from "../cardImages.ts";
import { card, fanMost } from "../layout.ts";
import type { CardArt } from "../themes/types.ts";

const maxBacks = 8 * fanMost + 40;
const maxFaces = 16; // Texturen im Zwischenspeicher
const shown = 5; // sichtbare Karten auf der Ablage

// Abgerundete Karte, liegt in der xy-Ebene, Bild einmal über die ganze Fläche
function cardShape() {
  const { w, h, r } = card;
  const s = new T.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w / 2, h / 2 - r);
  s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2);
  s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w / 2, -h / 2 + r);
  s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, 1.5 * Math.PI, false);
  const geometry = new T.ShapeGeometry(s, 6);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  return geometry;
}

// Lage einer Karte: erst um die Hochachse, dann gekippt, zuletzt in der eigenen Ebene gedreht.
export type CardPose = { x: number; y: number; z: number; yaw: number; tilt: number; turn: number; scale: number };
export function place(o: T.Object3D, { x, y, z, yaw, tilt, turn, scale }: CardPose) {
  o.position.set(x, y, z);
  o.rotation.set(tilt, yaw, turn, "YXZ");
  o.scale.setScalar(scale);
}

export function createCards(art: CardArt, edition: PublicEdition, files: CardFiles) {
  const root = new T.Group();
  const shape = cardShape();
  const back = canvasTexture(paint(384, 576, (_, canvas) => paintBack(art, canvas, edition, files)));
  const backs = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ map: back, side: T.DoubleSide, toneMapped: false }), maxBacks);
  backs.frustumCulled = false;
  backs.castShadow = true;
  root.add(backs);

  // Zuletzt gebrauchte Vorderseiten stehen hinten in der Map.
  const faces = new Map<string, T.CanvasTexture>();
  function face(id: string, color?: ColorId) {
    const card = { id, color, def: edition.cards[id] };
    // Trifft ein eigenes Bild erst später ein, entsteht die Karte damit neu.
    const { full, motif } = filesOf(files, card);
    const key = `${id}:${color ?? ""}:${cardImage(full) ? 2 : cardImage(motif) ? 1 : 0}`;
    let map = faces.get(key);
    faces.delete(key);
    map ??= canvasTexture(paint(384, 576, (_, canvas) => paintFace(art, canvas, card, edition, files)));
    faces.set(key, map);
    // Auf dem Tisch liegen höchstens fünf Karten, die ältesten im Speicher sieht also niemand mehr.
    for (const [old, texture] of faces) {
      if (faces.size <= maxFaces) break;
      faces.delete(old);
      texture.dispose();
    }
    return map;
  }
  const laid = Array.from({ length: shown }, () => {
    const mesh = new T.Mesh(shape, new T.MeshBasicMaterial({ color: "#ffffff", map: back, side: T.DoubleSide, toneMapped: false }));
    mesh.castShadow = true;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });

  const dummy = new T.Object3D();
  let used = 0;
  return {
    root,
    back(pose: CardPose) {
      if (used >= maxBacks) return;
      place(dummy, pose);
      dummy.updateMatrix();
      backs.setMatrixAt(used++, dummy.matrix);
    },
    // Nach allen `back`-Aufrufen eines Bildes
    flush() {
      backs.count = used;
      backs.instanceMatrix.needsUpdate = true;
      used = 0;
    },
    discard(cards: readonly Laid[], poseOf: (card: Laid, index: number) => CardPose) {
      laid.forEach((mesh, i) => {
        const card = cards[i];
        mesh.visible = !!card;
        if (!card) return;
        mesh.material.map = face(card.card, card.color);
        place(mesh, poseOf(card, i));
      });
    },
    dispose() {
      back.dispose();
      for (const map of faces.values()) map.dispose();
      faces.clear();
    },
  };
}
