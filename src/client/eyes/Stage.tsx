// Augen auf!: Bühne mit Vorhang. Der Vorhang liegt als DOM über dem Bild und bleibt zu, bis die Szene dahinter steht.
import { useEffect, useRef, useState } from "react";
import type { EyesAction, EyesPhase, EyesView } from "../../shared/eyes.ts";
import { useScene } from "../three/useScene.ts";
import { createClock } from "./clock.ts";
import { Plan2d } from "./Plan2d.tsx";
import type { Read, Show } from "./show.ts";

const course: readonly EyesPhase[] = ["intro", "watch", "answer", "reveal"]; // je ein Schritt weiter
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
  const [flat, setFlat] = useState(""); // fertiger Inhalt des 2D-Ersatzes
  const [blind, setBlind] = useState(false); // auch 2D geht nicht
  const shown = useRef<Omit<Show, "elapsed" | "hidden">>(undefined);
  const { phase, stage, reveal, paused, ask } = game;

  // In answer schickt der Server keinen Plan: Das letzte Bild bleibt hinter dem Vorhang stehen. Im Vergleich entsteht
  // Szene B, sobald der Vorhang zu ist, und für die Auflösung stehen beide Szenen bereit.
  const scene = reveal?.scene;
  // Nach einer Pause beginnt dieselbe Runde mit neuer Szene: Der Schlüssel zählt deshalb ab dem Schritt ihres intro.
  const round = game.id + "/" + (game.step - Math.max(0, course.indexOf(phase)));
  if (stage) shown.current = { key: round + (stage.beat === "a" ? "" : "/b"), plan: stage.plan };
  else if (scene)
    shown.current = {
      key: round + (scene.b ? "/ab" : ""),
      plan: scene.a,
      after: scene.b,
      target: scene.target,
      answer: ask?.options[reveal.correct],
    };
  const seen = useRef<EyesView>(undefined);
  if (seen.current !== game || !online) {
    seen.current = game;
    const elapsed = stage?.elapsed ?? reveal?.scene?.elapsed;
    const still = phase !== "watch" && phase !== "reveal";
    if (elapsed !== undefined) clock.set(game.step + (stage?.beat ?? ""), online ? elapsed : clock.now(), still || !!paused || !online);
  }

  const closedAt = useRef(Infinity);
  const read: Read = () =>
    shown.current && {
      ...shown.current,
      elapsed: clock.now,
      hidden: () => performance.now() - closedAt.current > closing,
    };
  const mode = useScene(
    canvas,
    () =>
      import("./scene/scene.ts").then(
        ({ mount }) =>
          (el: HTMLCanvasElement) =>
            mount(el, layer.current!, read, setBuilt),
      ),
    "Augen auf!",
  );
  const ready = blind || (!!shown.current && (mode === "fallback" ? flat : built) === shown.current.key);
  const open = ready && ((phase === "watch" && !paused && stage?.beat !== "cut") || phase === "reveal");
  if (open) closedAt.current = Infinity;
  else if (closedAt.current === Infinity) closedAt.current = performance.now();

  useEffect(() => {
    // In der Pause verwirft der Server die Meldung, sie kommt danach noch einmal.
    if (phase === "intro" && ready && online && !paused) send({ type: "ready" });
  }, [phase, game.step, ready, online, paused]);

  return (
    <div className="ey-frame" data-small={phase === "reveal" || undefined} data-open={open || undefined} data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      {mode === "fallback" && !blind && <Plan2d layer={layer} read={read} built={setFlat} failed={() => setBlind(true)} />}
      <div ref={layer} className="ey-anchors" aria-hidden="true" />
      {blind && <p className="ey-nogl">Dieser Browser kann die Szene nicht zeichnen. Bitte die Seite neu laden.</p>}
      <div className="ey-curtain" aria-hidden="true">
        <span />
        <span />
      </div>
    </div>
  );
}
