// Monopoly: Knopf am Handy. Reagiert schon beim Aufsetzen des Fingers; `onClick` bleibt für die Tastatur.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { MonopolyAction } from "../../../shared/monopoly.ts";

export type Send = (action: MonopolyAction) => void;

const guardMs = 250; // nach dem Erscheinen, damit ein Doppeltipp nicht den nächsten Knopf trifft

export function Tap({
  className,
  disabled,
  pressed,
  label,
  style,
  tap,
  children,
}: {
  className: string;
  disabled?: boolean;
  pressed?: boolean;
  label?: string;
  style?: CSSProperties;
  tap: () => void;
  children: ReactNode;
}) {
  const until = useRef(0);
  useLayoutEffect(() => void (until.current = performance.now() + guardMs), []);
  // Zeigt sofort, dass der Tipp angekommen ist. Was daraus wird, sagt erst die nächste Ansicht.
  const [sent, setSent] = useState(0);
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setSent(0), 600);
    return () => clearTimeout(id);
  }, [sent]);
  function run() {
    if (disabled || performance.now() < until.current) return;
    setSent((n) => n + 1);
    tap();
  }
  return (
    <button
      type="button"
      className={className}
      style={style}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      data-sent={sent ? true : undefined}
      onPointerDown={(e) => e.button === 0 && run()}
      onClick={(e) => e.detail === 0 && run()}
    >
      {children}
    </button>
  );
}
