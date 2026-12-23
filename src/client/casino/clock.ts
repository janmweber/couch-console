// Lokale Uhr des Sofa-Casinos in ms. Szene, HUD und Handy rechnen zwischen zwei Ansichten damit weiter. In der Pause und
// ohne Verbindung steht sie, danach läuft sie ohne Sprung an derselben Stelle weiter.
export function pausableClock(source: () => number = () => performance.now()) {
  let stopped: number | undefined;
  let lost = 0;
  return {
    hold(on: boolean) {
      if (on) stopped ??= source();
      else if (stopped !== undefined) {
        lost += source() - stopped;
        stopped = undefined;
      }
    },
    now: () => (stopped ?? source()) - lost,
  };
}

// Es läuft höchstens ein Casino je Seite. CasinoGame hält die Uhr an.
export const clock = pausableClock();

const snapMs = 1_000;

// Laufzeit eines Abschnitts in Spielzeit. Zwischen zwei Ansichten läuft sie lokal weiter, Abweichungen vom Server
// bauen sich weich ab, rückwärts läuft sie nie. Einzige Ausnahme: Hat der Server viel früher angehalten, als der
// Abbruch hier auffiel, gilt sofort sein Stand. `at`: Eintreffen der Ansicht mit `elapsed`.
export function smoothClock() {
  let key = "";
  let shown = 0;
  let last = 0;
  return (next: string, elapsed: number, at: number, now: number) => {
    const target = elapsed + Math.max(0, now - at);
    const dt = now - last;
    last = now;
    if (next !== key || shown - target > snapMs) {
      key = next;
      shown = target;
    } else shown = Math.max(shown, shown + dt + (target - shown - dt) * Math.min(1, dt / 400));
    return shown;
  };
}
