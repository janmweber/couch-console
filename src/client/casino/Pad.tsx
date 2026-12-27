import { useState, type ReactNode } from "react";
import {
  chipRow,
  minStake,
  owed,
  roomFor,
  slipSum,
  type CasinoAccount,
  type CasinoAction,
  type CasinoMe,
  type CasinoTable,
  type CasinoView,
} from "../../shared/casino/types.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { tables } from "./tables/index.ts";
import { accountOf, awardName, clockText, creditParts, hue, money, resultOf, signed, title, trend, useSeconds } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

type Send = (action: CasinoAction) => void;
type Chip = number | "max";

// Handy: flacher 2D-Controller. Alles Sichtbare kommt vom Server, nur der gewählte Jetonwert ist lokal.
export function CasinoPad({
  game,
  player,
  online,
  send,
}: {
  game: CasinoView;
  player: Player;
  online: boolean;
  send: Send;
}) {
  const [chip, pick] = useState<Chip>(50);
  const seconds = useSeconds(game);
  const account = accountOf(game, player.seat);
  const { table, me } = game;
  return (
    <div className="cs-hand" style={hue(player.seat)}>
      <div className="cs-bar">
        <Avatar id={player.character} seat={player.seat} />
        <span className="cs-name">{player.name}</span>
        {account && (
          <>
            <strong aria-label={money(account.chips) + " Chips"}>{money(account.chips)}</strong>
            <span data-trend={trend(account.net)} aria-label={"Netto " + signed(account.net)}>
              {signed(account.net)}
            </span>
          </>
        )}
        {table?.stage === "bet" && seconds !== undefined && (
          <span className="cs-clock" data-low={seconds <= 5 || undefined} role="timer">
            {clockText(seconds)}
          </span>
        )}
      </div>
      {game.phase === "setup" ? (
        <Note head={title}>Gleich öffnet das Casino. Alle starten mit {money(game.setup.credit)} Chips.</Note>
      ) : !account ? (
        <Spectator game={game} online={online} send={send} />
      ) : game.phase === "summary" ? (
        <Receipt game={game} account={account} />
      ) : table?.stage === "bet" && me ? (
        <Betting game={game} table={table} me={me} account={account} chip={chip} pick={pick} online={online} send={send} />
      ) : table ? (
        <Watching game={game} table={table} account={account} online={online} send={send} />
      ) : (
        <div className="cs-betting cs-split">
          <Note head="Lounge" aside={<Credit account={account} />}>
            Der Host sucht den nächsten Tisch aus.
          </Note>
          <MoreCredit game={game} online={online} send={send} />
        </div>
      )}
    </div>
  );
}

// Mitteilung mit optionalem Beiwerk: hochkant darunter, quer daneben.
function Note({ head, aside, children }: { head: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="cs-note" role="status">
      <div className="cs-say">
        <h1>{head}</h1>
        <div>{children}</div>
      </div>
      {aside && <div className="cs-aside">{aside}</div>}
    </div>
  );
}

function Credit({ account }: { account: CasinoAccount }) {
  return (
    <dl className="cs-credit">
      <dt>Chips</dt>
      <dd>{money(account.chips)}</dd>
      <dt>Kredit</dt>
      <dd>{money(account.totalCredit)}</dd>
      <dt>Netto</dt>
      <dd data-trend={trend(account.net)}>{signed(account.net)}</dd>
    </dl>
  );
}

// Nachkredit in fester Stückelung, nur für alle unter dem Mindesteinsatz. Ob er erlaubt ist, sagt der Server.
function MoreCredit({ game, online, send }: { game: CasinoView; online: boolean; send: Send }) {
  if (!game.me?.canCredit) return null;
  const { extra, interest } = game.setup;
  return (
    <div className="cs-side">
      <button className="cs-go cs-more" disabled={!online} onClick={() => send({ type: "credit" })}>
        Nachkredit +{money(extra)}
        {interest > 0 && <span>Rückzahlung {money(owed(extra, interest))}</span>}
      </button>
    </div>
  );
}

