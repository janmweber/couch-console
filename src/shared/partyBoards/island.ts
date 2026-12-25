// Ebbe & Flut: Brett „Sonnen-Insel“ (Spec 1). Zwei gegenläufige Ringe, Zollbrücke und eine Sandbank, die nur bei Ebbe
// offen ist.
import type { BoardLayout, FieldKind, FieldZone, IslandState, PartyField, PartyNode } from "../party.ts";

export const startToll = 5;
export const tollHouse: PartyNode = "b1"; // Dieses `?` ändert immer den Zoll.
export const tideRounds = 3; // so viele volle Runden hält ein Wasserstand
export const pearlSpots: readonly PartyNode[] = ["w1", "w6", "w11", "e2", "e7", "e13"];

const ring = 14;
const kinds: Partial<Record<FieldKind, readonly PartyNode[]>> = {
  red: ["w2", "w7", "w13", "e1", "e6", "e13"],
  event: ["w3", "e4", "e9", "b1"],
  shop: ["w5", "e8"],
  steal: ["w12", "e3"],
  versus: ["w9", "e12"],
  bank: ["s2"],
};
const forks: Record<PartyNode, PartyNode> = { w8: "s1", w10: "b1", e11: "b2" };
// Höhe der Platten. Die Sandbank liegt zwischen dem Wasserstand bei Ebbe und bei Flut.
const levels: Record<FieldZone | "land", number> = { sand: -0.17, bridge: 0.36, risk: 0.06, land: 0.06 };

function build() {
  const all = new Map<PartyNode, PartyField>();
  const add = (id: PartyNode, x: number, z: number, next: PartyNode, zone?: FieldZone) => {
    const kind = (Object.keys(kinds) as FieldKind[]).find((k) => kinds[k]!.includes(id)) ?? "blue";
    all.set(id, { id, x, y: levels[zone ?? "land"], z, kind, zone, next: forks[id] ? [next, forks[id]] : [next] });
  };
  // An der Brücke laufen beide Ringe nach Süden.
  for (let i = 0; i < ring; i++) {
    const t = (i * 2 * Math.PI) / ring;
    add("w" + i, -7.6 - 5.2 * Math.sin(t), 4.2 * Math.cos(t), "w" + ((i + 1) % ring));
    add("e" + i, 7.6 + 5.2 * Math.sin(t), 4.2 * Math.cos(t), "e" + ((i + 1) % ring));
  }
  add("b1", 0, -0.9, "e10", "bridge");
  add("b2", 0, 0.9, "w11", "bridge");
  add("s1", -2.6, -5.6, "s2", "sand");
  add("s2", 0.9, -6.5, "s3", "sand");
  add("s3", 4.4, -6.7, "s4", "sand");
  add("s4", 7.7, -6.5, "e6", "sand");
  return all;
}
export const island: BoardLayout = { id: "island", name: "Sonnen-Insel", start: "w0", fields: build() };

const isSand = (id: PartyNode) => island.fields.get(id)?.zone === "sand";
// Bei Flut fehlt der Einstieg auf die Sandbank.
export const floodedWay = ({ tide }: IslandState, from: PartyNode, to: PartyNode) => tide === "flood" && isSand(to) && !isSand(from);
// Nächstes Ufer für alle, die bei Flut auf der Sandbank stehen.
export const shoreOf = (id: PartyNode): PartyNode | undefined => (!isSand(id) ? undefined : id === "s1" || id === "s2" ? "w9" : "e6");
