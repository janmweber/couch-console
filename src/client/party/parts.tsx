// Ebbe & Flut: Farben, Zeichen und Texte, gleich auf Fernseher und Handy.
import type { CSSProperties } from "react";
import {
  boards,
  rainCoins,
  rushRounds,
  zoneOf,
  type AwardKind,
  type BoardId,
  type FieldKind,
  type PartyInvest,
  type PartyItem,
  type PartyNode,
  type PartyRaid,
  type PartyView,
  type MiniKind,
} from "../../shared/party.ts";
import { gameCatalog } from "../../shared/gameCatalog.ts";
import { topStake, type HarborTower } from "../../shared/partyBoards/harbor.ts";
import { priceSteps } from "../../shared/partyBoards/volcano.ts";
import { colors } from "../duel/Booths.tsx";
import { itemName } from "./items.tsx";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatStyle = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: PartyView, seat?: number) => game.seats.find((s) => s.seat === seat);

// Jeder Feldtyp hat Farbe und Zeichen. Pfade liegen in einem Quadrat von 100 × 100, gezeichnet als Linie.
export const fieldLooks: Record<FieldKind, { color: string; text?: string; path?: string }> = {
  blue: { color: "#2a78dc", path: "M18 44q16-18 32 0t32 0M18 64q16-18 32 0t32 0" },
  red: { color: "#e2463f", path: "M32 62a18 14 0 0 0 36 0a18 14 0 0 0-36 0M34 52L22 40m0 0q-6-14 8-16m36 28 12-12m0 0q6-14-8-16M36 74l-8 8m36-8 8 8" },
  event: { color: "#2a9d57", text: "?" },
  shop: { color: "#f5901c", path: "M26 42h48l-5 38H31zM38 42q0-20 12-20t12 20" },
  steal: { color: "#7646c4", text: "K" },
  versus: { color: "#cf3f8c", text: "VS" },
  bank: { color: "#ecb524", path: "M50 78L20 46q2-22 30-24 28 2 30 24zM50 78V24M50 78L34 27M50 78l16-51" },
  summit: { color: "#e8a417", path: "M50 20l9 20 22 2-17 14 5 22-19-12-19 12 5-22-17-14 22-2z" },
  tower: { color: "#e8a417", path: "M32 80V44h-6V22h12v9h6v-9h12v9h6v-9h12v22h-6v36zM43 80V65q7-9 14 0v15" },
};

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export const coinText = (n: number) => n + (n === 1 ? " Münze" : " Münzen");
export const pearlText = (n: number) => n + (n === 1 ? " Perle" : " Perlen");
export const tideName = { ebb: "Ebbe", flood: "Flut" } as const;
export const miniTitle = (kind: MiniKind) => gameCatalog.find((g) => g.kind === kind)!.title;

export const boardTaglines: Record<BoardId, string> = {
  island: "Lauft über die Sonnen-Insel, sammelt Münzen und kauft Leuchtperlen. Das Meer ändert die Wege.",
  volcano: "Klettert zum Gipfel-Tempel und kauft Leuchtperlen, wenn der Preis stimmt. Alle drei Runden bebt der Berg.",
  harbor: "Zahlt im Vorbeilaufen in die vier Hafen-Türme ein. Wer am meisten drin hat, besitzt den Turm und seine Perlen.",
};
// Beschriftung der Wege an einer Abzweigung
export function wayName(board: BoardId, to: PartyNode) {
  const zone = zoneOf(board, to);
  if (board === "harbor") return zone === "bridge" ? "Über die Holzbrücke" : "Am Kai entlang";
  if (zone === "sand") return "Sandbank";
  if (zone === "bridge") return "Zollbrücke";
  if (zone === "risk") return "Risiko-Pfad";
  return board === "volcano" ? "Sichere Serpentine" : "Auf der Insel bleiben";
}