function Betting({
  game,
  table,
  me,
  account,
  chip,
  pick,
  online,
  send,
}: {
  game: CasinoView;
  table: CasinoTable;
  me: CasinoMe;
  account: CasinoAccount;
  chip: Chip;
  pick: (chip: Chip) => void;
  online: boolean;
  send: Send;
}) {
  const ui = tables[table.game.kind];
  const slip = me.slip ?? [];
  const placed = slipSum(slip);
  // Wo nur ein Feld gilt, ersetzt ein anderes den bisherigen Zettel und macht dessen Chips wieder frei.
  const roomOn = (spot?: string) =>
    roomFor(
      account.chips,
      table.limit,
      ui.exclusive ? slipSum(slip.filter((bet) => bet.spot === spot)) : placed,
    );
  const room = roomOn();
  const ready = table.ready.includes(me.seat);
  const locked = !online || ready;
  const row = chipRow(account.chips, table.limit);
  // Ein gewählter Wert, der nicht mehr ins Guthaben passt, fällt auf den größten passenden zurück.
  const chosen = chip === "max" || row.includes(chip) ? chip : (row.at(-1) ?? "max");
  const fits = (value: Chip, space: number) => (value === "max" ? space >= minStake : value <= space);
  const readyButton = (
    <button
      className="cs-go"
      aria-pressed={ready}
      disabled={!online}
      onClick={() => send({ type: "ready", ready: !ready })}
    >
      {ready ? "Doch noch ändern" : placed ? "Bereit" : "Aussetzen"}
    </button>
  );
  if (account.chips < minStake)
    return (
      <div className="cs-betting cs-split">
        <Note head="Keine Chips mehr" aside={<Credit account={account} />}>
          {me.canCredit ? "Hol dir einen Nachkredit oder setz diese Runde aus." : "Du setzt diese Runde aus."}
        </Note>
        <div className="cs-side">
          <MoreCredit game={game} online={online} send={send} />
          {readyButton}
        </div>
      </div>
    );
  return (
    <div className="cs-betting cs-split">
      <div className="cs-main">
        <ui.Pad
          slip={slip}
          table={table}
          blocked={(spot) => locked || !fits(chosen, roomOn(spot))}
          place={(spot) => send({ type: "place", spot, amount: chosen })}
        />
      </div>
      <div className="cs-side">
        <p className="cs-placed" role="status">
          {ready ? "Bereit. Warte auf die anderen." : `Gesetzt ${money(placed)} · frei ${money(account.chips - placed)}`}
        </p>
        <div className="cs-chips" role="group" aria-label="Jeton wählen">
          {[...row, "max" as const].map((value) => (
            <button
              key={value}
              className="cs-chip"
              data-value={value}
              aria-pressed={chosen === value}
              disabled={locked || !fits(value, room)}
              onClick={() => pick(value)}
            >
              {value === "max" ? "Max" : money(value)}
            </button>
          ))}
        </div>
        <div className="cs-tools">
          <button disabled={locked || !slip.length} onClick={() => send({ type: "undo" })}>
            Zurück
          </button>
          <button disabled={locked || !slip.length} onClick={() => send({ type: "clear" })}>
            Leeren
          </button>
          <button
            disabled={locked || !me.repeat || me.repeat > roomFor(account.chips, table.limit, 0)}
            onClick={() => send({ type: "repeat" })}
          >
            Wiederholen
          </button>
        </div>
        {readyButton}
      </div>
    </div>
  );
}

const shownBets = 8;

type WatchingProps = {
  game: CasinoView;
  table: CasinoTable;
  account: CasinoAccount;
  online: boolean;
  send: Send;
};

// Laufende Runde und Auszahlung, unten bei Bedarf der Nachkredit.
function Watching(props: WatchingProps) {
  return (
    <div className="cs-betting cs-split">
      <Round {...props} />
      <MoreCredit {...props} />
    </div>
  );
}

function Round({ table, account, online, send }: WatchingProps) {
  const ui = tables[table.game.kind];
  if (table.stage === "play") {
    const slip = table.stakes?.find((s) => s.seat === account.seat)?.slip;
    if (!slip)
      return account.roundsPlayed ? (
        <Note head="Du setzt aus">Schau auf den Fernseher.</Note>
      ) : (
        <Note head="Willkommen!">Ab der nächsten Runde setzt du mit.</Note>
      );
    if (ui.Play)
      return (
        <ui.Play table={table} account={account} online={online} move={(move) => send({ type: "play", move })} />
      );
    return (
      <Note
        head="Schau auf den Fernseher!"
        aside={
          <>
            <ul className="cs-slip" data-many={slip.length > 4 || undefined}>
              {slip.slice(0, shownBets).map((bet) => (
                <li key={bet.spot}>
                  <span className="cs-name">{ui.spotName(bet.spot)}</span>
                  <strong>{money(bet.amount)}</strong>
                </li>
              ))}
            </ul>
            {slip.length > shownBets && <>und {slip.length - shownBets} weitere Felder</>}
          </>
        }
      >
        Dein Einsatz: {money(account.inPlay)}
      </Note>
    );
  }
  if (table.outcome === "empty") return <Note head="Niemand hat gesetzt">Der Host startet die nächste Runde.</Note>;
  if (table.outcome === "void") return <Note head="Runde abgebrochen">Dein Einsatz ist wieder frei.</Note>;
  const result = resultOf(table, account.seat);
  const outcome = ui.outcome(table.game);
  if (!result) return <Note head={outcome}>Du hast ausgesetzt.</Note>;
  const gain = result.payout - result.stake;
  return (
    <Note
      head={
        <span className="cs-big" data-trend={trend(gain)}>
          {signed(gain)}
        </span>
      }
      aside={
        <dl className="cs-credit">
          <dt>Einsatz</dt>
          <dd>{money(result.stake)}</dd>
          <dt>Auszahlung</dt>
          <dd>{money(result.payout)}</dd>
          <dt>Neuer Stand</dt>
          <dd>{money(account.chips)}</dd>
        </dl>
      }
    >
      {outcome}
    </Note>
  );
}

