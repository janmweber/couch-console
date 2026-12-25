// Mario Chase: Steuerung der Fänger (Spec 1.5). Reine Funktionen. Die Lenkhilfe kennt nur den Grundriss, die Zielhilfe
// nur den Läufer, den der Fernseher diesem Fänger ohnehin zeigt. Beides verrät also nichts.
import { angleDiff, chaserRules, clearLine, guideRules, leap, type Solid } from "../shared/hunt.ts";

export const throttle = (m: number, dead: number, full: number) =>
  m < dead ? 0 : Math.min(1, (m - dead) / (full - dead));
const clamp = (k: number) => Math.max(0, Math.min(1, k));

// Fängerstick: hoch = laufen, seitlich = lenken, zurück = umdrehen. theta = 0 heißt „hoch“, rechts positiv.
export function drive(x: number, y: number) {
  const m = Math.hypot(x, y);
  if (m < chaserRules.dead) return { speed: 0, turn: 0, theta: 0, uturn: false };
  const theta = Math.atan2(x, -y);
  const a = Math.abs(theta);
  const push = throttle(m, chaserRules.dead, chaserRules.full);
  const pace = 1 - clamp((a - chaserRules.brisk) / (chaserRules.sharp - chaserRules.brisk)) * (1 - chaserRules.slow);
  // Kleine Abweichungen des Daumens zählen nicht, danach wird die Kurve allmählich enger.
  const bend = clamp((a - chaserRules.straight) / (chaserRules.tight - chaserRules.straight)) ** chaserRules.curve;
  return { speed: pace * push, turn: chaserRules.turn * bend * push, theta, uturn: a > chaserRules.back && push >= 0.5 };
}

// Stick für Bots, die um `theta` drehen wollen: rechnet die weiche Kurve heraus, volle Drehrate ab 60° Abweichung.
export function toward(theta: number) {
  const { straight, tight, curve } = chaserRules;
  const a = Math.abs(theta);
  const bend = Math.min(1, a / (Math.PI / 3)) ** (1 / curve);
  const lean = a < 1e-6 ? 0 : Math.sign(theta) * Math.max(a, straight + (tight - straight) * bend);
  return { x: Math.sin(lean), y: -Math.cos(lean) };
}

// Lenkhilfe: Ist der Weg voraus versperrt, liefert sie die Drehung zur nächsten freien Richtung, sonst 0. `lean` ist die
// Seite, zu der der Daumen neigt (0 = keine); sie hat Vorrang. An einer Gabelung ohne Neigung entscheidet der Mensch.
export function guide(x: number, z: number, yaw: number, lean: number, walk: Solid, light: Solid) {
  const open = (angle: number, solid: Solid) => {
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    return [-guideRules.lane, guideRules.lane].every((s) => {
      const ax = x - dz * s,
        az = z + dx * s;
      return clearLine(ax, az, ax + dx * guideRules.look, az + dz * guideRules.look, solid);
    });
  };
  // Rutschen gelten geradeaus als frei: Wer hineinläuft, will hinein. Von selbst lenkt die Hilfe nie in eine.
  if (open(yaw, light)) return 0;
  const find = (side: number, limit: number) => {
    for (let a = guideRules.step; a <= limit + 1e-9; a += guideRules.step) {
      if (!open(yaw + side * a, walk)) continue;
      let lo = a - guideRules.step,
        hi = a;
      for (let i = 0; i < 3; i++) {
        const mid = (lo + hi) / 2;
        if (open(yaw + side * mid, walk)) hi = mid;
        else lo = mid;
      }
      return hi;
    }
    return Infinity;
  };
  if (lean) {
    const near = find(lean, guideRules.max);
    if (near < Infinity) return lean * near;
    // Auf der gewünschten Seite ist nur Wand: an ihr entlang, aber nie gegen den Willen um eine Ecke.
    const back = find(-lean, guideRules.along);
    return back < Infinity ? -lean * back : 0;
  }
  const left = find(-1, guideRules.max),
    right = find(1, guideRules.max);
  if (Math.min(left, right) === Infinity) return 0;
  if (Math.min(left, right) > guideRules.along && Math.abs(left - right) < guideRules.fork) return 0;
  return left < right ? -left : right;
}

// Zielhilfe des Hechtsprungs: Steht der sichtbare Läufer nah und ungefähr voraus, geht der Sprung dorthin, wo er gleich ist.
export function aim(
  h: { x: number; z: number; yaw: number },
  p: { x: number; z: number; yaw: number; speed: number },
  light: Solid,
) {
  const d = Math.hypot(p.x - h.x, p.z - h.z);
  if (d < 1e-6 || d > leap.aim.reach || !clearLine(h.x, h.z, p.x, p.z, light)) return h.yaw;
  if (Math.abs(angleDiff(Math.atan2(p.z - h.z, p.x - h.x), h.yaw)) > leap.aim.cone) return h.yaw;
  const run = (p.speed * d) / leap.speed;
  return Math.atan2(p.z + Math.sin(p.yaw) * run - h.z, p.x + Math.cos(p.yaw) * run - h.x);
}
