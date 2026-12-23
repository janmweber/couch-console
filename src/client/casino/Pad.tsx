import { useState, type ReactNode } from "react";
import {
  chipRow,
  minStake,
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
import { accountOf, clockText, hue, money, resultOf, signed, title, trend, useSeconds } from "./util.ts";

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
        <Avatar id={player.character} />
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
        <Betting table={table} me={me} account={account} chip={chip} pick={pick} online={online} send={send} />
      ) : table ? (
        <Watching table={table} account={account} />
      ) : (
        <Note head="Lounge">
          Der Host sucht den nächsten Tisch aus.
          <Credit account={account} />
        </Note>
      )}
    </div>
  );
}

function Note({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="cs-note" role="status">
      <h1>{head}</h1>
      <div>{children}</div>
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

function Betting({
  table,
  me,
  account,
  chip,
  pick,
  online,
  send,
}: {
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
  const room = roomFor(account.chips, table.limit, placed);
  const ready = table.ready.includes(me.seat);
  const locked = !online || ready;
  const row = chipRow(account.chips, table.limit);
  // Ein gewählter Wert, der nicht mehr ins Guthaben passt, fällt auf den größten passenden zurück.
  const chosen = chip === "max" || row.includes(chip) ? chip : (row.at(-1) ?? "max");
  const broke = account.chips < minStake;
  return (
    <div className="cs-betting">
      {broke ? (
        <Note head="Keine Chips mehr">Du setzt aus und behältst dein Konto bis zum Kassensturz.</Note>
      ) : (
        <>
          <ui.Pad
            slip={slip}
            blocked={locked || (chosen === "max" ? room < minStake : chosen > room)}
            place={(spot) => send({ type: "place", spot, amount: chosen })}
          />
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
                disabled={locked || (value === "max" ? room < minStake : value > room)}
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
        </>
      )}
      <button
        className="cs-go"
        aria-pressed={ready}
        disabled={!online}
        onClick={() => send({ type: "ready", ready: !ready })}
      >
        {ready ? "Doch noch ändern" : placed ? "Bereit" : "Aussetzen"}
      </button>
    </div>
  );
}

const shownBets = 8;

// Laufende Runde und Auszahlung.
function Watching({ table, account }: { table: CasinoTable; account: CasinoAccount }) {
  const ui = tables[table.game.kind];
  if (table.stage === "play") {
    const slip = table.stakes?.find((s) => s.seat === account.seat)?.slip;
    if (!slip) return <Note head="Du setzt aus">Schau auf den Fernseher.</Note>;
    return (
      <Note head="Schau auf den Fernseher!">
        Dein Einsatz: {money(account.inPlay)}
        <ul className="cs-slip">
          {slip.slice(0, shownBets).map((bet) => (
            <li key={bet.spot}>
              <span>{ui.spotName(bet.spot)}</span>
              <strong>{money(bet.amount)}</strong>
            </li>
          ))}
        </ul>
        {slip.length > shownBets && <>und {slip.length - shownBets} weitere Felder</>}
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
    >
      {outcome}
      <dl className="cs-credit">
        <dt>Einsatz</dt>
        <dd>{money(result.stake)}</dd>
        <dt>Auszahlung</dt>
        <dd>{money(result.payout)}</dd>
        <dt>Neuer Stand</dt>
        <dd>{money(account.chips)}</dd>
      </dl>
    </Note>
  );
}

function Spectator({ game, online, send }: { game: CasinoView; online: boolean; send: Send }) {
  if (game.phase === "summary")
    return <Note head="Der Abend ist vorbei">Beim nächsten Casino-Abend bist du dabei.</Note>;
  const { table } = game;
  return (
    <div className="cs-betting">
      <Note head={table ? tables[table.game.kind].title : "Lounge"}>
        {table && <>Runde {table.round}. </>}Du schaust zu.
        <ul className="cs-slip">
          {game.accounts.map((a) => (
            <li key={a.seat} style={hue(a.seat)}>
              <span className="cs-name">{a.name}</span>
              <strong>{money(a.chips)}</strong>
            </li>
          ))}
        </ul>
      </Note>
      <button className="cs-go" disabled={!online} onClick={() => send({ type: "join" })}>
        Mit {money(game.setup.credit)} Chips einsteigen
      </button>
    </div>
  );
}

// Kassensturz im Kassenbon-Stil.
function Receipt({ game, account }: { game: CasinoView; account: CasinoAccount }) {
  const rank = game.summary?.ranks.find((r) => r.seat === account.seat)?.rank;
  const rows: [string, string][] = [
    ["Startkredit", money(account.startingCredit)],
    [`Nachkredite (${account.creditCount})`, money(account.extraCreditTaken)],
    ["Endbestand", money(account.chips)],
    ["Gespielte Runden", money(account.roundsPlayed)],
    ["Größter Gewinn", money(account.biggestWin)],
    ["Gesamteinsatz", money(account.totalWagered)],
  ];
  return (
    <div className="cs-receipt" role="status">
      <h1>Kassensturz</h1>
      <p>
        Platz {rank} von {game.accounts.length}
      </p>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="cs-total">
          <dt>Netto</dt>
          <dd>{signed(account.net)}</dd>
        </div>
      </dl>
      <p>Danke für den Besuch im {title}!</p>
    </div>
  );
}
