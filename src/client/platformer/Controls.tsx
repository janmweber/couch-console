import { useEffect, useRef, useState, type PointerEvent } from "react";
import { key } from "../../shared/platformer.ts";
import { direction, Inputs } from "./inputs.ts";

const keys: Record<string, number> = {
  ArrowLeft: key.left, ArrowRight: key.right, ArrowUp: key.up, ArrowDown: key.down,
  KeyB: key.run, ShiftLeft: key.run, KeyA: key.jump, Space: key.jump,
};

export function Controls({ send }: { send: (mask: number) => void }) {
  const [mask, setMask] = useState(0);
  const [inputs] = useState(() => new Inputs((bits) => {
    setMask(bits);
    send(bits);
  }));
  const pad = useRef<HTMLDivElement>(null);
  const origins = useRef(new Map<number, boolean>());

  useEffect(() => {
    const clear = () => {
      origins.current.clear();
      inputs.clear();
    };
    const keyboard = (e: KeyboardEvent) => {
      if (!keys[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) inputs.update(e.code, e.type === "keydown" ? keys[e.code] : 0);
    };
    window.addEventListener("keydown", keyboard);
    window.addEventListener("keyup", keyboard);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      clear();
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("keyup", keyboard);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, [inputs]);

  function move(e: PointerEvent<HTMLDivElement>) {
    const left = origins.current.get(e.pointerId);
    if (left === undefined) return;
    const { clientX: x, clientY: y } = e;
    if (left) {
      const r = pad.current!.getBoundingClientRect();
      inputs.update(e.pointerId, direction(
        2 * (x - r.left) / r.width - 1, 2 * (y - r.top) / r.height - 1,
      ));
    } else {
      const target = document.elementFromPoint(x, y)?.closest("button");
      inputs.update(e.pointerId, Number(target?.dataset.bit) || 0);
    }
  }

  function release(e: PointerEvent) {
    origins.current.delete(e.pointerId);
    inputs.update(e.pointerId, 0);
  }

  function button(bit: number, label: string, title: string) {
    return (
      <button data-bit={bit} aria-label={title} aria-pressed={!!(mask & bit)}
        onClick={(e) => {
          if (e.detail !== 0) return;
          inputs.update("click", bit);
          inputs.update("click", 0);
        }}>
        {label}
      </button>
    );
  }

  return (
    <div className="sw-controls"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        origins.current.set(e.pointerId, pad.current!.contains(e.target as Node));
        move(e);
      }}
      onPointerMove={move} onPointerUp={release}
      onLostPointerCapture={release} onPointerCancel={release}>
      <div className="sw-cross" ref={pad}>
        {button(key.up, "▲", "Oben")}
        {button(key.left, "◀", "Links")}
        {button(key.right, "▶", "Rechts")}
        {button(key.down, "▼", "Unten")}
      </div>
      <div className="sw-actions">
        <div>{button(key.run, "B", "Sprint")}Sprint</div>
        <div>{button(key.jump, "A", "Sprung")}Sprung</div>
      </div>
    </div>
  );
}
