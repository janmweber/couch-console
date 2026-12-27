// Ebbe & Flut: Figur aus Cast.ts mit Beinen, Schatten, Platzring und Posen.
import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { candidate, runningLegs } from "../../studio/Cast.ts";

const scale = 0.5,
  ink = "#1d1a2c";
export const figureHeight = 3 * scale;

export type Pose = {
  t: number; // durchlaufende Zeit in s
  dt: number;
  moving: boolean;
  at: T.Vector3; // Standpunkt am Boden
  lift: number; // Höhe über dem Boden
  turn: number;
  hop: number; // 0..1 im Sprung, sonst 0
  push: number; // 0..1, stößt das Fass an
  flying: boolean; // hängt in der Luft, ohne Schatten und Ring am Boden
  cheer: boolean;
  sad: boolean;
};

export function partyFigure(k: Kit, character: number, seat: number, color: string, shade: T.Texture) {
  // Die rechte Hand gehört dem Schirm, ein Gegenstand wechselt in die linke.
  const fig = candidate(k, character, 0, true, { seat, movableHat: true, taken: ["rightHand"] });
  const { body, head, arms, gaze } = fig.parts;
  // Ohne Stuhl hat die Figur aus Cast.ts keine Beine.
  const legs = runningLegs(k, fig, ink, ink, "round");
  fig.root.scale.setScalar(scale);
  fig.root.traverse((o) => (o.castShadow = true));
  const root = new T.Group();
  root.add(fig.root);
  const flat = (geometry: T.BufferGeometry, options: T.MeshBasicMaterialParameters, y: number) => {
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...options }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    root.add(mesh);
    return mesh;
  };
  const shadow = flat(new T.PlaneGeometry(1.2, 1.2), { map: shade, opacity: 0.34 }, 0.012);
  const ring = flat(new T.RingGeometry(0.36, 0.46, 40), { color }, 0.018);

  let turn = 0;
  return {
    root,
    update({ t, dt, moving, at, lift, turn: wanted, hop, push, flying, cheer, sad }: Pose) {
      root.position.copy(at);
      // Immer den kurzen Weg herum
      const gap = Math.atan2(Math.sin(wanted - turn), Math.cos(wanted - turn));
      turn += gap * (moving ? 1 - Math.exp(-dt * 14) : 1);
      const own = t + character; // nicht alle im Gleichtakt
      const jump = cheer && moving ? Math.abs(Math.sin(own * 6)) * 0.3 : lift;
      fig.root.position.y = jump;
      fig.root.rotation.y = turn;
      fig.shortenHat?.(flying);
      shadow.visible = ring.visible = !flying;
      shadow.scale.setScalar(1 - Math.min(0.4, jump * 0.45));
      // In der Luft gestreckt, bei der Landung kurz gestaucht
      const stretch = hop ? 0.1 * Math.sin(Math.PI * hop) - 0.08 * Math.max(0, 1 - hop * 6) : 0;
      fig.root.scale.set(scale * (1 - stretch * 0.5), scale * (1 + stretch), scale * (1 - stretch * 0.5));
      body.position.y = moving ? 0.014 * Math.sin(own * 2.2) : 0;
      body.rotation.x = 0.3 * push;
      head.position.y = 2.112 + (moving ? 0.016 * Math.sin(own * 2.3) : 0);
      head.rotation.set(sad ? 0.32 : 0, 0, moving ? 0.04 * Math.sin(own) : 0);
      gaze.scale.y = sad || (moving && own % 4.3 < 0.14) ? 0.2 : 1;
      const swing = hop ? Math.sin(Math.PI * hop) : 0;
      const dangle = flying && moving ? 0.35 * Math.sin(own * 7) : 0;
      legs.forEach((leg, i) => (leg.rotation.x = (i ? 0.7 : -0.9) * swing + (i ? dangle : -dangle)));
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        // Mit einem Gegenstand hält nur die rechte Hand den Schirm, die linke streckt ihn zur Seite.
        if (flying && i && fig.wears.leftHand) arm.rotation.set(-0.5, 0, 0.9);
        else if (flying) arm.rotation.set(-2.9, 0, side * 0.2); // hält sich am Schirm fest
        else if (cheer) arm.rotation.set(-2.75, 0, side * (0.25 + (moving ? 0.2 * Math.sin(own * 13) : 0)));
        else arm.rotation.set(-0.15 - 1.3 * push - 1.2 * swing, 0, side * (0.22 + 0.5 * swing));
      });
    },
  };
}
