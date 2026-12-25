// Monopoly: kleine Helfer für Fernseher und Handy.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  groupIds,
  hotelLevel,
  isProperty,
  jailTries,
  money,
  type Block,
  type Bundle,
  type Can,
  type LogEntry,
  type MonopolyView,
  type Property,
  type PublicEdition,
} from "../../shared/monopoly.ts";
import { colors } from "../duel/Booths.tsx";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatStyle = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: MonopolyView, seat?: number) => game.seats.find((s) => s.seat === seat);
export const nameOf = (game: MonopolyView, seat?: number) => seatOf(game, seat)?.name ?? "?";

// Restzeit der Phase, zwischen zwei Ansichten weitergezählt.
export function useClock(game: MonopolyView) {
  const { clock, paused } = game;
  const at = useRef({ game, time: performance.now() });
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  const running = !!clock && !paused;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [running]);
  if (!clock) return;
  const left = Math.max(0, clock.left - (running ? performance.now() - at.current.time : 0));
  return { seconds: Math.ceil(left / 1000), share: left / clock.total };
}

// Phasen, in denen jemand entscheidet. Nur hier lohnt sich eine sichtbare Uhr.
const decisions = new Set<MonopolyView["phase"]>(["turn", "buy", "manage", "card", "auction", "trade", "debt"]);
export const deciding = ({ phase }: MonopolyView) => decisions.has(phase);

// Wer gerade entscheiden muss: meist die Person am Zug, sonst wer Schulden hat oder antworten soll.
export const deciderOf = ({ phase, actor, debt, trade }: MonopolyView) =>
  phase === "debt" ? debt?.seat : phase === "trade" ? trade?.to : phase === "auction" ? undefined : actor;

// Wartet das Spiel auf dieses Handy? Bauen und Hypotheken gehen nebenbei und zählen nicht dazu.
export const askedBy = (can?: Can) =>
  !!can &&
  !!(can.roll || can.buy || can.decline || can.next || can.end || can.pass || can.answer || can.pay || can.bankrupt);

// „2 Häuser“, „1 Haus“ oder „Hotel“
export const levelText = ({ labels }: PublicEdition, level: number) =>
  level >= hotelLevel ? labels.hotel : `${level} ${level === 1 ? labels.house : labels.houses}`;

// Ein Ereignis als Überschrift und Zusatz. Begriffe der Edition stehen nur im Nominativ.
export function logText(game: MonopolyView, entry: LogEntry): { title: string; sub?: string } {
  const { edition } = game;
  const { labels } = edition;
  const name = nameOf(game, entry.seat);
  const other = nameOf(game, entry.other);
  const sum = money(edition, Math.abs(entry.amount ?? 0));
  const tile = entry.tile === undefined ? "" : edition.tiles[entry.tile].name;
  switch (entry.kind) {
    case "salary":
      return { title: `${name} bekommt ${sum}`, sub: labels.go };
    case "buy":
      return { title: `${name} kauft ${tile}`, sub: sum };
    case "decline":
      return { title: `${name} kauft nicht`, sub: `${tile} wird versteigert` };
    case "short":
      return { title: `${name} hat zu wenig Geld`, sub: `${tile} wird versteigert` };
    case "won":
      return { title: `${name} ersteigert ${tile}`, sub: sum };
    case "unsold":
      return { title: "Niemand bietet", sub: `${tile} bleibt frei` };
    case "build":
      return { title: `${name} baut auf ${tile}`, sub: levelText(edition, entry.level ?? 0) };
    case "sell":
      return { title: `${name} verkauft ${(entry.level ?? 0) + 1 === hotelLevel ? labels.hotel : labels.house}`, sub: `${tile} · +${sum}` };
    case "mortgage":
      return { title: `${labels.mortgage}: ${tile}`, sub: `${name} bekommt ${sum}` };
    case "redeem":
      return { title: `${name} löst ${tile} ab`, sub: sum };
    case "trade":
      return { title: "Handel perfekt!", sub: `${name} und ${other}` };
    case "refuse":
      return { title: `${other} lehnt ab`, sub: `Angebot von ${name}` };
    case "withdraw":
      return { title: `${name} zieht das Angebot zurück` };
    case "void":
      return { title: "Das Angebot passt nicht mehr", sub: "Geld oder Besitz hat sich geändert" };
    case "rent":
      return { title: `${name} zahlt ${sum} an ${other}`, sub: `${labels.rent} · ${tile}` };
    case "tax":
      return { title: `${name} zahlt ${sum}`, sub: tile };
    case "fee":
      return { title: `${name} zahlt ${sum}` + (entry.other === undefined ? "" : ` an ${other}`) };
    case "gain":
    case "pot":
      return { title: `${name} bekommt ${sum}` };
    case "each":
      return { title: (entry.amount ?? 0) > 0 ? `Alle zahlen ${sum} an ${name}` : `${name} zahlt ${sum} an alle` };
    case "jail":
      return { title: `Erwischt, ${name}!`, sub: labels.jail };
    case "stuck":
      return { title: `Kein Pasch, ${name} sitzt fest`, sub: `Versuch ${entry.amount} von ${jailTries}` };
    case "free":
      return { title: `Pasch! ${name} ist frei` };
    case "bail":
      return { title: `${name} ist frei`, sub: `Kaution ${sum}` };
    case "pardon":
      return { title: `${name} ist frei`, sub: labels.pardon };
    case "keep":
      return { title: `${name} behält die Karte`, sub: labels.pardon };
    case "out":
      return { title: `${name} ist bankrott`, sub: entry.other === undefined ? "Alles geht zurück" : `Alles geht an ${other}` };
  }
}

