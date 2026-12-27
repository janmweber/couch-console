// Monopoly: Reiter „Mein Besitz“ – zehn Gruppen als Kacheln, darin je Grundstück Bauen, Rückbau und Hypothek mit einem Tipp.
import { useMemo, type CSSProperties } from "react";
import {
  buildBlock,
  hotelLevel,
  houseCost,
  houseRefund,
  isProperty,
  money,
  mortgageBlock,
  mortgageOf,
  redeemBlock,
  redeemCost,
  sellBlock,
  type MonopolyView,
  type Property,
  type PublicEdition,
  type Seat,
} from "../../../shared/monopoly.ts";
import { blockText, colorOf, families, inkOn, levelText, nameOf } from "../util.ts";
import { Tap, type Send } from "./Tap.tsx";

const titleOf = (edition: PublicEdition, tile: Property) =>
  tile.type === "street" ? edition.groups[tile.group].name : edition.labels[tile.type];

export function Estate({
  game,
  self,
  online,
  open,
  setOpen,
  send,
}: {
  game: MonopolyView;
  self: Seat;
  online: boolean;
  open?: number; // Nummer der geöffneten Gruppe
  setOpen: (group?: number) => void;
  send: Send;
}) {
  const { edition, deeds } = game;
  const groups = useMemo(() => families(edition), [edition.rev]);
  const group = open === undefined ? undefined : groups[open];
  if (!group)
    return (
      <div className="mn-estate">
        {groups.map(({ color, tiles }, i) => {
          const mine = tiles.filter((t) => deeds[t]?.owner === self.seat);
          const levels = mine.reduce((sum, t) => sum + deeds[t].level, 0);
          const pledged = mine.filter((t) => deeds[t].mortgaged).length;
          const ready = game.me?.can.build.some((t) => tiles.includes(t));
          return (
            <Tap
              key={tiles[0]}
              className="mn-group"
              style={{ "--pip": color, "--ink": inkOn(color) } as CSSProperties}
              tap={() => setOpen(i)}
            >
              <span className="mn-group-head">{titleOf(edition, edition.tiles[tiles[0]] as Property)}</span>
              <strong data-none={!mine.length || undefined}>
                {mine.length}/{tiles.length}
              </strong>
              <small>
                {pledged ? `${pledged} × ${edition.labels.mortgage}` : levels ? `Stufe ${levels}` : ready ? "Bauen!" : "\u00a0"}
              </small>
            </Tap>
          );
        })}
      </div>
    );
  return (
    <div className="mn-lots">
      <Tap className="mn-back" tap={() => setOpen()}>
        ‹ {titleOf(edition, edition.tiles[group.tiles[0]] as Property)}
      </Tap>
      {group.tiles.map((index) => (
        <Lot key={index} game={game} self={self} index={index} online={online} send={send} />
      ))}
    </div>
  );
}

function Lot({ game, self, index, online, send }: { game: MonopolyView; self: Seat; index: number; online: boolean; send: Send }) {
  const { edition, deeds } = game;
  const { labels } = edition;
  const tile = edition.tiles[index];
  if (!isProperty(tile)) return null;
  const deed = deeds[index];
  const mine = deed?.owner === self.seat;
  const state = !deed
    ? `frei · ${money(edition, tile.price)}`
    : !mine
      ? nameOf(game, deed.owner)
      : deed.mortgaged
        ? labels.mortgage
        : deed.level
          ? levelText(edition, deed.level)
          : "";
  const can = game.me!.can;
  const { seat, cash } = self;
  const level = deed?.level ?? 0;
  return (
    <div className="mn-lot" style={{ "--pip": colorOf(edition, tile) } as CSSProperties} data-mine={mine || undefined}>
      <div className="mn-lot-head">
        <strong>{tile.name}</strong>
        <span>{state}</span>
      </div>
      {mine && (
        <div className="mn-lot-taps">
          {tile.type === "street" && (
            <>
              <Tap
                className="mn-lot-tap"
                disabled={!online || !can.build.includes(index)}
                tap={() => send({ type: "build", tile: index, to: level + 1 })}
              >
                {level + 1 >= hotelLevel ? labels.hotel : labels.house} +
                <small>
                  {can.build.includes(index)
                    ? "−" + money(edition, houseCost(edition, index))
                    : blockText(edition, buildBlock(edition, deeds, seat, cash, index))}
                </small>
              </Tap>
              <Tap
                className="mn-lot-tap"
                disabled={!online || !can.sell.includes(index)}
                tap={() => send({ type: "sell", tile: index, to: level - 1 })}
              >
                {level >= hotelLevel ? labels.hotel : labels.house} −
                <small>
                  {can.sell.includes(index)
                    ? "+" + money(edition, houseRefund(edition, index))
                    : blockText(edition, sellBlock(edition, deeds, seat, index))}
                </small>
              </Tap>
            </>
          )}
          {deed.mortgaged ? (
            <Tap
              key="redeem"
              className="mn-lot-tap"
              disabled={!online || !can.redeem.includes(index)}
              tap={() => send({ type: "redeem", tile: index })}
            >
              Ablösen
              <small>
                {can.redeem.includes(index)
                  ? "−" + money(edition, redeemCost(edition, index))
                  : blockText(edition, redeemBlock(edition, deeds, seat, cash, index))}
              </small>
            </Tap>
          ) : (
            <Tap
              key="mortgage"
              className="mn-lot-tap"
              disabled={!online || !can.mortgage.includes(index)}
              tap={() => send({ type: "mortgage", tile: index })}
            >
              {labels.mortgage}
              <small>
                {can.mortgage.includes(index)
                  ? "+" + money(edition, mortgageOf(edition, index))
                  : blockText(edition, mortgageBlock(edition, deeds, seat, index))}
              </small>
            </Tap>
          )}
        </div>
      )}
    </div>
  );
}
