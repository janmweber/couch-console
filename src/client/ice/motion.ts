// Eisschollen-Arena: glättet die 20 Ansichten je Sekunde auf die Bildrate (Spec 3.4). Gezeichnet wird 75 ms in der
// Vergangenheit, zwischen zwei bekannten Ständen. Ereignisse kommen erst dran, wenn die Anzeige ihren Tick erreicht.
import { tps, type IceBody, type IceEvent, type IceFloe, type IceTvView } from "../../shared/ice.ts";

const tickMs = 1000 / tps,
  delay = 1.5, // Ticks
  window = 20, // Ankünfte für den Uhrenabgleich
  keep = 12,
  stallMs = 500; // kommt ein Stand so viel später als erwartet, stand der Server still
const hitstopMs = 60,
  maxBehind = 120, // mehr Rückstand sammelt sich auch bei vielen Treffern nicht an
  catchUp = 0.5; // danach läuft die Anzeige um so viel schneller, bis der Rückstand weg ist

export type Shown = IceBody & { vx: number; vz: number };
type Props = Pick<IceTvView, "bumpers" | "crystal" | "wind">; // springen von Stand zu Stand, wie die Brüche
export type Frame = Props & { bodies: Shown[]; floe: IceFloe; round: number; events: IceEvent[] };
type Snap = Props & { tick: number; live: boolean; bodies: IceBody[]; floe: IceFloe };

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createMotion() {
  let snaps: Snap[] = [];
  let arrivals: number[] = []; // Ankunftszeit minus Serverzeit
  let queue: IceEvent[] = [];
  let seen: number | undefined; // höchste bekannte Ereignis-ID
  let round = -1;
  let shown = -Infinity; // zuletzt gezeichneter Tick, läuft nie rückwärts
  let frozen = false;
  let stopUntil = -Infinity, // Hitstop: bis dahin steht die Anzeigezeit
    behind = 0, // Rückstand in ms
    sampled: number | undefined;

  return {
    // Hält nur die Anzeige kurz an, der Server weiß davon nichts.
    hitstop(now: number) {
      stopUntil = now + hitstopMs;
    },

    push(view: IceTvView, now: number) {
      const newest = Math.max(0, ...view.events.map((e) => e.id));
      if (view.round !== round) {
        round = view.round;
        snaps = [];
        queue = [];
        shown = stopUntil = -Infinity;
        behind = 0;
      }
      // Beim ersten Stand (auch nach dem Neuladen) gilt alles Vorhandene als schon gezeigt.
      if (seen === undefined) seen = newest;
      for (const e of view.events) if (e.id > seen) queue.push(e);
      seen = Math.max(seen, newest);
      // In der Pause und im Vorlauf danach steht die Serverzeit, der alte Versatz gilt anschließend nicht mehr. Von der
      // Pause selbst erfährt der getrennte Fernseher nichts, sie zeigt sich nur an der Lücke.
      const still = view.paused || (view.phase === "play" && view.count !== undefined);
      const offset = now - view.tick * tickMs;
      if (still !== frozen || offset - Math.min(...arrivals) > stallMs) arrivals = [];
      frozen = still;
      if (!view.floe) return;
      if (!frozen) arrivals = [...arrivals, offset].slice(-window);
      if (snaps.at(-1)?.tick === view.tick) snaps.pop(); // Verbindungswechsel: gleicher Tick, neuer Inhalt
      const { tick, bodies, floe, bumpers, crystal, wind } = view;
      snaps.push({ tick, live: view.phase === "play", bodies, floe, bumpers, crystal, wind });
      if (snaps.length > keep) snaps.shift();
    },

    sample(now: number): Frame | undefined {
      const last = snaps.at(-1);
      if (!last) return undefined;
      const passed = Math.min(100, now - (sampled ?? now));
      sampled = now;
      behind = now < stopUntil ? Math.min(maxBehind, behind + passed) : Math.max(0, behind - passed * catchUp);
      // Die schnellste Ankunft bestimmt den Versatz, ein einzelnes spätes Paket ruckelt dann nicht.
      // Ohne neue Stände (Verbindung weg) wartet die Anzeige; liefe sie voraus, käme sie danach lange nicht in Tritt.
      if (!frozen && arrivals.length) {
        const due = (now - behind - Math.min(...arrivals)) / tickMs - delay;
        shown = Math.max(shown, Math.min(due, last.tick + 1));
      }
      let i = snaps.length - 1;
      while (i > 0 && snaps[i].tick > shown) i--;
      const from = snaps[i],
        to = snaps[i + 1];
      const before = snaps[i - 1];
      const span = to ? to.tick - from.tick : 1;
      const k = to ? Math.min(1, Math.max(0, (shown - from.tick) / span)) : 0;
      // Fehlt der nächste Stand, geht es höchstens einen Tick geradeaus weiter.
      const ahead = to || !from.live || frozen ? 0 : Math.min(1, Math.max(0, shown - from.tick));
      const bodies = from.bodies.map((a): Shown => {
        const b = to?.bodies.find((p) => p.seat === a.seat);
        const p = before?.bodies.find((q) => q.seat === a.seat);
        const [u, w, ticks] = b ? [a, b, span] : p ? [p, a, from.tick - before!.tick] : [a, a, 1];
        const moving = from.live && !frozen && a.state !== "out";
        const dx = moving ? (w.x - u.x) / ticks : 0,
          dz = moving ? (w.z - u.z) / ticks : 0;
        return {
          ...a,
          x: b ? mix(a.x, b.x, k) : a.x + dx * ahead,
          z: b ? mix(a.z, b.z, k) : a.z + dz * ahead,
          yaw: b ? a.yaw + wrap(b.yaw - a.yaw) * k : a.yaw,
          vx: dx * tps,
          vz: dz * tps,
        };
      });
      // Brüche springen, nur das Schmelzen der Restscholle gleitet.
      const melting = to && from.floe.safe - to.floe.safe < 0.05;
      const floe = melting ? { ...from.floe, safe: mix(from.floe.safe, to.floe.safe, k) } : from.floe;
      // Was beim Laden oder in einem verborgenen Tab liegen blieb, wird übersprungen statt geballt nachgeholt.
      const due = queue.filter((e) => e.tick <= shown && e.tick > shown - tps);
      queue = queue.filter((e) => e.tick > shown);
      const { bumpers, crystal, wind } = from;
      return { bodies, floe, round, events: due, bumpers, crystal, wind };
    },
  };
}
export type Motion = ReturnType<typeof createMotion>;