// Was gerade passiert, in einer Zeile.
export function headline(game: PartyView): string {
  const { phase, effect, roll, asking, dice, duel } = game;
  const name = seatOf(game, game.active)?.name;
  switch (phase) {
    case "round":
      if (rushStarts(game)) return "Endspurt! Blau und Rot zählen doppelt";
      return game.round === game.rounds ? "Letzte Runde!" : "Runde " + game.round;
    case "turn":
      return name + " ist dran!";
    case "roll":
      if (seatOf(game, game.active)?.cursed) return name + " ist verflucht und würfelt höchstens 3";
      return dice && dice.length > 1 ? name + " stößt zwei Fässer an …" : name + " stößt das Fass an …";
    case "item":
    case "shop":
    case "field":
      return effectText(game);
    case "move":
      if (effect?.kind === "toll") return `${name} zahlt ${coinText(effect.amount)} Zoll`;
      return `${name} läuft ${roll} ${roll === 1 ? "Feld" : "Felder"}` + (effect?.kind === "shut" ? " · Tasche voll, kein Shop" : "");
    case "ask":
      return name + " " + (asking ? askTexts[asking] : "");
    case "duel":
    case "clash":
      return duel ? duelText(game) : "";
    case "bonus":
      return `Minispiel: ${miniTitle(game.bonus!.game.kind)}`;
    case "payout":
      return "Münzen aus dem Minispiel";
    case "awards": {
      const award = game.awards?.at(-1);
      return award ? awardText(game, award) : "";
    }
    case "pearl":
      return name + " hat eine Leuchtperle!" + (game.board.id === "volcano" ? ` Neuer Preis: ${coinText(game.price)}` : "");
    case "tower":
      return effect?.kind === "tower" ? investText(game, effect) : "";
    case "fly":
      return (effect?.kind === "fly" && !effect.bought ? "Ohne Perle: " : "") + name + " fliegt zurück ins Start-Camp";
    case "shift":
      return shiftText(game);
    default:
      return "";
  }
}

const askTexts: Record<NonNullable<PartyView["asking"]>, string> = {
  path: "wählt den Weg",
  pearl: "steht vor der Leuchtperle",
  tower: "steht am Turm",
  shop: "schaut sich im Shop um",
  steal: "steht am Klau-Stand",
  versus: "fordert zum Duell",
  toll: "legt den Brücken-Zoll fest",
  grant: "bekommt einen Hafen-Zuschuss und wählt den Turm",
};

// Was ein Gegenstand, ein Feld oder ein Kauf bewirkt hat
function effectText(game: PartyView): string {
  const { effect } = game;
  if (!effect) return "";
  const nameOf = (seat: number) => seatOf(game, seat)?.name ?? "";
  if (!("seat" in effect)) return "";
  const name = nameOf(effect.seat);
  switch (effect.kind) {
    case "coins":
      if (!effect.amount) return name + " hat nichts zu verlieren";
      return `${name} ${effect.amount < 0 ? "verliert" : "bekommt"} ${coinText(Math.abs(effect.amount))}`;
    case "price":
      return `Neuer Gipfel-Preis: ${coinText(game.price)}`;
    case "buy":
      return `${name} kauft: ${itemName(effect.item)}`;
    case "gift":
      return `Fundstück! ${name} bekommt: ${itemName(effect.item)}`;
    case "shut":
      return effect.why === "full" ? `Shop: ${name} hat die Tasche voll` : `Shop: ${name} hat zu wenig Münzen`;
    case "shield":
      return name + " trägt jetzt einen Schutzschild";
    case "curse":
      if (effect.blocked) return `Abgewehrt! Der Schild von ${nameOf(effect.target)} bricht den Fluch`;
      return `${name} verflucht ${nameOf(effect.target)}: nächster Wurf höchstens 3`;
    case "whirl":
      return `Der Strudel trägt ${name} vor ${effect.tower ? "Turm " + effect.tower : game.board.id === "volcano" ? "den Gipfel" : "die Perlmuschel"}`;
    case "swap": {
      const other = nameOf(effect.moved[1].seat);
      return (effect.event ? "Platztausch! " : "") + `${name} und ${other} tauschen die Plätze`;
    }
    case "rain":
      return `Münzregen! ${name} +${rainCoins.own}, alle anderen +${rainCoins.all}`;
    case "tariff":
      return effect.value ? `Neuer Brücken-Zoll: ${coinText(effect.value)}` : "Die Brücke ist jetzt kostenlos!";
    case "dues":
      return (
        (effect.good ? "Hafen-Bonus: " : "Hafen-Steuer: ") +
        effect.paid.map(({ seat, amount }) => `${nameOf(seat)} ${effect.good ? "+" : "−"}${amount}`).join(", ")
      );
    case "steal":
      if (effect.blocked) return `Abgewehrt! Der Schild von ${nameOf(effect.from)} hält ${name} auf`;
      return effect.loot === "pearl"
        ? `${name} klaut ${nameOf(effect.from)} eine Leuchtperle!`
        : `${name} klaut ${nameOf(effect.from)} ${coinText(effect.amount)}`;
    case "raid":
      return raidText(game, effect);
    default:
      return "";
  }
}

