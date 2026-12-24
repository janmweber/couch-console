// Augen auf!: Jonglieren mit drei Bällen als Kaskade, rein aus der Zeit gerechnet. Hände und Bälle folgen demselben
// Plan, deshalb liegt ein Ball vor dem Wurf und nach dem Fangen immer in der Hand. Maße wie in Cast.ts (vor `scale`).
type Turn = [x: number, z: number];
type V3 = [x: number, y: number, z: number];
export type Juggling = { arms: [Turn, Turn]; balls: V3[]; size: number };

const beat = 0.25; // s zwischen zwei Würfen, links und rechts abwechselnd
const flight = 0.5; // s in der Luft
const lead = 0.25; // s zum Aufnehmen und Weglegen
const height = 1.75; // Scheitel über den Händen: über Kopf und Hut hinweg
const reach = 0.43; // Schulter bis Handfläche
const stack = 0.27; // zwei Bälle in einer Hand liegen übereinander

const mix = (a: number, b: number, s: number) => a + (b - a) * s;
const smooth = (v: number) => ((v = Math.min(1, Math.max(0, v))), v * v * (3 - 2 * v));

export function juggle(elapsed: number, ms: number): Juggling {
  const throws = Math.max(3, Math.floor((ms / 1000 - 2 * lead - flight) / beat) + 1);
  const end = (throws - 1) * beat + flight;
  const now = elapsed / 1000 - lead;

  // Jede Hand wirft alle zwei Schläge innen nach oben und fängt außen. Vor dem ersten und nach dem letzten Wurf ruht sie.
  const turn = (hand: number, t: number): Turn => {
    const busy = smooth((t + lead) / lead) * smooth((end + lead - t) / lead);
    const phase = Math.PI * (t / beat - hand);
    const spread = 0.42 - 0.24 * Math.cos(phase) * busy;
    return [-1.35 - 0.24 * Math.cos(phase) * busy, (hand ? 1 : -1) * spread];
  };
  const palm = (hand: number, t: number): V3 => {
    const [x, z] = turn(hand, t);
    return [(hand ? 0.387 : -0.387) + reach * Math.sin(z), 1.53 - reach * Math.cos(z) * Math.cos(x) + 0.17, 0.05 - reach * Math.cos(z) * Math.sin(x)];
  };

  const balls = [0, 1, 2].map((ball): V3 => {
    // Ball n fliegt bei Schlag n, n + 3, n + 6 … und wechselt dabei jedes Mal die Hand.
    let n = Math.min(Math.floor(now / beat), throws - 1);
    while (n >= 0 && n % 3 !== ball) n--;
    const from = n % 2;
    const lift = (v: V3, by: number): V3 => [v[0], v[1] + by, v[2]];
    if (n < 0) return lift(palm(ball % 2, now), ball ? 0 : stack); // noch nicht geworfen, Ball 0 liegt auf Ball 2
    const start = n * beat;
    const last = n === throws - 1 ? stack : 0; // der letzte landet auf dem vorletzten in derselben Hand
    const p = (now - start) / flight;
    if (p >= 1) return lift(palm(1 - from, now), last);
    const a = lift(palm(from, start), n ? 0 : stack);
    const b = lift(palm(1 - from, start + flight), last);
    return [mix(a[0], b[0], p), mix(a[1], b[1], p) + 4 * height * p * (1 - p), mix(a[2], b[2], p) + 0.3 * Math.sin(Math.PI * p)];
  });
  return {
    arms: [turn(0, now), turn(1, now)],
    balls,
    size: smooth((now + lead) / (lead * 0.8)) * smooth((end + lead - now) / (lead * 0.8)),
  };
}
