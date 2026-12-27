import type { CasinoAccount, CasinoAward, CasinoView } from "../../shared/casino/types.ts";
import { Avatar } from "../Character.tsx";
import type { CSSProperties } from "react";
import { accountOf, awardName, creditParts, hue, money, nameOf, signed, trend } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

// „= 1.000 + 2 × 500 + Zins 100“
function creditText(game: CasinoView, a: CasinoAccount) {
  if (!a.creditCount) return "";
  const { interest } = creditParts(game, a);
  return (
    `= ${money(a.startingCredit)} + ${a.creditCount} × ${money(game.setup.extra)}` +
    (interest ? ` + Zins ${money(interest)}` : "")
  );
}

const awardText: Record<CasinoAward["kind"], (value: number) => string> = {
  roller: (value) => `Netto ${signed(value)}`,
  debt: (value) => `Nachkredit ${money(value)}`,
  lucky: (value) => `${signed(value)} in einer Runde`,
};

export function Summary({
  game,
  online,
  again,
  lobby,
}: {
  game: CasinoView;
  online: boolean;
  again: () => void;
  lobby: () => void;
}) {
  if (!game.summary) return null;
  const { ranks, house, awards } = game.summary;
  return (
    <div className="cs-summary">
      <h1>Kassensturz</h1>
      {awards.length > 0 && (
        <ul className="cs-awards">
          {awards.map(({ kind, seats, value }) => (
            <li key={kind} className="cs-panel" data-award={kind}>
              <span>{awardName[kind]}</span>
              <strong className="cs-name">{seats.map((seat) => nameOf(game, seat)).join(" & ")}</strong>
              <span>{awardText[kind](value)}</span>
            </li>
          ))}
        </ul>
      )}
      <table className="cs-panel">
        <thead>
          <tr>
            <th scope="col">Rang</th>
            <th scope="col">Name</th>
            <th scope="col">Endbestand</th>
            <th scope="col">Kredit</th>
            <th scope="col">Netto</th>
          </tr>
        </thead>
        <tbody>
          {ranks.map(({ seat, rank }, i) => {
            const account = accountOf(game, seat);
            if (!account) return null;
            return (
              <tr
                key={seat}
                style={{ ...hue(seat), "--wait": (ranks.length - 1 - i) * 160 + "ms" } as CSSProperties}
                data-first={rank === 1 || undefined}>
                <td>{rank}.</td>
                <td>
                  <div className="cs-person">
                    <Avatar id={account.character} seat={account.seat} />
                    <span className="cs-name">
                      {account.name}
                      <BotTag seat={seat} />
                    </span>
                  </div>
                </td>
                <td>{money(account.chips)}</td>
                <td>
                  {money(account.totalCredit)} <span className="cs-parts">{creditText(game, account)}</span>
                </td>
                <td className="cs-net" data-trend={trend(account.net)}>
                  {signed(account.net)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="cs-foot">
        <span>
          Das Haus: <strong data-trend={trend(house)}>{signed(house)}</strong>
        </span>
        <div className="cs-actions">
          <button className="cs-quiet" disabled={!online} onClick={lobby}>
            Zur Spielauswahl
          </button>
          <button className="cs-go" disabled={!online} onClick={again}>
            Neuer Casino-Abend
          </button>
        </div>
      </div>
    </div>
  );
}