function raidText(game: PartyView, { seat, from, tower: id, amount, taken, was, level, blocked }: PartyRaid) {
  const name = seatOf(game, seat)?.name,
    victim = seatOf(game, from)?.name;
  if (blocked) return `Abgewehrt! Der Schild von ${victim} schützt Turm ${id}`;
  const owner = game.board.id === "harbor" ? seatOf(game, game.board.towers.find((t) => t.id === id)?.owner)?.name : undefined;
  if (taken) return `${name} sabotiert Turm ${id}: ` + (owner ? `Er gehört jetzt ${owner}!` : `${victim} verliert ihn!`);
  return `${name} sabotiert Turm ${id} von ${victim}: −${amount}` + (level < was ? `, nur noch Stufe ${level}` : "");
}

export function duelText(game: PartyView) {
  const { seats, rolls, winner, stake, bank } = game.duel!;
  const [a, b] = seats.map((s) => seatOf(game, s)?.name);
  if (!rolls) return `${a} gegen ${b} um ${coinText(stake)}${bank ? " aus der Bank" : ""}`;
  if (winner === undefined) return "Gleichstand! Alle behalten ihren Einsatz";
  return `${seatOf(game, winner)?.name} gewinnt ${coinText(stake)}!`;
}

// Die erste von drei Endspurt-Runden bekommt eine eigene Ansage.
export const rushStarts = ({ phase, round, rounds }: PartyView) => phase === "round" && round === rounds - rushRounds + 1;

export const awardLooks: Record<AwardKind, { title: string; unit: (n: number) => string }> = {
  steps: { title: "Meiste gelaufene Felder", unit: (n) => n + (n === 1 ? " Feld" : " Felder") },
  items: { title: "Meiste genutzte Gegenstände", unit: (n) => n + (n === 1 ? " Gegenstand" : " Gegenstände") },
  wins: { title: "Meiste Duell- und Rundensiege", unit: (n) => n + (n === 1 ? " Sieg" : " Siege") },
};
export function awardText(game: PartyView, { seats }: NonNullable<PartyView["awards"]>[number]) {
  if (!seats.length) return "Diese Bonus-Perle bekommt niemand";
  const names = listed.format(seats.map((s) => seatOf(game, s)?.name ?? ""));
  return `${names} ${seats.length > 1 ? "bekommen je" : "bekommt"} eine Bonus-Perle!`;
}

// Gegenstand, um den es im Banner gerade geht. Ein Schild zeigt auch, dass etwas abgewehrt wurde.
export function newsItem({ phase, effect }: PartyView): PartyItem | undefined {
  if (!effect || !["item", "shop", "field"].includes(phase)) return;
  if ("blocked" in effect && effect.blocked) return "shield";
  if (effect.kind === "buy" || effect.kind === "gift") return effect.item;
  if (effect.kind === "shield" || effect.kind === "curse" || effect.kind === "whirl" || effect.kind === "swap") return effect.kind;
}

// Wichtig ist, wem der Turm jetzt gehört. Erst danach kommt, wie viel eingezahlt wurde.
function investText({ seats }: PartyView, { seat, tower, amount, was, level, taken, from }: PartyInvest) {
  const name = (s?: number) => seats.find((o) => o.seat === s)?.name;
  if (taken && from !== undefined) return `${name(seat)} übernimmt Turm ${tower} von ${name(from)}!`;
  if (taken && level) return `Turm ${tower} gehört jetzt ${name(seat)}!`;
  if (level > was) return `${name(seat)} baut Turm ${tower} auf Stufe ${level} aus!`;
  return `${name(seat)} zahlt ${coinText(amount)} in Turm ${tower} ein`;
}

