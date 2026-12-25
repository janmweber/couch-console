// Balloon Burst: Canvas über die ganze Fläche, Avatare und Schilder liegen als DOM darüber und bleiben so scharf.
import { useEffect, useRef, type CSSProperties } from "react";
import type { BalloonTvView } from "../../shared/balloon.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { hue } from "../show/parts.tsx";
import { drawBackdrop, drawStage, jolt, stageH, stageW, stations } from "./draw.ts";

// Vor der Auflösung nur, was jeder wissen darf: noch dabei oder gestoppt (Spec 4.5).
function status(game: BalloonTvView, s: BalloonTvView["seats"][number]) {
  const result = game.results?.find((r) => r.seat === s.seat);
  if (game.settled && result) return "+" + result.points;
  if (game.phase === "pump" && s.done) return "Gestoppt!";
  if (!s.online) return "Getrennt";
  return game.phase === "pump" ? "Pumpt…" : game.phase === "countdown" ? "Bereit" : "";
}

export function Stage({ game, online }: { game: BalloonTvView; online: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, online });
  latest.current = { game, online };
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let seen: BalloonTvView["clock"];
    let kept: { key: string; canvas: HTMLCanvasElement } | undefined; // die Kulisse, nur einmal gemalt
    let elapsed = 0, // ms in der Phase; steht in der Pause und ohne Verbindung
      last = performance.now(),
      id = 0;

    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const { game, online } = latest.current;
      if (game.clock && game.clock !== seen) {
        // Jede Ansicht bringt den genauen Stand der Phase mit.
        seen = game.clock;
        elapsed = seen.now - seen.phaseAt;
      } else if (online && !game.paused) elapsed += now - last;
      last = now;
      const width = el.clientWidth,
        height = el.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      const s = Math.min(width / stageW, height / stageH);
      const ox = (width - stageW * s) / 2,
        oy = (height - stageH * s) / 2;
      const left = -ox / s,
        right = stageW + ox / s;
      const style = root.current!.style;
      style.setProperty("--s", s.toFixed(4));
      style.setProperty("--x", ox.toFixed(1) + "px");
      style.setProperty("--y", oy.toFixed(1) + "px");

      const key = w + "x" + h;
      if (kept?.key !== key) {
        const copy = Object.assign(document.createElement("canvas"), { width: w, height: h });
        const back = copy.getContext("2d");
        if (back) {
          // Auf hohen Bildschirmen reicht der Himmel bis zum oberen, die Theke bis zum unteren Rand.
          back.fillStyle = "#241552";
          back.fillRect(0, 0, w, h / 2);
          back.fillStyle = "#2a1236";
          back.fillRect(0, h / 2, w, h / 2);
          back.setTransform(ratio * s, 0, 0, ratio * s, ratio * ox, ratio * oy);
          drawBackdrop(back, left, right);
        }
        kept = { key, canvas: copy };
      }
      // Der Bildstoß verschiebt Kulisse und Bühne gemeinsam. Am Rand bleibt dabei das vorige Bild stehen.
      const [jx, jy] = still.matches ? [0, 0] : jolt(game, elapsed);
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.drawImage(kept.canvas, ratio * s * jx, ratio * s * jy);
      c!.setTransform(ratio * s, 0, 0, ratio * s, ratio * (ox + s * jx), ratio * (oy + s * jy));
      drawStage({ c: c!, game, elapsed, calm: still.matches, left, right });
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);

  const spots = stations(game.seats.length);
  return (
    <div ref={root} className="bl-stage">
      <canvas ref={canvas} aria-hidden="true" />
      {game.seats.map((s, i) => {
        const { x, width } = spots[i];
        const at = { ...hue(s.seat), "--at": x, "--wide": Math.min(width - 8, 210) } as CSSProperties;
        return (
          <div key={s.seat} className="bl-station" style={at} data-off={!s.online || undefined}>
            <Avatar id={s.character} />
            <div className="bl-plate">
              <span className="show-name">{s.name}</span>
              <span className="bl-status" data-done={(game.phase === "pump" && s.done) || undefined}>
                {status(game, s)}
              </span>
              <span className="bl-sum">
                {game.rounds > 1 && <strong>{s.points.toLocaleString("de-DE")}</strong>}
                <BotTag seat={s.seat} />
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
