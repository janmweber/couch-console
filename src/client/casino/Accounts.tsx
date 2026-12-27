import type { CasinoAccount, CasinoView } from "../../shared/casino/types.ts";
import { Avatar } from "../Character.tsx";
import { hue, money, resultOf, signed, trend } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

// Kontoleiste in Lounge und an Tischen. Links bleibt Platz für das Zahnrad des Einstellungsmenüs.
export function Accounts({ game }: { game: CasinoView }) {
  return (
    <ul className="cs-accounts" data-solid>
      {game.accounts.map((account) => (
        <li
          key={account.seat}
          style={hue(account.seat)}
          data-off={!account.online || undefined}
          data-ready={(game.table?.stage === "bet" && game.table.ready.includes(account.seat)) || undefined}
        >
          <Avatar id={account.character} seat={account.seat} />
          <span className="cs-name">
            {account.name}
            <BotTag seat={account.seat} />
          </span>
          <strong>{money(account.chips)}</strong>
          <Status game={game} account={account} />
          {account.creditCount > 0 && (
            <span className="cs-debts" aria-label={account.creditCount + " Nachkredite"}>
              K×{account.creditCount}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Status({ game, account }: { game: CasinoView; account: CasinoAccount }) {
  const { table } = game;
  if (!account.online) return <span className="cs-status">offline</span>;
  if (table?.stage === "play")
    return <span className="cs-status">{account.inPlay ? "setzt " + money(account.inPlay) : "setzt aus"}</span>;
  const result = table && resultOf(table, account.seat);
  if (result) {
    const gain = result.payout - result.stake;
    return (
      <span className="cs-status cs-gain" data-trend={trend(gain)}>
        {signed(gain)}
      </span>
    );
  }
  return (
    <span className="cs-status" data-trend={trend(account.net)}>
      {signed(account.net)}
    </span>
  );
}
