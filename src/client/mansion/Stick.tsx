// Spukvilla: schwebender Stick (Spec 3.5). Ursprung dort, wo der Daumen aufsetzt (Radius 70 px, Knopf 34 px,
// Totzone 0,12). Sendet per volatile höchstens 20 Hz und wiederholt den Wert alle 100 ms, solange der Daumen
// liegt; beim Loslassen einmal (0, 0) normal. x nach rechts, y nach unten (Handy oben = Norden).
import { useEffect, useRef, useState, type ReactNode } from "react";

const radius = 70,
  dead = 0.12;

export function Stick({
  send,
  disabled,
  className = "",
  onHold,
  children,
}: {
  send: (x: number, y: number, volatile: boolean) => void;
  disabled?: boolean;
  className?: string;
  onHold?: (held: boolean) => void;
  children?: ReactNode;
}) {
  const s = useRef({ id: -1, ox: 0, oy: 0, px: 0, py: 0, x: 0, y: 0, sent: 0, last: "" });
  const [, redraw] = useState(0);
  const latest = useRef(send);
  latest.current = send;
  const hold = useRef(onHold);
  hold.current = onHold;
  function emit(force = false) {
    const st = s.current;
    const now = performance.now();
    const key = st.x.toFixed(2) + "," + st.y.toFixed(2);
    if (!force && key === st.last && now - st.sent < 100) return;
    if (!force && now - st.sent < 50) return;
    st.sent = now;
    st.last = key;
    latest.current(st.x, st.y, true);
  }
  function stop() {
    const st = s.current;
    if (st.id === -1) return;
    st.id = -1;
    st.x = st.y = 0;
    st.last = "";
    latest.current(0, 0, false);
    hold.current?.(false);
    redraw((n) => n + 1);
  }
  useEffect(() => {
    // Nachzügler einer gedrosselten Bewegung und die 100-ms-Wiederholung.
    const timer = setInterval(() => {
      if (s.current.id !== -1) emit();
    }, 50);
    window.addEventListener("blur", stop);
    return () => {
      clearInterval(timer);
      window.removeEventListener("blur", stop);
      stop();
    };
  }, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  function drag(e: React.PointerEvent) {
    const st = s.current;
    if (st.id !== e.pointerId) return;
    const dx = e.clientX - st.ox,
      dy = e.clientY - st.oy;
    const len = Math.hypot(dx, dy);
    const m = Math.min(1, len / radius);
    const k = m < dead ? 0 : m / (len || 1);
    st.x = dx * k;
    st.y = dy * k;
    emit();
    redraw((n) => n + 1);
  }
  const st = s.current;
  return (
    <div
      className={"mv-stick-area " + className + (disabled ? " disabled" : "")}
      onPointerDown={(e) => {
        if (disabled || st.id !== -1) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        st.id = e.pointerId;
        st.ox = e.clientX;
        st.oy = e.clientY;
        const box = e.currentTarget.getBoundingClientRect();
        st.ox = Math.min(Math.max(st.ox, box.left + radius * 0.6), box.right - radius * 0.6);
        st.oy = Math.min(Math.max(st.oy, box.top + radius * 0.6), box.bottom - radius * 0.6);
        st.px = st.ox - box.left;
        st.py = st.oy - box.top;
        hold.current?.(true);
        drag(e);
      }}
      onPointerMove={drag}
      onPointerUp={(e) => e.pointerId === st.id && stop()}
      onPointerCancel={(e) => e.pointerId === st.id && stop()}
      onLostPointerCapture={(e) => e.pointerId === st.id && stop()}
    >
      {children}
      {st.id !== -1 ? (
        <div className="mv-stick" style={{ left: st.px, top: st.py }}>
          <span style={{ transform: `translate(${st.x * radius}px, ${st.y * radius}px)` }} />
        </div>
      ) : (
        !disabled && <div className="mv-stick-hint">Daumen hier auflegen</div>
      )}
    </div>
  );
}