function shiftText({ board, effect, seats }: PartyView) {
  const moved = effect?.kind === "tide" || effect?.kind === "rumble" ? effect.moved : [];
  const names = moved.map((m) => seats.find((s) => s.seat === m.seat)!.name);
  const verb = (one: string, many: string) => (names.length > 1 ? many : one);
  if (board.id === "volcano")
    return "Der Vulkan bebt!" + (names.length ? ` ${listed.format(names)} ${verb("rutscht", "rutschen")} ab` : "");
  if (board.id !== "island") return ""; // Der Hafen bleibt, wie er ist.
  if (names.length) return `Flut! ${listed.format(names)} ${verb("wird", "werden")} an Land gespült`;
  return board.tide === "ebb" ? "Ebbe! Die Sandbank ist frei" : "Die Flut kommt! Die Sandbank ist weg";
}

/* Türme am Schatz-Hafen */

// Einsatz des Besitzers und Stufe, auf Fernseher und Handy gleich geschrieben
export const towerStand = (tower: HarborTower) => (tower.owner === undefined ? "frei" : `${topStake(tower)} · ${tower.level}★`);
const towerStyle = ({ owner }: HarborTower) => (owner === undefined ? undefined : seatStyle(owner));
// Schild an einem Turm der 3D-Szene, die es an seinen Platz schiebt
export function TowerSign({ tower }: { tower: HarborTower }) {
  return (
    <div className="mp-tower" data-sign={tower.id} data-owned={!!tower.level || undefined} style={towerStyle(tower)}>
      {tower.id} · {towerStand(tower)}
    </div>
  );
}
function TowerChips({ towers }: { towers: readonly HarborTower[] }) {
  return (
    <span className="mp-chips">
      {towers.map((tower) => (
        <span key={tower.id} className="mp-chip" data-owned={!!tower.level || undefined} style={towerStyle(tower)}>
          {tower.id} · {towerStand(tower)}
        </span>
      ))}
    </span>
  );
}

// Kopfzeile am Fernseher: Brett, Runde und was sich als Nächstes ändert.
export function BoardStatus({ game }: { game: PartyView }) {
  const { board, round, rounds, price } = game;
  const title = `${boards[board.id].name.toUpperCase()} · RUNDE ${round}/${rounds}${game.rush ? " · ENDSPURT ×2" : ""}`;
  if (board.id === "island")
    return (
      <>
        <strong>
          {title} · {tideName[board.tide].toUpperCase()}
        </strong>
        <span>
          {board.tideLeft === 1 ? "wechselt nach dieser Runde" : `hält noch ${board.tideLeft} Runden`} · Zoll {board.toll}
        </span>
      </>
    );
  if (board.id === "harbor")
    return (
      <>
        <strong>{title}</strong>
        <TowerChips towers={board.towers} />
      </>
    );
  return (
    <>
      <strong>{title}</strong>
      <span className="mp-prices">
        PREIS:
        {priceSteps.map((step) => (
          <span key={step} className="mp-price" data-now={step === price || undefined} aria-hidden={step !== price}>
            {step}
          </span>
        ))}
        MÜNZEN
        <small data-soon={board.rumbleLeft === 1 || undefined}>
          {board.rumbleLeft === 1 ? "Grollen nach dieser Runde!" : `Grollen in ${board.rumbleLeft} Runden`}
        </small>
      </span>
    </>
  );
}

// Dasselbe in einer Zeile, für Handys ohne eigenen Platz am Brett
export function statusLine({ board, round, rounds, price, rush }: PartyView) {
  const left = (n: number) => `noch ${n} ${n === 1 ? "Runde" : "Runden"}`;
  const parts = [`Runde ${round}/${rounds}`];
  if (rush) parts.push("Endspurt ×2");
  if (board.id === "island") parts.push(`${tideName[board.tide]}, ${left(board.tideLeft)}`, `Zoll ${board.toll}`);
  if (board.id === "volcano") parts.push(`Perle ${coinText(price)}`, `${left(board.rumbleLeft)} bis zum Grollen`);
  return parts.join(" · ");
}

export function Coin() {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#ffd23f" stroke="#a86a00" strokeWidth="2" />
      <path d="M6 10q3-3.4 6 0t6 0M6 15q3-3.4 6 0t6 0" fill="none" stroke="#a86a00" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function Pearl() {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 22L2 12Q2 3 12 2q10 1 10 10z" fill="#ff9fb8" stroke="#b34468" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="5.6" fill="#f2fffd" stroke="#4fbfb8" strokeWidth="1.6" />
      <circle cx="10.4" cy="11.4" r="1.5" fill="#fff" />
    </svg>
  );
}
