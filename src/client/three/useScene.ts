import { useEffect, useState, type RefObject } from "react";

export type SceneMode = "loading" | "ready" | "fallback";
export type Mount = (canvas: HTMLCanvasElement) => () => void;

// Lädt eine TV-Szene per dynamischem import(), wechselt bei Ladefehler oder verlorenem
// WebGL-Kontext auf den 2D-Fallback und räumt beim Unmount auf.
// `load` liefert die mount-Funktion, z. B. () => import("./scene/Scene.ts").then((m) => (c) => m.mount(c, read)).
export function useScene(
  canvas: RefObject<HTMLCanvasElement | null>,
  load: () => Promise<Mount>,
  label: string,
): SceneMode {
  const [mode, setMode] = useState<SceneMode>("loading");
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let stopped = false;
    let dispose: (() => void) | undefined;
    function fallback() {
      el!.removeEventListener("webglcontextlost", fallback);
      dispose?.();
      dispose = undefined;
      if (!stopped) setMode("fallback");
    }
    el.addEventListener("webglcontextlost", fallback);
    load()
      .then((mount) => {
        if (stopped) return;
        dispose = mount(el);
        setMode("ready");
      })
      .catch((e) => {
        if (stopped) return;
        console.warn(label + " nicht verfügbar", e);
        fallback();
      });
    return () => {
      stopped = true;
      el.removeEventListener("webglcontextlost", fallback);
      dispose?.();
      dispose = undefined;
    };
  }, []);
  return mode;
}
