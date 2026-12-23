import type { CasinoAccount, CasinoView } from "../../shared/casino/types.ts";
import { Avatar } from "../Character.tsx";
import { accountOf, hue, money, signed, trend } from "./util.ts";

// „2.000 = 1.000 + 2 × 500“
function creditText(a: CasinoAccount) {
  if (!a.creditCount) return money(a.totalCredit);
  return `${money(a.totalCredit)} = ${money(a.startingCredit)} + ${a.creditCount} × ${money(a.extraCreditTaken / a.creditCount)}`;
}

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
  const { ranks, house } = game.summary;
  return (
    <div className="cs-summary">
      <h1>Kassensturz</h1>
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
          {ranks.map(({ seat, rank }) => {
            const account = accountOf(game, seat);
            if (!account) return null;
            return (
              <tr key={seat} style={hue(seat)} data-first={rank === 1 || undefined}>
                <td>{rank}.</td>
                <td>
                  <div className="cs-person">
                    <Avatar id={account.character} />
                    <span className="cs-name">{account.name}</span>
                  </div>
                </td>
                <td>{money(account.chips)}</td>
                <td>{creditText(account)}</td>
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
