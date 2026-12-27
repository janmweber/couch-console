// Ebbe & Flut: Auswahlen am Handy, die erst mit Gegenständen und Spezialfeldern dazukommen (Spec 4.6). Jede Kachel sagt, was
// sie bewirkt oder warum sie gesperrt ist. Ob eine Wahl gilt, entscheidet allein der Server.
import { useRef, useState, type ReactNode } from "react";
import {
  grantCoins,
  lootCoins,
  pearlFee,
  pocketMax,
  raidCoins,
  raidFee,
  tollSteps,
  type PartyAction,
  type PartyAsk,
  type PartyItem,
  type PartySeat,
  type PartyUse,
  type PartyView,
} from "../../shared/party.ts";
import { investIn, raidIn, stakeOf, topStake, towerSpots, type HarborTower, type TowerId } from "../../shared/partyBoards/harbor.ts";
import { Avatar } from "../Character.tsx";
import { ItemIcon, itemHint, itemName } from "./items.tsx";
import { Coin, coinText, Pearl, pearlText, seatOf, seatStyle, towerStand, treasures } from "./parts.tsx";

const settleMs = 250; // so lange zählt nach einem Wechsel kein Druck, damit ein Doppeltipp nichts auswählt

export function Press({
  usable,
  act,
  className,
  seat,
  children,
}: {
  usable: boolean;
  act: () => void;
  className: string;
  seat?: number; // färbt die Kachel wie die Person
  children: ReactNode;
}) {
  const from = useRef(performance.now() + settleMs);
  const press = () => {
    if (usable && performance.now() >= from.current) act();
  };
  return (
    <button
      type="button"
      className={className}
      style={seat === undefined ? undefined : seatStyle(seat)}
      disabled={!usable}
      onPointerDown={(e) => e.button === 0 && press()}
      onClick={(e) => e.detail === 0 && press()}
    >
      {children}
    </button>
  );
}

type Ask<K extends PartyAsk["kind"]> = Extract<PartyAsk, { kind: K }>;
type Props<K extends PartyAsk["kind"]> = { game: PartyView; ask: Ask<K>; self: PartySeat; usable: boolean; send: (action: PartyAction) => void };

const towersOf = ({ board }: PartyView): readonly HarborTower[] => (board.id === "harbor" ? board.towers : []);

function Rival({ seat, children }: { seat?: PartySeat; children: ReactNode }) {
  return (
    <>
      {seat && <Avatar id={seat.character} seat={seat.seat} />}
      <span className="mp-label">
        <strong>{seat?.name}</strong>
        <span>{children}</span>
      </span>
    </>
  );
}

/* Am Zug: Gegenstand wählen oder würfeln */

export function Turn({ game, ask, self, usable, send }: Props<"roll">) {
  const [open, setOpen] = useState<PartyUse>();
  if (open)
    return (
      <Aim
        key={open.item}
        game={game}
        use={open}
        self={self}
        usable={usable}
        send={(extra) => send({ type: "item", item: open.item, ...extra })}
        back={() => setOpen(undefined)}
      />
    );
  const slots = Array.from({ length: pocketMax }, (_, i) => self.items[i] as PartyItem | undefined);
  return (
    <div key="turn" className="mp-turn">
      <Press className="mp-go" usable={usable} act={() => send({ type: "roll" })}>
        FASS ANSTOSSEN
        {self.cursed && <small>Fluch: höchstens 3</small>}
      </Press>
      <div className="mp-slots" role="group" aria-label="Gegenstände">
        {slots.map((item, i) => {
          const use = ask.uses.find((u) => u.item === item);
          return item ? (
            <Press
              key={i}
              className="mp-item"
              usable={usable && !!use}
              act={() => (use!.targets || use!.values || use!.towers ? setOpen(use) : send({ type: "item", item }))}
            >
              <ItemIcon item={item} />
              <strong>{itemName(item)}</strong>
              <span>{use ? itemHint(item, game.board.id) : ask.spent ? "einer je Zug" : blocked(item)}</span>
            </Press>
          ) : (
            <div key={i} className="mp-item mp-free">
              frei
            </div>
          );
        })}
      </div>
    </div>
  );
}
const blocked = (item: PartyItem) => (item === "shield" ? "schon aktiv" : item === "whirl" ? "du bist schon da" : "gerade kein Ziel");

