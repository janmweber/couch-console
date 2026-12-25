// Perfect Slice: eine Zeichenfläche mit Figur, Vorschau und Schnitt, für Fernseher und Handy. Figur, Hälften und Schatten
// werden einmal gemalt, danach kopiert jedes Bild nur noch fertige Ebenen. So bleiben auch acht Karten flüssig.
import { field, type SliceFigure, type SliceLine, type SliceResult } from "../../shared/slice.ts";
import { ink } from "./art.ts";
import { apart, poseAt, tilt } from "./motion.ts";
import { axes, clipSide, paintFigure, paintLine, place } from "./paint.ts";

type Ctx = CanvasRenderingContext2D;
type Piece = { image: HTMLCanvasElement; shadow: HTMLCanvasElement };
export type Scene = NonNullable<ReturnType<typeof createScene>>;

export function createScene(canvas: HTMLCanvasElement, figure: SliceFigure, color: string) {
  const ctx = place(canvas);
  if (!ctx) return;
  const base = ctx.getTransform();
  const back = base.inverse();

  const layer = (paint: (x: Ctx) => void) => {
    const image = document.createElement("canvas");
    image.width = canvas.width;
    image.height = canvas.height;
    const x = image.getContext("2d")!;
    x.setTransform(base);
    x.lineCap = x.lineJoin = "round";
    paint(x);
    return image;
  };
  // Nur der weiche Schatten: Das Original liegt außerhalb der Ebene.
  const piece = (paint: (x: Ctx) => void): Piece => {
    const image = layer(paint);
    const shadow = layer((x) => {
      x.resetTransform();
      x.shadowColor = "#1f0f06";
      x.shadowBlur = 20 * base.a;
      x.shadowOffsetX = image.width * 2;
      x.drawImage(image, -image.width * 2, 0);
    });
    return { image, shadow };
  };

  const whole = piece((x) => paintFigure(x, figure));
  let halves: { key: string; pieces: { side: 1 | -1; piece: Piece }[] } | undefined;
  const halvesOf = (line: SliceLine) => {
    const key = line.join();
    if (halves?.key !== key)
      halves = {
        key,
        pieces: ([1, -1] as const).map((side) => ({
          side,
          piece: piece((x) => {
            x.save();
            clipSide(x, line, side);
            paintFigure(x, figure);
            x.restore();
            // Schnittkante, nur wo Figur ist: heller Streifen und außen dieselbe Kontur wie ringsum. Ohne sie verschwänden
            // helle Figuren im Papier der Karte.
            x.globalCompositeOperation = "source-atop";
            paintLine(x, line, "#fff3dc", { width: 44, dash: false, rim: false });
            paintLine(x, line, ink, { width: 20, dash: false, rim: false });
          }),
        })),
      };
    return halves.pieces;
  };

  const clear = () => {
    ctx.resetTransform();
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(base);
  };
  // Erst alle Schatten, dann alle Teile, sonst fiele ein Schatten auf die andere Hälfte.
  const put = (parts: { piece: Piece; move?: () => void }[], lift = 0) => {
    for (const kind of ["shadow", "image"] as const)
      for (const { piece, move } of parts) {
        ctx.save();
        if (kind === "shadow") {
          ctx.globalAlpha = 0.5;
          ctx.translate(6 + lift * 5, 12 + lift * 12);
        }
        move?.();
        ctx.transform(back.a, back.b, back.c, back.d, back.e, back.f);
        ctx.drawImage(piece[kind], 0, 0);
        ctx.restore();
      }
  };

  return {
    whole() {
      clear();
      put([{ piece: whole }]);
    },
    preview(line: SliceLine, faint: boolean) {
      this.whole();
      paintLine(ctx, line, color, { faint });
    },
    // `t`: ms seit dem Fallen der Klinge, Infinity für das fertige Bild
    cut(line: SliceLine, outcome: SliceResult["outcome"], t: number) {
      const { blade, glow, open } = poseAt(t);
      const { dx, dy, nx, ny } = axes(line);
      // Fußpunkt der Feldmitte auf der Linie: Darum kippen die Hälften.
      const off = (line[0] - field / 2) * nx + (line[1] - field / 2) * ny;
      const [x, y] = [field / 2 + nx * off, field / 2 + ny * off];
      clear();
      if (t >= 0 && blade === undefined) paintLine(ctx, line, color, { dash: false });
      if (outcome !== "cut" || !open) put([{ piece: whole }]);
      else
        put(
          halvesOf(line).map(({ side, piece }) => ({
            piece,
            move() {
              ctx.translate(x + nx * side * apart * open, y + ny * side * apart * open);
              ctx.rotate(side * tilt * open);
              ctx.translate(-x, -y);
            },
          })),
          open,
        );
      if (glow && blade === undefined) {
        ctx.globalAlpha = glow;
        paintLine(ctx, line, "#ffffff", { width: 10, dash: false, rim: false });
        ctx.globalAlpha = 1;
      }
      if (blade !== undefined) {
        const reach = field * 0.62;
        const head = -reach + blade * reach * 2.4;
        const tail = head - reach * 0.9;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(x + dx * tail, y + dy * tail);
        ctx.lineTo(x + dx * head + nx * 13, y + dy * head + ny * 13);
        ctx.lineTo(x + dx * (head + 60), y + dy * (head + 60));
        ctx.lineTo(x + dx * head - nx * 13, y + dy * head - ny * 13);
        ctx.closePath();
        // Kontur, sonst wäre die Klinge auf den Papierkarten nicht zu sehen
        ctx.strokeStyle = ink;
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.fill();
      }
    },
  };
}
