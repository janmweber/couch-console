import { AvatarLooks } from "../Character.tsx";
import type { SceneLooks } from "../mii/appearance.ts";
import { useContext, useRef, useEffect, useState, type RefObject } from "react";

export type SceneMode = "loading" | "ready" | "fallback";
export type Mount = (canvas: HTMLCanvasElement, looks: SceneLooks) => () => void;

// Lädt eine TV-Szene per dynamischem import(), wechselt bei Ladefehler oder verlorenem
// WebGL-Kontext auf den 2D-Fallback und räumt beim Unmount auf.
// `load` liefert die mount-Funktion, z. B. () => import("./scene/Scene.ts").then((m) => (c) => m.mount(c, read)).
export function useScene(
  canvas: RefObject<HTMLCanvasElement | null>,
  load: () => Promise<Mount>,
  label: string,
): SceneMode {
  // Partie und ggf. Rolle sind über den React-Key gebunden. Auch später
  // aufgebaute Casino-Tische lesen die aktuelle, normalisierte Zuordnung.
  const looks = useContext(AvatarLooks);
  const latest = useRef(looks);
  latest.current = looks;
  const [mode, setMode] = useState<SceneMode>("loading");
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const life = new AbortController();
    const { signal } = life;
    let dispose: (() => void) | undefined;
    function close() {
      el!.removeEventListener("webglcontextlost", fallback);
      const cleanup = dispose;
      dispose = undefined;
      try {
        cleanup?.();
      } finally {
        life.abort();
      }
    }
    function fallback() {
      if (signal.aborted) return;
      close();
      setMode("fallback");
    }
    el.addEventListener("webglcontextlost", fallback);
    load()
      .then((mount) => {
        if (signal.aborted) return;
        dispose = mount(el, { at: (seat) => latest.current[seat], signal });
        if (signal.aborted) close();
        else setMode("ready");
      })
      .catch((e) => {
        if (signal.aborted) return;
        console.warn(label + " nicht verfügbar", e);
        fallback();
      });
    return close;
  }, []);
  return mode;
}
