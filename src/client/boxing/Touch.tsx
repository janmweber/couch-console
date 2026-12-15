// Touch-/Swipe-Steuerung am Handy (Modus B) plus Tastaturbelegung.
// Oben 55 %: Schlagflächen links/rechts (oberes Band Kopf, unteres Körper). Unten 45 %: Lean ◄ · Deckung · Lean ►.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { BoxMove, Hand, Lean, PunchKind, Zone } from "../../shared/boxing.ts";

type Send = (move: BoxMove) => void;
type Swipe = { x: number; y: number; t: number; hand: Hand; zone: Zone; timer: number; done: boolean };

const swipePx = 24,
  swipeMs = 160,
  tapMs = 90,
  gapMs = 80;

export function TouchPad({
  send,
  enabled,
  guard,
  lean,
}: {
  send: Send;
  enabled: boolean;
  guard: boolean;
  lean: Lean;
}) {
  const swipes = useRef(new Map<number, Swipe>());
  const holds = useRef(new Map<number, "guard" | -1 | 1>());
  const sent = useRef({ guard: false, lean: 0 as Lean, punch: 0 });
  const [flash, setFlash] = useState<{ hand: Hand; kind: PunchKind; zone: Zone; n: number }>();
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const sendRef = useRef(send);
  sendRef.current = send;

  // Server ist maßgeblich: nach Pause/Neuladen eigenen Merker angleichen.
  useEffect(() => {
    sent.current.guard = guard;
    sent.current.lean = lean;
  }, [guard, lean]);

  function punch(hand: Hand, kind: PunchKind, zone: Zone) {
    const now = performance.now();
    if (!enabledRef.current || now - sent.current.punch < gapMs) return;
    sent.current.punch = now;
    sendRef.current({ t: "punch", hand, kind, zone });
    setFlash((f) => ({ hand, kind, zone, n: (f?.n ?? 0) + 1 }));
  }
  // Haltezonen: nur bei Zustandswechsel senden.
  function syncHolds() {
    const values = [...holds.current.values()];
    const guardOn = values.includes("guard");
    const leans = values.filter((v): v is -1 | 1 => v !== "guard");
    const dir: Lean = leans.length ? leans[leans.length - 1] : 0;
    if (!enabledRef.current) return;
    if (guardOn !== sent.current.guard) {
      sent.current.guard = guardOn;
      sendRef.current({ t: "guard", on: guardOn });
    }
    if (dir !== sent.current.lean) {
      sent.current.lean = dir;
      sendRef.current({ t: "lean", dir });
    }
  }
  function releaseAll() {
    holds.current.clear();
    for (const s of swipes.current.values()) clearTimeout(s.timer);
    swipes.current.clear();
    syncHolds();
  }
  useEffect(() => {
    if (!enabled) {
      holds.current.clear();
      for (const s of swipes.current.values()) clearTimeout(s.timer);
      swipes.current.clear();
    }
  }, [enabled]);
  useEffect(() => {
    const blur = () => releaseAll();
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("blur", blur);
      for (const s of swipes.current.values()) clearTimeout(s.timer);
    };
  }, []);

  // Tastatur (Barrierefreiheit und Tests).
  useEffect(() => {
    let upperHand: Hand = "left";
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const zone: Zone = e.shiftKey ? "body" : "head";
      const key = e.key.toLowerCase();
      const map: Record<string, [Hand, PunchKind]> = {
        a: ["left", "jab"],
        d: ["right", "jab"],
        q: ["left", "hook"],
        e: ["right", "hook"],
      };
      if (map[key]) {
        e.preventDefault();
        punch(map[key][0], map[key][1], zone);
      } else if (key === "w") {
        e.preventDefault();
        upperHand = upperHand === "left" ? "right" : "left";
        punch(upperHand, "upper", zone);
      } else if (e.key === " ") {
        e.preventDefault();
        holds.current.set(-100, "guard");
        syncHolds();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        holds.current.set(e.key === "ArrowLeft" ? -101 : -102, e.key === "ArrowLeft" ? -1 : 1);
        syncHolds();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === " ") holds.current.delete(-100);
      else if (e.key === "ArrowLeft") holds.current.delete(-101);
      else if (e.key === "ArrowRight") holds.current.delete(-102);
      else return;
      syncHolds();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  function strikeDown(e: PointerEvent<HTMLButtonElement>, hand: Hand) {
    e.preventDefault();
    if (!enabled) return;
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    const box = el.getBoundingClientRect();
    const zone: Zone = e.clientY - box.top < box.height * 0.6 ? "head" : "body";
    const id = e.pointerId;
    const s: Swipe = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      hand,
      zone,
      done: false,
      // Keine Bewegung über 24 px nach 90 ms → Gerade (maximale Eingabelatenz).
      timer: window.setTimeout(() => finish(id, "jab"), tapMs),
    };
    swipes.current.set(id, s);
  }
  function finish(id: number, kind: PunchKind) {
    const s = swipes.current.get(id);
    if (!s || s.done) return;
    s.done = true;
    clearTimeout(s.timer);
    punch(s.hand, kind, s.zone);
  }
  function strikeMove(e: PointerEvent<HTMLButtonElement>) {
    const s = swipes.current.get(e.pointerId);
    if (!s || s.done) return;
    const dx = e.clientX - s.x,
      dy = e.clientY - s.y;
    if (performance.now() - s.t > swipeMs || Math.hypot(dx, dy) <= swipePx) return;
    if (dy < -swipePx && Math.abs(dy) > 1.2 * Math.abs(dx)) finish(e.pointerId, "upper");
    else if (Math.abs(dx) > Math.abs(dy)) finish(e.pointerId, "hook");
    else finish(e.pointerId, "jab");
  }
  function strikeUp(e: PointerEvent<HTMLButtonElement>) {
    finish(e.pointerId, "jab");
    swipes.current.delete(e.pointerId);
  }
  function holdDown(e: PointerEvent<HTMLButtonElement>, what: "guard" | -1 | 1) {
    e.preventDefault();
    if (!enabled) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    holds.current.set(e.pointerId, what);
    syncHolds();
  }
  function holdUp(e: PointerEvent<HTMLButtonElement>) {
    if (!holds.current.delete(e.pointerId)) return;
    syncHolds();
  }
  const strike = (hand: Hand, label: string) => (
    <button
      className={"box-strike " + hand}
      key={hand}
      disabled={!enabled}
      aria-label={label + ": tippen = Gerade, seitlich wischen = Haken, nach oben = Uppercut"}
      onPointerDown={(e) => strikeDown(e, hand)}
      onPointerMove={strikeMove}
      onPointerUp={strikeUp}
      onPointerCancel={strikeUp}
      onClick={(e) => {
        if (e.detail === 0) punch(hand, "jab", "head");
      }}
    >
      <span className="band head">KOPF</span>
      <span className="band body">KÖRPER</span>
      <strong className="label">{label}</strong>
      {flash?.hand === hand && <span className="kind" key={flash.n}>{{ jab: "Gerade", hook: "Haken", upper: "Uppercut" }[flash.kind]}</span>}
    </button>
  );
  const hold = (what: "guard" | -1 | 1, className: string, label: string, active: boolean) => (
    <button
      className={"box-hold " + className + (active ? " active" : "")}
      disabled={!enabled}
      aria-pressed={active}
      aria-label={label.replace("|", " ").replace("\u00ad", "")}
      onPointerDown={(e) => holdDown(e, what)}
      onPointerUp={holdUp}
      onPointerCancel={holdUp}
      onLostPointerCapture={holdUp}
      onClick={(e) => {
        // Tastatur: Enter/Leertaste auf dem Knopf schaltet um.
        if (e.detail !== 0) return;
        if (what === "guard") send({ t: "guard", on: !guard });
        else send({ t: "lean", dir: lean === what ? 0 : what });
      }}
    >
      {label.split("|").map((part, i) => (
        <span key={i} className={i ? "word" : "arrow"}>
          {part}
        </span>
      ))}
    </button>
  );
  return (
    <div className="box-touch" onContextMenu={(e) => e.preventDefault()}>
      <div className="box-strikes">
        {strike("left", "Linke Hand")}
        {strike("right", "Rechte Hand")}
      </div>
      <div className="box-holds">
        {hold(-1, "lean-left", "◄|Aus\u00adweichen", lean === -1)}
        {hold("guard", "guard", "🛡|Deckung halten", guard && lean === 0)}
        {hold(1, "lean-right", "►|Aus\u00adweichen", lean === 1)}
      </div>
    </div>
  );
}
