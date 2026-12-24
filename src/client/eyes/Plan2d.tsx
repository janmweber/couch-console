// Augen auf!: Bühne ohne WebGL (Spec 4.4). Eigene Canvas, denn die der 3D-Bühne ist nach einem Kontextverlust nicht
// mehr für 2D zu haben.
import { useEffect, useRef, type RefObject } from "react";
import type { Read } from "./show.ts";

export function Plan2d({
  layer,
  read,
  built,
  failed,
}: {
  layer: RefObject<HTMLDivElement | null>;
  read: Read;
  built: (key: string) => void;
  failed: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    let stopped = false;
    let dispose: (() => void) | undefined;
    import("./scene/flat.ts")
      .then(({ mount }) => {
        if (!stopped) dispose = mount(canvas.current!, layer.current!, () => latest.current(), built);
      })
      .catch((e) => {
        if (stopped) return;
        console.warn("Augen auf! auch in 2D nicht verfügbar", e);
        failed();
      });
    return () => {
      stopped = true;
      dispose?.();
    };
  }, []);
  return <canvas ref={canvas} className="ey-flat" aria-hidden="true" />;
}