// Ziel, Zahl oder Turm für einen Gegenstand
function Aim({
  game,
  use: { item, targets, values, towers },
  self,
  usable,
  send,
  back,
}: {
  game: PartyView;
  use: PartyUse;
  self: PartySeat;
  usable: boolean;
  send: (extra: { target?: number; value?: number; tower?: TowerId }) => void;
  back: () => void;
}) {
  return (
    <>
      <p className="mp-lead">
        <ItemIcon item={item} /> {itemName(item)}: {values ? "Welche Zahl?" : towers ? "Vor welchen Turm?" : "Wen trifft es?"}
      </p>
      <div className="mp-grid" data-tight={!!values || !!towers || undefined}>
        {targets?.map((seat) => {
          const s = seatOf(game, seat);
          return (
            <Press key={seat} className="mp-tile" seat={seat} usable={usable} act={() => send({ target: seat })}>
              <Rival seat={s}>
                {pearlText(s?.pearls ?? 0, game.board.id)} · {coinText(s?.coins ?? 0)}
                {s?.shield && item === "curse" ? " · hat ein Schild!" : ""}
              </Rival>
            </Press>
          );
        })}
        {values?.map((value) => (
          <Press key={value} className="mp-tile mp-number" usable={usable} act={() => send({ value })}>
            <strong>{value}</strong>
          </Press>
        ))}
        {towers?.map((id) => (
          <TowerTile key={id} game={game} id={id} self={self} usable={usable} act={() => send({ tower: id })} />
        ))}
      </div>
      <Press className="mp-tile mp-pass" usable={usable} act={back}>
        <strong>Zurück</strong>
      </Press>
    </>
  );
}

function TowerTile({
  game,
  id,
  self,
  usable,
  act,
  children,
}: {
  game: PartyView;
  id: TowerId;
  self: PartySeat;
  usable: boolean;
  act: () => void;
  children?: ReactNode;
}) {
  const tower = towersOf(game).find((t) => t.id === id);
  if (!tower) return null;
  const owner = tower.owner === self.seat ? "dir" : seatOf(game, tower.owner)?.name;
  return (
    <Press className="mp-tile mp-column" seat={tower.owner} usable={usable} act={act}>
      <strong>Turm {id}</strong>
      <span>{owner ? `gehört ${owner} · ${towerStand(tower)}` : "noch frei"}</span>
      {children ?? <span>dein Einsatz: {stakeOf(tower, self.seat)}</span>}
    </Press>
  );
}

/* Shop */

export function Shop({ game, ask, self, usable, send }: Props<"shop">) {
  return (
    <>
      <div className="mp-goods">
        {ask.offers.map(({ item, price }) => {
          const missing = price - self.coins;
          return (
            <Press key={item} className="mp-item" usable={usable && missing <= 0} act={() => send({ type: "shop", item })}>
              <ItemIcon item={item} />
              <strong>{itemName(item)}</strong>
              <span>{missing > 0 ? `${missing} zu wenig` : itemHint(item, game.board.id)}</span>
              <span className="mp-cost">
                <Coin /> {price}
              </span>
            </Press>
          );
        })}
      </div>
      <Press className="mp-tile mp-pass" usable={usable} act={() => send({ type: "shop" })}>
        <strong>Nichts kaufen</strong>
      </Press>
    </>
  );
}

/* Klau-Stand */

