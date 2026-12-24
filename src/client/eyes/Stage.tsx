// Augen auf!: Bühne mit Vorhang. Der Vorhang liegt als DOM über dem Bild und bleibt zu, bis die Szene dahinter steht.
import { useEffect, useRef, useState } from "react";
import type { EyesAction, EyesView } from "../../shared/eyes.ts";
import { useScene } from "../three/useScene.ts";
import { createClock } from "./clock.ts";
import type { Show } from "./scene/scene.ts";

const closing = 500; // so lange ist beim Zuziehen noch etwas zu sehen

export default function Stage({
  game,
  online,
  send,
}: {
  game: EyesView;
  online: boolean;
  send: (action: EyesAction) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [clock] = useState(createClock);
  const [built, setBuilt] = useState("");
  const shown = useRef<Omit<Show, "elapsed" | "hidden">>(undefined);
  const { phase, stage, reveal, paused } = game;

  // In answer schickt der Server keinen Plan: Das letzte Bild bleibt hinter dem Vorhang stehen. Im Vergleich entsteht
  // Szene B, sobald der Vorhang zu ist, und für die Auflösung stehen beide Szenen bereit.
  const scene = reveal?.scene;
  const round = game.id + "/" + game.round;
  if (stage) shown.current = { key: round + (stage.beat === "a" ? "" : "/b"), plan: stage.plan };
  else if (scene) shown.current = { key: round + (scene.b ? "/ab" : ""), plan: scene.a, after: scene.b, target: scene.target };
  const seen = useRef<EyesView>(undefined);
  if (seen.current !== game || !online) {
    seen.current = game;
    const elapsed = stage?.elapsed ?? reveal?.scene?.elapsed;
    const still = phase !== "watch" && phase !== "reveal";
    if (elapsed !== undefined) clock.set(game.step + (stage?.beat ?? ""), online ? elapsed : clock.now(), still || !!paused || !online);
  }

  const mode = useScene(
    canvas,
    () =>
      import("./scene/scene.ts").then(
        ({ mount }) =>
          (el: HTMLCanvasElement) =>
            mount(
              el,
              layer.current!,
              () =>
                shown.current && {
                  ...shown.current,
                  elapsed: clock.now,
                  hidden: () => performance.now() - closedAt.current > closing,
                },
              setBuilt,
            ),
      ),
    "Augen auf!",
  );
  const ready = mode === "fallback" || (!!shown.current && built === shown.current.key);
  const open = ready && ((phase === "watch" && !paused && stage?.beat !== "cut") || phase === "reveal");
  const closedAt = useRef(Infinity);
  if (open) closedAt.current = Infinity;
  else if (closedAt.current === Infinity) closedAt.current = performance.now();

  useEffect(() => {
    if (phase === "intro" && ready && online) send({ type: "ready" });
  }, [phase, game.step, ready, online]);

  return (
    <div className="ey-frame" data-small={phase === "reveal" || undefined} data-open={open || undefined} data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={layer} className="ey-anchors" aria-hidden="true" />
      {mode === "fallback" && (
        <p className="ey-nogl">Dieser Browser zeigt keine 3D-Bilder. Bitte WebGL einschalten und die Seite neu laden.</p>
      )}
      <div className="ey-curtain" aria-hidden="true">
        <span />
        <span />
      </div>
    </div>
  );
}