// Was gerade passiert, in einer Zeile.
export function statusOf(game: MonopolyView): string {
  const { phase, edition, again, move, notice, auction, trade, debt } = game;
  const actor = seatOf(game, game.actor);
  const name = actor?.name ?? "?";
  const decider = seatOf(game, deciderOf(game));
  if (decider?.auto && deciding(game)) return `Autopilot spielt für ${decider.name}`;
  switch (phase) {
    case "setup":
      return "Gleich geht es los";
    case "intro":
      return "Die Startstraßen sind verlost";
    case "turn":
      if (actor?.jail !== undefined) return `${edition.labels.jail} · ${name}, Versuch ${actor.jail + 1} von ${jailTries}`;
      return again ? `Pasch! ${name} würfelt noch einmal` : `${name} ist dran`;
    case "rolling":
      return `${name} würfelt …`;
    case "moving":
      return move?.kind === "jail" ? `Erwischt, ${name}!` : `${name} zieht weiter: ${edition.tiles[move?.to ?? 0].name}`;
    case "card":
      return `${name} zieht eine Karte`;
    case "notice":
      return notice ? logText(game, notice).title : "";
    case "auction":
      return auction ? `Auktion: ${edition.tiles[auction.tile].name}` : "";
    case "trade":
      return trade ? `${nameOf(game, trade.from)} schlägt ${nameOf(game, trade.to)} einen Tausch vor` : "";
    case "debt":
      return debt ? `${nameOf(game, debt.seat)} braucht Geld` : "";
    case "buy":
      return `${name} überlegt`;
    case "manage":
      return `${name} beendet gleich den Zug`;
    case "finished":
      return "Endstand";
  }
}

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export function verdict(game: MonopolyView) {
  const names = (game.results ?? []).filter((r) => r.rank === 1).map((r) => nameOf(game, r.seat));
  return names.length === 1 ? names[0] + " gewinnt!" : listed.format(names) + " teilen sich den Sieg!";
}

// Wofür und an wen gezahlt werden muss
export function debtText(game: MonopolyView): string {
  const { debt, edition } = game;
  if (!debt) return "";
  const { labels, tiles } = edition;
  const what =
    debt.tile !== undefined
      ? (debt.kind === "rent" ? labels.rent + " · " : "") + tiles[debt.tile].name
      : debt.kind === "bail"
        ? "Kaution"
        : "Karte";
  return `${what} · an ${debt.to === undefined ? labels.bank : nameOf(game, debt.to)}`;
}

// Was auf einer Seite des Tauschs liegt, Zeile für Zeile. `tile` für die Farbe des Felds.
export function bundleRows({ edition, deeds }: MonopolyView, { tiles, cash, pardons }: Bundle): { text: string; tile?: number }[] {
  return [
    ...tiles.map((tile) => ({
      tile,
      text: edition.tiles[tile].name + (deeds[tile]?.mortgaged ? ` (${edition.labels.mortgage})` : ""),
    })),
    ...(cash ? [{ text: money(edition, cash) }] : []),
    ...(pardons ? [{ text: (pardons > 1 ? pardons + " × " : "") + edition.labels.pardon }] : []),
  ];
}

// Kurzer Grund auf einem gesperrten Knopf in „Mein Besitz“. Ohne `block` erlaubt es nur die Phase gerade nicht.
export function blockText({ tiles, labels }: PublicEdition, block?: Block): string {
  const name = block?.tile === undefined ? "" : tiles[block.tile].short;
  switch (block?.why) {
    case undefined:
      return "gerade nicht";
    case "group":
      return `${name} fehlt`;
    case "mortgaged":
      return `${labels.mortgage}: ${name}`;
    case "even":
      return `erst ${name}`;
    case "built":
      return "erst Rückbau";
    case "full":
      return "fertig";
    case "cash":
      return "zu teuer";
    default:
      return "–";
  }
}

// ---------- Grundstücke ----------

// Zeilen der Mietstaffel
export function rentRows(edition: PublicEdition, tile: Property): { label: string; value: string }[] {
  const { labels, rules } = edition;
  const row = (label: string, amount: number) => ({ label, value: money(edition, amount) });
  if (tile.type === "station") return rules.stationRent.map((rent, i) => row(`${i + 1} × ${labels.station}`, rent));
  if (tile.type === "utility")
    return rules.utilityFactor.map((factor, i) => ({ label: `${i + 1} × ${labels.utility}`, value: `${factor} × Augen` }));
  const [empty, ...built] = tile.rent;
  const hotel = built.length - 1;
  return [
    row(labels.rent, empty),
    row("Ganze Gruppe", 2 * empty),
    ...built.map((rent, i) => row(i === hotel ? labels.hotel : `${i + 1} ${i ? labels.houses : labels.house}`, rent)),
  ];
}

// Farbe eines Grundstücks: Gruppe, Bahnhof hell, Werk grau
export const colorOf = (edition: PublicEdition, tile: Property) =>
  tile.type === "street" ? edition.groups[tile.group].color : tile.type === "station" ? "#f2f4f8" : "#9aa7b8";

// Lesbare Schrift auf einer beliebigen Gruppenfarbe
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#1c1a24" : "#ffffff";
}

// Alle Grundstücke nach Gruppen: acht Farben, dann Bahnhöfe und Werke
export function families(edition: PublicEdition): { color: string; tiles: number[] }[] {
  const groups = new Map<string, { color: string; tiles: number[] }>();
  for (const id of [...groupIds, "station", "utility"]) groups.set(id, { color: "", tiles: [] });
  edition.tiles.forEach((tile, index) => {
    if (!isProperty(tile)) return;
    const group = groups.get(tile.type === "street" ? tile.group : tile.type)!;
    group.color = colorOf(edition, tile);
    group.tiles.push(index);
  });
  return [...groups.values()].filter((group) => group.tiles.length);
}