// Nachzügler ohne Konto: Live-Stand des Abends und der Einstieg mit vollem Startkredit.
function Spectator({ game, online, send }: { game: CasinoView; online: boolean; send: Send }) {
  const { table, summary } = game;
  const seconds = useSeconds(game);
  if (summary)
    return (
      <Note head="Der Abend ist vorbei" aside={<Standings game={game} />}>
        Beim nächsten Casino-Abend bist du dabei.
      </Note>
    );
  return (
    <div className="cs-betting cs-split">
      <Note head={table ? tables[table.game.kind].title : "Lounge"} aside={<Standings game={game} />}>
        {table ? (
          <>
            Runde {table.round} · {stageText(table, seconds)}
          </>
        ) : (
          "Der Host sucht den nächsten Tisch aus."
        )}
      </Note>
      <div className="cs-side">
        <p className="cs-placed">
          Du schaust zu.{" "}
          {table?.stage === "bet"
            ? "Steig ein und setz sofort mit!"
            : table
              ? "Steig ein, ab der nächsten Setzphase bist du dabei."
              : "Steig ein, bevor es losgeht."}
        </p>
        <button className="cs-go cs-join" disabled={!online} onClick={() => send({ type: "join" })}>
          Mit {money(game.setup.credit)} Chips einsteigen
          <span>Voller Startkredit wie alle anderen</span>
        </button>
      </div>
    </div>
  );
}

function stageText(table: CasinoTable, seconds?: number) {
  if (table.stage === "bet") return "Setzphase" + (seconds === undefined ? "" : " " + clockText(seconds));
  if (table.stage === "play") return "Runde läuft";
  if (table.outcome === "empty") return "Niemand hat gesetzt";
  if (table.outcome === "void") return "Runde abgebrochen";
  return tables[table.game.kind].outcome(table.game) ?? "Auszahlung";
}

// Live-Konten: im Spiel mit Einsatz, nach der Runde mit Ergebnis, sonst mit Netto-Saldo.
function Standings({ game }: { game: CasinoView }) {
  const { table, accounts, summary } = game;
  const order = summary?.ranks.flatMap(({ seat }) => accountOf(game, seat) ?? []) ?? accounts;
  return (
    <ul className="cs-slip cs-live" data-many={accounts.length > 4 || undefined}>
      {order.map((a) => {
        const result = table && resultOf(table, a.seat);
        const change = result ? result.payout - result.stake : a.net;
        const playing = table?.stage === "play" && a.inPlay > 0;
        return (
          <li key={a.seat} style={hue(a.seat)} data-off={!a.online || undefined}>
            <Avatar id={a.character} seat={a.seat} />
            <span className="cs-name">
              {a.name}
              <BotTag seat={a.seat} />
            </span>
            <strong>{money(a.chips)}</strong>
            <span className="cs-change" data-trend={playing ? undefined : trend(change)}>
              {!a.online ? "offline" : playing ? "setzt " + money(a.inPlay) : signed(change)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// Kassensturz im Kassenbon-Stil.
function Receipt({ game, account }: { game: CasinoView; account: CasinoAccount }) {
  const rank = game.summary?.ranks.find((r) => r.seat === account.seat)?.rank;
  const won = game.summary?.awards.filter((award) => award.seats.includes(account.seat)) ?? [];
  const { drawn, interest } = creditParts(game, account);
  const rows: [string, string][] = [
    ["Startkredit", money(account.startingCredit)],
    [`Nachkredit ${account.creditCount} × ${money(game.setup.extra)}`, money(drawn)],
    ...(interest ? [[`Zins ${game.setup.interest} %`, money(interest)] as [string, string]] : []),
    ["Gesamtkredit", money(account.totalCredit)],
    ["Endbestand", money(account.chips)],
    ["Gespielte Runden", money(account.roundsPlayed)],
    ["Größter Gewinn", money(account.biggestWin)],
    ["Gesamteinsatz", money(account.totalWagered)],
  ];
  return (
    <div className="cs-receipt" role="status">
      <div className="cs-receipt-head">
        <h1>Kassensturz</h1>
        <p>
          {account.name} · Platz {rank} von {game.accounts.length}
        </p>
        {won.length > 0 && <p className="cs-titles">{won.map((award) => awardName[award.kind]).join(" · ")}</p>}
      </div>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <dl className="cs-total">
        <div>
          <dt>Netto</dt>
          <dd>{signed(account.net)}</dd>
        </div>
      </dl>
      <p className="cs-receipt-foot">Danke für den Besuch im {title}!</p>
    </div>
  );
}
