// Monopoly: Reiter „Handel“. Der Entwurf liegt nur auf diesem Handy, erst „Anbieten“ schickt ihn ab.
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  isProperty,
  money,
  ownedBy,
  tradable,
  tradeProblem,
  type Bundle,
  type MonopolyView,
  type Seat,
} from "../../../shared/monopoly.ts";
import { Avatar } from "../../Character.tsx";
import { bundleRows, colorOf, seatStyle } from "../util.ts";
import { Pager } from "./Figures.tsx";
import { Tap, type Send } from "./Tap.tsx";

const empty: Bundle = { tiles: [], cash: 0, pardons: 0 };
export type Draft = { to?: number; give: Bundle; get: Bundle };
export const noDraft: Draft = { give: empty, get: empty };

// Auf niedrigen Displays zwei statt drei Zeilen Grundstücke
const low = matchMedia("(max-height: 750px)");
const watchLow = (changed: () => void) => {
  low.addEventListener("change", changed);
  return () => low.removeEventListener("change", changed);
};

// Was inzwischen den Besitzer gewechselt hat oder nicht mehr reicht, fällt aus dem Entwurf.
function clean({ edition, deeds }: MonopolyView, side: Seat | undefined, { tiles, cash, pardons }: Bundle): Bundle {
  if (!side) return empty;
  return {
    tiles: tiles.filter((i) => deeds[i]?.owner === side.seat && tradable(edition, deeds, i)),
    cash: Math.min(cash, side.cash),
    pardons: Math.min(pardons, side.pardons),
  };
}

export function TradeTab({
  game,
  self,
  online,
  draft,
  setDraft,
  send,
}: {
  game: MonopolyView;
  self: Seat;
  online: boolean;
  draft: Draft;
  setDraft: (draft: Draft) => void;
  send: Send;
}) {
  const { edition, deeds, seats } = game;
  const [side, setSide] = useState<"give" | "get">("give");
  const [page, setPage] = useState(0);
  const pageSize = useSyncExternalStore(watchLow, () => low.matches) ? 6 : 9;
  const others = seats.filter((s) => s.seat !== self.seat && s.out === undefined);
  const partner = others.find((s) => s.seat === draft.to) ?? (others.length === 1 ? others[0] : undefined);
  const give = clean(game, self, draft.give);
  const get = clean(game, partner, draft.get);
  const change = (patch: Partial<Bundle>) =>
    setDraft({ to: partner?.seat, give, get, [side]: { ...(side === "give" ? give : get), ...patch } });

  const holder = side === "give" ? self : partner;
  const bundle = side === "give" ? give : get;
  const lots = holder ? ownedBy(deeds, holder.seat).filter((i) => tradable(edition, deeds, i)) : [];
  const pages = Math.max(1, Math.ceil(lots.length / pageSize));
  const at = Math.min(page, pages - 1);
  const partners = game.me?.can.partners;
  const indebted = game.debt?.seat === self.seat;
  const mayOffer = game.actor === self.seat || indebted;
  const problem = !partner
    ? "Mit wem willst du tauschen?"
    : !mayOffer
      ? "Anbieten geht nur in deinem Zug."
      : !partners
        ? "Anbieten geht gerade nicht."
        : !partners.includes(partner.seat)
          ? `${partner.name} ist gerade offline.`
          : tradeProblem(edition, deeds, self, partner, give, get, indebted);

  const steps = edition.rules.bidSteps;
  const [small, large] = [steps[0], steps[steps.length - 1]];
  const cash = (by: number) => change({ cash: Math.max(0, Math.min(holder?.cash ?? 0, bundle.cash + by)) });
  const stepper = (by: number) => (
    <Tap
      key={by}
      className="mp-step"
      disabled={!holder || (by < 0 ? !bundle.cash : bundle.cash >= holder.cash)}
      tap={() => cash(by)}
    >
      {by < 0 ? "−" : "+"}
      {Math.abs(by).toLocaleString("de-DE")}
    </Tap>
  );
  const line = (one: Bundle) => bundleRows(game, one).map(({ text }) => text).join(", ") || "nichts";
  return (
    <div className="mp-trade">
      <div className="mp-trade-pick">
        <div className="mp-partners" role="group" aria-label="Mitspieler">
          {others.map((s) => (
            <Tap
              key={s.seat}
              className="mp-partner"
              style={seatStyle(s.seat)}
              pressed={s === partner}
              tap={() => {
                if (s === partner) return;
                setPage(0);
                setDraft({ to: s.seat, give, get: empty });
              }}
            >
              <Avatar id={s.character} seat={s.seat} />
              <span className="show-name">{s.name}</span>
            </Tap>
          ))}
        </div>
        <div className="mp-sides" role="group" aria-label="Seite">
          {(["give", "get"] as const).map((key) => (
            <Tap
              key={key}
              className="mp-side-tab"
              pressed={side === key}
              disabled={key === "get" && !partner}
              tap={() => {
                setSide(key);
                setPage(0);
              }}
            >
              {key === "give" ? "Du gibst" : "Du bekommst"}
            </Tap>
          ))}
        </div>
        <div className="mp-lot-chips">
          {lots.slice(at * pageSize, (at + 1) * pageSize).map((index) => {
            const tile = edition.tiles[index];
            const on = bundle.tiles.includes(index);
            return (
              isProperty(tile) && (
                <Tap
                  key={index}
                  className="mp-chip"
                  style={{ "--pip": colorOf(edition, tile) } as CSSProperties}
                  pressed={on}
                  tap={() => change({ tiles: on ? bundle.tiles.filter((i) => i !== index) : [...bundle.tiles, index] })}
                >
                  {tile.short}
                  {deeds[index].mortgaged && <small>{edition.labels.mortgage}</small>}
                </Tap>
              )
            );
          })}
          {!lots.length && <p className="mp-note mp-center">Keine Grundstücke zum Tauschen</p>}
        </div>
        <div className="mp-extras">
          <Pager at={at} pages={pages} turn={setPage} />
          {!!holder?.pardons && (
            <Tap
              className="mp-chip mp-pardon"
              pressed={bundle.pardons > 0}
              tap={() => change({ pardons: (bundle.pardons + 1) % (holder.pardons + 1) })}
            >
              {edition.labels.pardon} {bundle.pardons}/{holder.pardons}
            </Tap>
          )}
        </div>
      </div>
      <div className="mp-trade-sum">
        <div className="mp-cash-row">
          {large > small && stepper(-large)}
          {stepper(-small)}
          <strong>{money(edition, bundle.cash)}</strong>
          {stepper(small)}
          {large > small && stepper(large)}
        </div>
        <div className="mp-deal">
          <p>
            <span>Du gibst: {line(give)}</span>
            <span>Du bekommst: {line(get)}</span>
          </p>
          <Tap
            className="mp-big"
            disabled={!online || !!problem}
            tap={() => partner && send({ type: "offer", to: partner.seat, give, get })}
          >
            Anbieten
            {problem && <small>{problem}</small>}
          </Tap>
        </div>
      </div>
    </div>
  );
}
