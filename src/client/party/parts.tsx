// Ebbe & Flut: Farben, Zeichen und Texte, gleich auf Fernseher und Handy.
import type { CSSProperties } from "react";
import { boards, zoneOf, type BoardId, type FieldKind, type PartyInvest, type PartyNode, type PartyView } from "../../shared/party.ts";
import { topStake, type HarborTower } from "../../shared/partyBoards/harbor.ts";
import { priceSteps } from "../../shared/partyBoards/volcano.ts";
import { colors } from "../duel/Booths.tsx";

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
  const { phase, effect, roll, asking } = game;
  const name = seatOf(game, game.active)?.name;
  switch (phase) {
    case "round":
      return game.round === game.rounds ? "Letzte Runde!" : "Runde " + game.round;
    case "turn":
      return name + " ist dran!";
    case "roll":
      return name + " stößt das Fass an …";
    case "move":
      return effect?.kind === "toll" ? `${name} zahlt ${coinText(effect.amount)} Zoll` : `${name} läuft ${roll} Felder`;
    case "ask":
      if (asking === "tower") return name + " steht am Turm";
      return asking === "pearl" ? name + " steht vor der Leuchtperle" : name + " wählt den Weg";
    case "pearl":
      return name + " hat eine Leuchtperle!" + (game.board.id === "volcano" ? ` Neuer Preis: ${coinText(game.price)}` : "");
    case "tower":
      return effect?.kind === "tower" ? investText(game, effect) : "";
    case "fly":
      return (effect?.kind === "fly" && !effect.bought ? "Ohne Perle: " : "") + name + " fliegt zurück ins Start-Camp";
    case "field":
      if (effect?.kind === "price") return `Neuer Gipfel-Preis: ${coinText(game.price)}`;
      if (effect?.kind !== "coins") return name + " ist angekommen";
      return `${name} ${effect.amount < 0 ? "verliert" : "bekommt"} ${coinText(Math.abs(effect.amount))}`;
    case "shift":
      return shiftText(game);
    default:
      return "";
  }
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
  const title = `${boards[board.id].name.toUpperCase()} · RUNDE ${round}/${rounds}`;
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
