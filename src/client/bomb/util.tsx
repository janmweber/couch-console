import { useEffect, useRef, useState, type CSSProperties } from "react";
import { maxStrikes, type BombMove, type BombView } from "../../shared/bomb.ts";
import { colors } from "../duel/Booths.tsx";
import { keyPlaces } from "./Modules.tsx";

// Reagiert nur auf neue Ereignisse, nicht auf den Stand beim Neuladen.
export function useFresh(key: unknown, run: () => void | (() => void)) {
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    return run();
  }, [key]);
}
export function useFlash(game: BombView, seat?: number) {
  const [effect, setEffect] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useFresh(game.flash?.n, () => {
    const flash = game.flash;
    if (!flash || (seat !== undefined && flash.seat !== seat)) return;
    setEffect(flash.kind === "strike" ? " hit" : " good");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setEffect(""), 700);
  });
  return effect;
}
export function Lamps({ strikes }: { strikes: number }) {
  return (
    <span className="lamps" aria-label={strikes + " von " + maxStrikes + " Fehlern"}>
      {Array.from({ length: maxStrikes }, (_, i) => (
        <span key={i} className={i < strikes ? "lit" : ""} />
      ))}
    </span>
  );
}
export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => {
        const a = (i * 137.5 * Math.PI) / 180;
        const r = 30 + ((i * 53) % 45);
        return (
          <span
            key={i}
            style={
              {
                "--x": Math.cos(a) * r + "vw",
                "--y": Math.sin(a) * r * 0.8 + "vh",
                "--r": i * 47 + "deg",
                "--c": colors[i % colors.length],
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
export function describe(move: BombMove) {
  if (move.kind === "cut") return "Kabel " + (move.wire + 1) + " von oben";
  if (move.kind === "switches")
    return "Schalter " + move.up.map((u) => (u ? "↑" : "↓")).join(" ");
  if (move.kind === "code") return "Code " + move.digits.join(" ");
  if (move.kind === "keys")
    return "Tasten " + move.order.map((k) => keyPlaces[k]).join(" → ");
  return "";
}
export function headline(game: BombView) {
  if (game.paused === "host") return "Pause";
  if (game.paused === "team") return "Pause – alle Handys getrennt";
  switch (game.phase) {
    case "setup":
      return "Gleich geht’s los";
    case "intro":
      return "Zünder " + game.stage + " wird scharf …";
    case "armed":
      return "Entschärft die Bombe!";
    case "cleared":
      return "Zünder " + game.stage + " entschärft!";
    case "finale":
      return "Alle Daumen drauf!";
    case "finished":
      return game.outcome === "defused" ? "Entschärft!" : "BUMM!";
  }
}
export function stars(game: BombView) {
  return "★".repeat(maxStrikes - game.strikes) + "☆".repeat(game.strikes);
}
