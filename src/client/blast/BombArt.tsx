// Die Bombe als stehendes Bild für Vorbereitung und Handy, aus demselben Zeichner wie auf der Bühne.
import { useEffect, useRef } from "react";
import { bomb } from "./motion.ts";
import { drawBomb, type Mood } from "./paint/bomb.ts";

const field = 330; // Bühneneinheiten je Seite, mit Platz für die Lunte

export function BombArt({ mood = "grin" }: { mood?: Mood }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const k = el.width / field;
    c.setTransform(k, 0, 0, k, (field / 2 - bomb.x) * k, (field - bomb.r - 12 - bomb.y) * k);
    c.clearRect(0, 0, 2 * bomb.x, 2 * bomb.x);
    drawBomb(c, { mood, look: { x: bomb.x, y: bomb.y + 300 }, heat: 0, size: 1, shake: 0, time: 0 });
  }, [mood]);
  return <canvas ref={canvas} className="bb-art" width={480} height={480} aria-hidden="true" />;
}
