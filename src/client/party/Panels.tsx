// Ebbe & Flut: Tafeln über dem Brett am Fernseher – Duell, Rundenbonus, Siegerehrung und die Ansage des Endspurts (Spec 4.3).
import { barrelMax, prizes, type PartySeat, type PartyView } from "../../shared/party.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { awardLooks, awardText, Coin, coinText, duelText, miniTitle, Pearl, rushStarts, seatOf, seatStyle } from "./parts.tsx";

export function Panel({ game }: { game: PartyView }) {
  switch (game.phase) {
    case "round":
      return rushStarts(game) ? <Rush /> : null;
    case "duel":
    case "clash":
      return game.duel ? <Duel game={game} /> : null;
    case "bonus":
    case "payout":
      return game.bonus ? <Bonus game={game} /> : null;
    case "awards":
      return <Award game={game} />;
    default:
      return null;
  }
}

function Rush() {
  return (
    <>
      <div className="mp-sweep" aria-hidden="true" />
      <div className="mp-panel mp-rush">
        <h2>ENDSPURT!</h2>
        <p>Die letzten drei Runden: Blau +6, Rot −6</p>
      </div>
    </>
  );
}

const who = (s: PartySeat) => (
  <>
    <Avatar id={s.character} />
    <span className="show-name">{s.name}</span>
    <BotTag seat={s.seat} />
  </>
);

function Duel({ game }: { game: PartyView }) {
  const { seats, ready, rolls, winner, bank, stake } = game.duel!;
  return (
    <div className="mp-panel mp-duel">
      <h2>FASS-DUELL</h2>
      <div className="mp-pair">
        {seats.map((seat, i) => {
          const s = seatOf(game, seat);
          if (!s) return null;
          return (
            <div key={seat} className="mp-side" style={seatStyle(seat)} data-won={winner === seat || undefined} data-lost={(winner !== undefined && winner !== seat) || undefined}>
              <p className="mp-who">{who(s)}</p>
              <strong key={rolls ? "roll" : "wait"} className="mp-cask" data-rolled={!!rolls || undefined}>
                {rolls ? rolls[i] : ready.includes(seat) ? "✓" : "?"}
              </strong>
              <small>{rolls ? "" : ready.includes(seat) ? "bereit" : `zieht 1 bis ${barrelMax}`}</small>
            </div>
          );
        })}
        <p className="mp-pot">
          <span className="mp-vs" aria-hidden="true">
            VS
          </span>
          <Coin /> {bank ? stake : 2 * stake}
          <small>{bank ? "aus der Bank" : "im Topf"}</small>
        </p>
      </div>
      {/* Das Ergebnis steht erst da, wenn die Fässer ausgerollt sind. */}
      <p key={rolls ? "roll" : "wait"} className="mp-verdict" data-late={!!rolls || undefined}>
        {rolls ? duelText(game) : "Höherer Wurf gewinnt"}
      </p>
    </div>
  );
}

// Erst die Ankündigung des Minispiels, danach seine Plätze und Münzen. Dazwischen liegt das Spiel selbst darüber.
function Bonus({ game }: { game: PartyView }) {
  const { game: mini, ranks } = game.bonus!;
  const title = miniTitle(mini.kind);
  if (!ranks)
    return mini.view ? null : (
      <div className="mp-panel">
        <p>Minispiel</p>
        <h2>{title}</h2>
        <p className="mp-stake">
          {prizes.map((coins, i) => (
            <span key={coins}>
              {i + 1}. +{coins} <Coin />
            </span>
          ))}
        </p>
      </div>
    );
  return (
    <div className="mp-panel mp-bonus">
      <h2>{title}</h2>
      <ol>
        {ranks.map(({ seat, score, place, coins }) => {
          const s = seatOf(game, seat);
          if (!s) return null;
          return (
            <li key={seat} style={seatStyle(seat)} data-first={(score > 0 && place === 1) || undefined}>
              <strong>{score > 0 ? place + "." : "–"}</strong>
              {who(s)}
              <span className="mp-prize">
                {coins > 0 && (
                  <>
                    +{coins} <Coin />
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Award({ game }: { game: PartyView }) {
  const award = game.awards?.at(-1);
  if (!award) return null;
  const { title, unit } = awardLooks[award.kind];
  return (
    <div key={award.kind} className="mp-panel mp-award">
      <h2>
        <Pearl /> BONUS-PERLE {game.awards!.length}
      </h2>
      <p>{title}</p>
      <div className="mp-winners">
        {award.seats.map((seat) => {
          const s = seatOf(game, seat);
          return (
            s && (
              <p key={seat} className="mp-who" style={seatStyle(seat)}>
                {who(s)}
              </p>
            )
          );
        })}
      </div>
      <p className="mp-verdict">
        {awardText(game, award)}
        {award.value > 0 && <small> {unit(award.value)}</small>}
      </p>
    </div>
  );
}

// Endstand: welche Bonus-Perlen es gab
export function AwardList({ game }: { game: PartyView }) {
  if (!game.awards?.length) return null;
  return (
    <ul className="mp-awards" aria-label="Bonus-Perlen">
      {game.awards.map(({ kind, seats }) => (
        <li key={kind}>
          <Pearl />
          <span>
            {awardLooks[kind].title}: <strong>{seats.map((s) => seatOf(game, s)?.name).join(", ") || "niemand"}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

// Münzen, die eine Person gerade bekommen oder verloren hat, als kurze Marke an ihrer Karte
export function Change({ amount }: { amount: number }) {
  return (
    <span className="mp-change" data-minus={amount < 0 || undefined} aria-label={coinText(Math.abs(amount)) + (amount < 0 ? " weniger" : " mehr")}>
      {amount > 0 ? "+" : "−"}
      {Math.abs(amount)}
    </span>
  );
}
