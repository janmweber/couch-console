import { bodyRadius, bumper, emoteKinds, type IceBody, type IceTvView, type IceView } from "../../../shared/ice.ts";
import type { Rng } from "../../tavern/rng.ts";
import { gap, heading, push, spread, type Spot } from "../nav.ts";
import type { GameAction, LiveAdapter } from "../types.ts";

type Memory = { last?: Spot & { tick: number } };

const middle: Spot = { x: 0, z: 0 };
const still = { x: 0, y: 0 };
const reach = 2.4; // so nah muss ein Gegner für den Rempler sein

// Wohin? Gegner stehen am besten zwischen dem Bot und der Kante: Wer weiter außen steht, wird gerammt,
// um alle anderen geht der Bot innen herum.
function aim(me: IceBody, others: IceBody[], tv: IceTvView): { to: Spot; ram?: IceBody } {
  if (tv.crystal && gap(me, tv.crystal) < 3) return { to: tv.crystal };
  const rival = others.reduce<IceBody | undefined>((a, b) => (!a || gap(me, b) < gap(me, a) ? b : a), undefined);
  if (!rival) return { to: middle };
  const out = gap(middle, rival);
  if (gap(middle, me) < out) return { to: rival, ram: rival };
  const inner = Math.max(0, 1 - 1.8 / Math.max(out, 0.1));
  return { to: { x: rival.x * inner, z: rival.z * inner } };
}

function move(me: IceBody, tv: IceTvView, round: number, memory: Memory, rng: Rng): GameAction[] {
  const floe = tv.floe;
  if (!floe) return [];
  // Tempo aus zwei Bildern geschätzt, wie ein Mensch es sieht.
  const { last } = memory;
  const span = last ? tv.tick - last.tick : 0;
  const speed = last && span > 0 && span < 20 ? { x: (me.x - last.x) / span, z: (me.z - last.z) / span } : middle;
  memory.last = { x: me.x, z: me.z, tick: tv.tick };

  // Vor dem Schmelzen am Ende gibt es keine künftige Kante mehr, dann zählt die jetzige.
  const limit = Math.max(0.2, (floe.next || floe.safe) - bodyRadius - 0.5);
  const soon = { x: me.x + speed.x * 10, z: me.z + speed.z * 10 };
  const danger = me.state === "edge" || gap(middle, soon) > limit;
  const { to, ram } = danger ? { to: middle, ram: undefined } : aim(me, tv.bodies.filter((b) => b.seat !== me.seat && b.state !== "out"), tv);

  let angle = heading(me, to) + spread(rng, danger ? 0.1 : 0.3);
  const post = tv.bumpers?.find((p) => gap(me, p) < bumper.radius + bodyRadius + 0.9);
  if (post) {
    const off = Math.atan2(Math.sin(heading(me, post) - angle), Math.cos(heading(me, post) - angle));
    if (Math.abs(off) < 1) angle -= Math.sign(off || 1) * 1.2;
  }
  const { x, y } = gap(me, to) < 0.15 ? still : push(middle, { x: Math.cos(angle), z: Math.sin(angle) });
  const actions: GameAction[] = [["iceStick", tv.id, round, x, y]];
  // Nicht jede Gelegenheit nutzen, und nie einem Gegner nachspringen, der schon außerhalb steht.
  if (ram && !post && me.cool === 0 && gap(me, ram) < reach && gap(middle, ram) < limit + 0.6 && rng.int(3) === 0)
    actions.push(["ice", tv.id, round, { type: "dash" }]);
  return actions;
}

// Eisschollen-Arena: bleibt innerhalb der künftigen Kante, rammt nach außen, meldet sich aus dem Wasser.
export const ice: LiveAdapter<IceView, Memory> = {
  every: 150,
  memory: () => ({}),
  act({ game, seat, memory, rng, screen }) {
    if (game.role !== "pad" || game.paused || (game.phase !== "play" && game.phase !== "roundEnd")) return [];
    if (game.emote)
      return game.emote.ready && rng.int(40) === 0
        ? [["ice", game.id, game.round, { type: "emote", emote: emoteKinds[rng.int(emoteKinds.length)] }]]
        : [];
    if (game.phase !== "play" || screen?.role !== "tv") return [];
    const me = screen.bodies.find((b) => b.seat === seat && b.state !== "out");
    return me ? move(me, screen, game.round, memory, rng) : [];
  },
};