export function Steal({ game, ask, self, usable, send }: Props<"steal">) {
  const rich = self.coins >= ask.fee;
  const poor = `${ask.fee - self.coins} Münzen zu wenig`;
  const shielded = (seat?: number) => (seatOf(game, seat)?.shield ? " · hat ein Schild!" : "");
  return (
    <div className="mp-fit mp-loot">
      {ask.coins.length > 0 && (
        <section>
          <h2>
            <Coin /> Münzen klauen · gratis
          </h2>
          <div className="mp-grid">
            {ask.coins.map((seat) => (
              <Press key={seat} className="mp-tile" seat={seat} usable={usable} act={() => send({ type: "steal", loot: "coins", target: seat })}>
                <Rival seat={seatOf(game, seat)}>
                  {lootCoins.min}–{lootCoins.max} von {seatOf(game, seat)?.coins}
                  {shielded(seat)}
                </Rival>
              </Press>
            ))}
          </div>
        </section>
      )}
      {ask.pearls.length > 0 && (
        <section>
          <h2>
            <Pearl /> {treasures[game.board.id].one} klauen · {pearlFee} Münzen
          </h2>
          <div className="mp-grid">
            {ask.pearls.map((seat) => (
              <Press key={seat} className="mp-tile" seat={seat} usable={usable && rich} act={() => send({ type: "steal", loot: "pearl", target: seat })}>
                <Rival seat={seatOf(game, seat)}>{rich ? pearlText(seatOf(game, seat)?.directPearls ?? 0, game.board.id) + shielded(seat) : poor}</Rival>
              </Press>
            ))}
          </div>
        </section>
      )}
      {ask.raids.length > 0 && (
        <section>
          <h2>
            Turm sabotieren · {raidFee} Münzen für −{raidCoins}
          </h2>
          <div className="mp-grid" data-tight>
            {ask.raids.map((id) => {
              const tower = towersOf(game).find((t) => t.id === id)!;
              return (
                <TowerTile key={id} game={game} id={id} self={self} usable={usable && rich} act={() => send({ type: "raid", tower: id })}>
                  <span>{rich ? raidNote(game, tower, self.seat) + shielded(tower.owner) : poor}</span>
                </TowerTile>
              );
            })}
          </div>
        </section>
      )}
      <Press className="mp-tile mp-pass" usable={usable} act={() => send({ type: "skip" })}>
        <strong>Ehrlich bleiben</strong>
      </Press>
    </div>
  );
}
// Was die Sabotage bewirken würde, gerechnet wie am Server
function raidNote(game: PartyView, tower: HarborTower, seat: number) {
  const after = raidIn(tower, raidCoins);
  if (after.owner !== tower.owner) return after.owner === seat ? "dann gehört er dir!" : after.owner === undefined ? "dann ist er frei" : `dann an ${seatOf(game, after.owner)?.name}`;
  return after.level < tower.level ? `fällt auf Stufe ${after.level}` : `dann noch ${topStake(after)}`;
}

/* Duell */

export function Versus({ game, ask, self, usable, send }: Props<"versus">) {
  return (
    <div className="mp-fit">
      <p className="mp-lead">Beide stoßen ein Fass an, der höhere Wurf gewinnt den Topf.</p>
      {ask.rivals.map(({ seat, stakes, bank }) => {
        const s = seatOf(game, seat);
        return (
          <section key={seat} className="mp-rival" style={seatStyle(seat)}>
            <Rival seat={s}>
              {coinText(s?.coins ?? 0)}
              {bank ? (self.coins ? " · die Bank zahlt" : " · du hast nichts, die Bank zahlt") : ""}
            </Rival>
            <div className="mp-stakes-row">
              {stakes.map((stake) => (
                <Press key={stake} className="mp-tile mp-column" usable={usable} act={() => send({ type: "versus", target: seat, stake })}>
                  <strong>
                    {stake} <Coin />
                  </strong>
                  <span>{bank ? "ohne Risiko" : "Einsatz"}</span>
                </Press>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* Ereignisse */

export function Toll({ game, usable, send }: Omit<Props<"toll">, "ask" | "self">) {
  const now = game.board.id === "island" ? game.board.toll : undefined;
  return (
    <div className="mp-ways">
      {tollSteps.map((value) => (
        <Press key={value} className="mp-way" usable={usable} act={() => send({ type: "toll", value })}>
          <strong>{value ? coinText(value) : "Kostenlos"}</strong>
          <span>{value === now ? "gilt gerade" : value ? "zahlt jeder an der Brücke" : "freie Fahrt für alle"}</span>
        </Press>
      ))}
    </div>
  );
}

export function Grant({ game, self, usable, send }: Omit<Props<"grant">, "ask">) {
  return (
    <>
      <p className="mp-lead">Der Hafen schenkt dir {coinText(grantCoins)} Einsatz.</p>
      <div className="mp-grid" data-tight>
        {(Object.keys(towerSpots) as TowerId[]).map((id) => {
          const tower = towersOf(game).find((t) => t.id === id);
          const after = tower && investIn(tower, self.seat, grantCoins);
          return (
            <TowerTile key={id} game={game} id={id} self={self} usable={usable} act={() => send({ type: "grant", tower: id })}>
              <span>{after && `dein Einsatz: ${stakeOf(after, self.seat)}${after.owner === self.seat && after.level ? ` · ${pearlText(after.level, "harbor")}` : ""}`}</span>
            </TowerTile>
          );
        })}
      </div>
    </>
  );
}
