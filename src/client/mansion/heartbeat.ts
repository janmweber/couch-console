// Spukvilla: Näherungs-Herzschlag am Jäger-Handy (Spec 1.9, 3.5).
// Der Takt kommt ausschließlich aus dem eigenen `proximity`-Wert des Servers. Jeder Schlag löst zwei Dinge aus:
//   · einen sichtbaren violetten Randpuls (iOS-tauglich, braucht keine Vibration) – das React-`beat` wechselt den Key
//     des Overlays und startet so die CSS-Animation neu;
//   · wo vorhanden und erlaubt navigator.vibrate([30, 90, 45]) (Android; die erste Berührung liefert die Nutzergeste).
import { useEffect, useRef, useState } from "react";
import { beatPeriod } from "../../shared/mansion.ts";

export const vibrateKey = "couch:mansion:vibrate";
export const beatPattern = [30, 90, 45];

export function canVibrate() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}
// Vibration ist optional und kann fehlschlagen (iOS, ohne Nutzergeste, Energiesparmodus): nie eine Ausnahme.
export function buzz(pattern: number | number[]) {
  try {
    return navigator.vibrate?.(pattern) ?? false;
  } catch {
    return false;
  }
}

// Zählt Herzschläge hoch, solange `active`; Periode 1,2 s … 0,35 s nach proximity, Stille bei 0.
export function useHeartbeat(proximity: number, active: boolean, vibrate: boolean) {
  const [beat, setBeat] = useState(0);
  const near = useRef(proximity);
  near.current = proximity;
  const shake = useRef(vibrate);
  shake.current = vibrate;
  useEffect(() => {
    if (!active) return;
    let timer = 0;
    let wait = 0;
    const tick = () => {
      if (near.current > 0) {
        setBeat((n) => n + 1);
        if (shake.current) buzz(beatPattern);
        wait = beatPeriod(near.current) * 1000;
      } else wait = 150; // ohne Näherung nur kurz auf einen Wert warten
      timer = window.setTimeout(tick, wait);
    };
    timer = window.setTimeout(tick, 100);
    return () => {
      window.clearTimeout(timer);
      if (shake.current) buzz(0); // laufende Vibration beenden
    };
  }, [active]);
  return beat;
}
