import type { Sample, Vec } from "./gesture.ts";

type Sensor = { requestPermission?: () => Promise<string> };
type Environment = {
  isSecureContext: boolean;
  DeviceMotionEvent?: object;
  DeviceOrientationEvent?: object;
};

export const noData = "Dieses Gerät liefert keine Bewegungsdaten.";
const denied = "Zugriff auf die Bewegungssensoren wurde nicht erlaubt.";

export function motionReason(env: Environment) {
  if (!env.isSecureContext) return "Bewegungssteuerung braucht eine https://-Adresse.";
  if (!env.DeviceMotionEvent || !env.DeviceOrientationEvent) return noData;
}

// Beide Abfragen noch im selben Klick auslösen, vor dem ersten await (iOS).
export async function requestSensors(env: Environment) {
  const reason = motionReason(env);
  if (reason) return reason;
  try {
    const permissions = [env.DeviceMotionEvent, env.DeviceOrientationEvent].map(
      sensor => (sensor as Sensor).requestPermission?.() ?? "granted",
    );
    if ((await Promise.all(permissions)).some(value => value !== "granted")) return denied;
  } catch {
    return denied;
  }
}

function vector(v: DeviceMotionEventAcceleration | null): Vec | undefined {
  if (v && [v.x, v.y, v.z].every(Number.isFinite)) return [v.x!, v.y!, v.z!];
}

// Orientierung und Beschleunigung haben unterschiedliche Abtastraten. Nur ein
// Motion-Event mit vollständigen Messwerten erzeugt ein gemeinsames Sample.
export type Orientation = { t: number; alpha: number | null; beta: number; gamma: number };

export function listenSensors(
  target: Window,
  push: (sample: Sample) => void,
  fallback: () => void,
  recordOrientation?: (sample: Orientation) => void,
) {
  let angles: { beta: number; gamma: number } | undefined;
  let timeout: number;
  function orientation(e: DeviceOrientationEvent) {
    if (Number.isFinite(e.beta) && Number.isFinite(e.gamma)) {
      angles = { beta: e.beta!, gamma: e.gamma! };
      recordOrientation?.({ t: performance.now(), alpha: e.alpha, ...angles });
    }
  }
  function motion(e: DeviceMotionEvent) {
    const raw = vector(e.accelerationIncludingGravity);
    if (!angles || !raw || !Number.isFinite(e.interval) || e.interval <= 0) return;
    const r = e.rotationRate;
    const rotation = r ? vector({ x: r.beta, y: r.gamma, z: r.alpha }) : undefined;
    watchdog();
    push({ t: performance.now(), interval: e.interval, raw, acceleration: vector(e.acceleration), rotation, ...angles });
  }
  function stop() {
    clearTimeout(timeout);
    target.removeEventListener("devicemotion", motion);
    target.removeEventListener("deviceorientation", orientation);
  }
  function watchdog() {
    clearTimeout(timeout);
    timeout = target.setTimeout(() => {
      stop();
      fallback();
    }, 1000);
  }
  target.addEventListener("deviceorientation", orientation);
  target.addEventListener("devicemotion", motion);
  watchdog();
  return stop;
}
