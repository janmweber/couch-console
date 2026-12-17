import { useState, type CSSProperties, type RefObject } from "react";
import { matchesFace } from "../../shared/tavern/dice.ts";
import type { DiceVariant, TavernView } from "../../shared/tavern/types.ts";
import { count, rankPlurals, title } from "../../shared/tavern/text.ts";
import { Avatar } from "../Character.tsx";
import { CardBack, CardFace } from "./Cards.tsx";
import { Bottles, Cup, Die } from "./Dice.tsx";
import { Drum, odds } from "./Drum.tsx";
import { isMuted, setMuted, unlock } from "./sound.ts";
import { headline, seatColor, seatName, tableWord } from "./util.ts";

// 2D-Overlay über der 3D-Szene (oder dem Fallback): alle Spielinfos, lesbar aus 3 m.
export function Hud({
  game,
  plates,
  flat,
  online,
  rematch,
  lobby,
  forfeit,
}: {
  game: TavernView;
  plates: RefObject<Map<number, HTMLDivElement>>;
  flat: boolean;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
  forfeit: (seat: number) => void;
}) {
  const [muted, mute] = useState(isMuted());
  const news = headline(game);
  const deck = game.deck;
  const reveal = deck?.reveal;
  const dice = game.dice;
  // Würfel in den Schildern nur beim Zählen; beim Trinken zählen nur die Flaschen.
  const lifted = game.phase === "reveal" ? dice?.reveal?.dice : undefined;
  const variant = game.variant as DiceVariant;
  const showReveal = !!reveal?.cards && (game.phase === "reveal" || game.phase === "trigger" || game.phase === "resolve");
  return (
    <div className={"bar-hud" + (flat ? " hud-flat" : "")}>
      <div className="bar-top">
        <span className="hud-title">{title}</span>
        <button
          className="mute"
          onClick={() => {
            unlock();
            setMuted(!muted);
            mute(!muted);
          }}
          aria-label={muted ? "Ton an" : "Ton aus"}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>

      {deck && (
        <div className="table-card">
          <div className="table-card-svg">
            <CardFace rank={deck.tableRank} />
          </div>
          <div>
            <small>Runde {game.round} · {deck.full ? "Tisch" : "Tischkarte"}</small>
            <b>
              {deck.full
                ? rankPlurals[deck.tableRank].toUpperCase()
                : deck.tableRank === "ace"
                  ? "ASS"
                  : deck.tableRank === "king"
                    ? "KÖNIG"
                    : "DAME"}
            </b>
            {deck.full && (
              <small className="full-hits">
                {deck.full.hits} im Deck{deck.full.jokers ? " + " + deck.full.jokers + " Joker" : ""} · {deck.pile} am Stapel
              </small>
            )}
          </div>
        </div>
      )}

      {dice && (
        <div className="table-card bid-card">
          {dice.bid ? (
            <>
              <div className="bid-big" aria-label={"Gebot: " + dice.bid.count + " mal " + dice.bid.face}>
                {dice.bid.count}
                <small>×</small>
                <Die value={dice.bid.face} />
              </div>
              <div>
                <small>
                  Runde {game.round} · Gebot von {seatName(game, dice.bid.seat)}
                </small>
                <span className="bid-history" aria-label="Frühere Gebote">
                  {dice.history.slice(-4, -1).map((b, i) => (
                    <span key={i}>
                      {b.count}×<Die value={b.face} />
                    </span>
                  ))}
                </span>
                <small>
                  {dice.total} Würfel im Spiel{variant === "traditional" ? " · Einsen sind Joker" : ""}
                </small>
              </div>
            </>
          ) : (
            <>
              <div className="table-card-svg">
                <Cup />
              </div>
              <div>
                <small>Runde {game.round} · noch kein Gebot</small>
                <b>{dice.total} Würfel</b>
                <small>{variant === "traditional" ? "Einsen sind Joker" : "Höher bieten oder anzweifeln"}</small>
              </div>
            </>
          )}
        </div>
      )}

      <div className={"bar-plates" + (game.seats.length > 4 ? " many" : "")}>
        {game.seats.map((s) => {
          const active = game.actors.includes(s.seat);
          return (
            <div
              key={s.seat}
              ref={(el) => {
                if (el) plates.current.set(s.seat, el);
                else plates.current.delete(s.seat);
              }}
              className={"bar-plate" + (active ? " active" : "") + (s.alive ? "" : " out") + (s.online ? "" : " off")}
              style={{ "--hue": seatColor(game, s.seat) } as CSSProperties}
            >
              {flat && <Avatar id={s.character} />}
              <div className="plate-main">
                <b>{s.name}</b>
                {dice ? (
                  <span className="plate-info">
                    <Bottles lives={s.lives ?? 0} />
                    <span>{s.alive ? count(s.dice ?? 0, "Würfel", "Würfel") : s.out === "forfeit" ? "aufgegeben" : "vergiftet"}</span>
                  </span>
                ) : (
                <span className="plate-info">
                  <Drum pulls={s.pulls} dead={!s.alive} />
                  {s.alive ? (
                    <span>
                      {Math.min(6, s.pulls + 1)}/6 · {odds(s.pulls)}
                    </span>
                  ) : (
                    <span>{s.out === "forfeit" ? "aufgegeben" : "erschossen"}</span>
                  )}
                </span>
                )}
                {lifted && (
                  <span className="plate-dice">
                    {lifted
                      .find((d) => d.seat === s.seat)
                      ?.faces.map((f, i) => {
                        const hit = matchesFace(f, dice!.reveal!.bid.face, variant);
                        return <Die key={i} value={f} hit={hit} dim={!hit} joker={hit && f !== dice!.reveal!.bid.face} />;
                      })}
                  </span>
                )}
                {!dice && s.alive && game.phase !== "finished" && deck?.full && (
                  <span className="plate-count">{count(s.cards, "Karte", "Karten")}</span>
                )}
                {!dice && s.alive && game.phase !== "finished" && !deck?.full && (
                  <span className="plate-cards" aria-label={s.cards + " Karten"}>
                    {Array.from({ length: s.cards }, (_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                )}
                {!s.online && <small className="plate-off">offline</small>}
              </div>
              {active && game.clock && (
                <span
                  className="plate-clock"
                  key={game.turn + ":" + game.clock.left}
                  style={{ "--ms": game.clock.left + "ms", "--start": game.clock.left / game.clock.total } as CSSProperties}
                />
              )}
            </div>
          );
        })}
      </div>

      {news.big && game.phase !== "finished" && (
        <div className={"banner " + (news.tone ?? "") + (news.big.length > 11 ? " long" : "")} key={(game.beat?.n ?? 0) + news.big} role="status">
          {news.big}
        </div>
      )}

      {showReveal && (
        <div className="reveal-strip" aria-label="Aufgedeckte Karten">
          {reveal!.cards!.map((r, i) => (
            <CardFace key={i} rank={r} suit={reveal!.suits?.[i]} />
          ))}
        </div>
      )}
      {game.phase === "turn" && deck?.last && !game.actors.length && (
        <div className="reveal-strip small" aria-hidden="true">
          {Array.from({ length: deck.last.count }, (_, i) => (
            <CardBack key={i} />
          ))}
        </div>
      )}

      <p className="hud-line" aria-live="polite">
        {game.phase === "turn" && deck?.last && game.actors.length
          ? seatName(game, deck.last.seat) + " legte " + deck.last.count + " × Tischkarte · " + news.line
          : news.line}
      </p>

      {game.autopilot !== undefined && game.phase !== "finished" && (
        <p className="autopilot">Autopilot für {seatName(game, game.autopilot)}</p>
      )}

      {!!game.forfeitable?.length && (
        <div className="host-menu">
          {game.forfeitable.map((s) => (
            <button key={s} disabled={!online} onClick={() => forfeit(s)}>
              {seatName(game, s)} aufgeben lassen
            </button>
          ))}
        </div>
      )}

      {game.phase === "finished" && (
        <div className="finale-box">
          {game.winner != null && (
            <div className="winner-face">
              <Avatar id={game.seats.find((s) => s.seat === game.winner)!.character} />
            </div>
          )}
          <p className="finale-title">{news.big}</p>
          <div className="finale-actions">
            <button className="go" disabled={!online} onClick={rematch}>
              Revanche
            </button>
            <button className="back-btn" disabled={!online} onClick={lobby}>
              Zur Spielauswahl
            </button>
          </div>
        </div>
      )}

      {game.paused && <div className="pause">Pause – der Fernseher war getrennt</div>}
    </div>
  );
}
