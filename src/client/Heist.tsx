// Museums-Einbruch: Weiche zwischen TV (Host) und den drei Handy-Rollen.
import { lazy, Suspense, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";
import {
  bundles,
  chargesFor,
  durations,
  grid,
  guardCount,
  mapKeys,
  mapNames,
  maxPlayers,
  roomOf,
  stationNames,
  targets,
  type BoardEntry,
  type HeistCommand,
  type HeistPublic,
  type HeistView,
} from "../shared/heist.ts";
import { BotTag } from "./BotTag.tsx";
import { Avatar } from "./Character.tsx";
import { colors } from "./duel/Booths.tsx";
import { MapThumb, Plan } from "./heist/Plan.tsx";
import { clock, outcomeText, SecurityPad, ThiefPad, WatchPad } from "./heist/Pads.tsx";
import { useHeistAudio } from "./heist/sound.ts";
import { unlock } from "./bomb/sound.ts";
import "./heist/heist.css";

const loadTV = () => import("./heist/TV.tsx");
const TV = lazy(loadTV);
type Props = {
  game: HeistView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};
const exhibitIcons = { krone: "♛", diamant: "◆", gemaelde: "▣", statue: "♜", vase: "⚱" };
const roleNames = { thief: "Dieb", security: "Sicherheit", watch: "Zuschauer" };

export function HeistGame({ game, view, socket, online }: Props) {
  const send = (cmd: HeistCommand, volatile = false) => {
    if (!socket.connected) return;
    (volatile ? socket.volatile : socket).emit("heist", game.id, game.round, cmd);
  };
  if (view.role === "host")
    return (
      <div className="heist">
        <HeistScreen game={game as HeistPublic} view={view} socket={socket} online={online} send={send} />
      </div>
    );
  const seat = view.player.seat;
  return (
    <div className="heist" onContextMenu={(e) => e.preventDefault()}>
      {game.role === "thief" ? (
        <ThiefPad game={game} seat={seat} available={online} send={send} />
      ) : game.role === "security" ? (
        <SecurityPad game={game} seat={seat} available={online} send={send} />
      ) : (
        <WatchPad game={game} seat={seat} />
      )}
      {!online && <div className="heist-lost">Verbindung unterbrochen</div>}
    </div>
  );
}

// Der Grund für den Rundensieg in einem Satz, nur aus öffentlichen Daten.
function reason(game: HeistPublic) {
  const g = grid(game.map);
  const stolen = game.loot.filter(Boolean).length;
  if (game.outcome === "escaped")
    return `Mit ${stolen} von ${g.vitrines.length} Exponaten durch den Fluchtschacht entkommen.`;
  if (game.outcome === "caught") {
    const room = game.exposed ? roomOf(g, Math.floor(game.exposed.x), Math.floor(game.exposed.z)) : "Museum";
    return `Der Dieb wurde im ${room} gestellt – ${stolen} von ${game.target} Exponaten erbeutet.`;
  }
  if (game.outcome === "timeout")
    return `Die Zeit ist abgelaufen – nur ${stolen} von ${game.target} Exponaten erbeutet.`;
  return "Die Runde wurde abgebrochen. Es gibt keine Punkte.";
}

function winners(board: BoardEntry[]) {
  const top = Math.max(...board.map((b) => b.points));
  return top > 0 ? board.filter((b) => b.points === top) : [];
}

function HeistScreen({
  game,
  view,
  socket,
  online,
  send,
}: {
  game: HeistPublic;
  view: Extract<View, { role: "host" }>;
  socket: Props["socket"];
  online: boolean;
  send: (cmd: HeistCommand) => void;
}) {
  const g = grid(game.map);
  const player = (seat: number) => view.players[seat - 1];
  const thief = game.members.find((m) => m.thief);
  // Ton nur am TV, nur aus öffentlichen Daten; wird beim Verlassen des Spiels wieder geschlossen.
  const audio = useHeistAudio(game);
  useEffect(() => {
    if (game.phase === "setup") void loadTV();
  }, [game.phase]);
  const [ticker, setTicker] = useState(game.ticker);
  useEffect(() => {
    if (game.ticker) setTicker(game.ticker);
    else {
      const t = setTimeout(() => setTicker(undefined), 600);
      return () => clearTimeout(t);
    }
  }, [game.ticker?.id]);

  if (game.phase === "setup") {
    const ready = game.members.every((m) => player(m.seat)?.online);
    const security = game.members.length - 1;
    const team = bundles(security);
    return (
      <div className="heist-card">
        <small key={game.map} className="swap">
          ✦ {mapNames[game.map]} ✦
        </small>
        <h1>Museums-Einbruch</h1>
        <p>
          Eine Person bricht unsichtbar ins Museum ein und stiehlt {game.setup.target} von 5 Exponaten. Alle anderen
          bewachen es mit Scheinwerfern, Kameras, Laser-Schranken, Wachen und Sicherheitstüren – der Dieb blitzt am
          Fernseher nur auf, wenn er Lärm macht oder im Licht steht. Mit Köder und Störsender legt er falsche Spuren.
        </p>
        <h2>Welches Museum?</h2>
        <div className="heist-maps" role="group" aria-label="Grundriss">
          {mapKeys.map((key) => {
            const def = grid(key).def;
            return (
              <button
                key={key}
                disabled={!online}
                aria-pressed={game.map === key}
                onClick={() => send({ type: "map", map: key })}
              >
                <MapThumb map={key} />
                <strong>{def.name}</strong>
                <span>{def.blurb}</span>
                <small>
                  {def.lasers.length} Laser · {def.cameras.length} {def.cameras.length === 1 ? "Kamera" : "Kameras"} ·{" "}
                  {grid(key).doors.length} Türen · {grid(key).exits.length} Fluchtschächte
                </small>
              </button>
            );
          })}
        </div>
        <h2>Wer ist der Dieb?</h2>
        <div className="heist-cast">
          {game.members.map((m) => (
            <button
              key={m.seat}
              disabled={!online}
              aria-pressed={!game.setup.random && game.setup.thief === m.seat}
              onClick={() => send({ type: "thief", seat: m.seat })}
            >
              <Avatar id={m.character} />
              <strong>
                {m.name}
                <BotTag seat={m.seat} />
              </strong>
              <span>{!game.setup.random && game.setup.thief === m.seat ? "Dieb" : "Sicherheit"}</span>
            </button>
          ))}
          <button disabled={!online} aria-pressed={game.setup.random} onClick={() => send({ type: "random" })}>
            <span className="dice">?</span>
            <strong>Zufall</strong>
            <span>wird beim Start gelost</span>
          </button>
        </div>
        {game.board.length > maxPlayers && (
          <>
            <h2>Wer spielt mit?</h2>
            <p className="heist-hint-tv">Höchstens {maxPlayers} spielen, die anderen schauen zu und rotieren später ein.</p>
            <div className="heist-cast heist-bench" role="group" aria-label="Besetzung">
              {game.board.map((b) => {
                const playing = b.role !== "watch";
                return (
                  <button
                    key={b.seat}
                    disabled={!online || b.role === "thief" || (!playing && game.members.length >= maxPlayers) || (playing && game.members.length <= 2)}
                    aria-pressed={playing}
                    onClick={() => send({ type: "watch", seat: b.seat, on: playing })}
                  >
                    <Avatar id={b.character} />
                    <strong>
                      {b.name}
                      <BotTag seat={b.seat} />
                    </strong>
                    <span>{b.role === "thief" ? "Dieb" : playing ? "spielt mit" : "schaut zu"}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div className="heist-options">
          <div role="group" aria-label="Dauer">
            {durations.map((s) => (
              <button key={s} disabled={!online} aria-pressed={game.setup.seconds === s} onClick={() => send({ type: "seconds", seconds: s })}>
                {clock(s)} min
              </button>
            ))}
          </div>
          <div role="group" aria-label="Beuteziel">
            {targets.map((n) => (
              <button key={n} disabled={!online} aria-pressed={game.setup.target === n} onClick={() => send({ type: "target", target: n })}>
                {n} von 5
              </button>
            ))}
          </div>
          <div role="group" aria-label="Rotation">
            <button disabled={!online} aria-pressed={game.setup.rotation} onClick={() => send({ type: "rotation", on: !game.setup.rotation })}>
              {game.setup.rotation ? "Rotation: jeder wird Dieb" : "Rotation aus: eine Runde"}
            </button>
          </div>
        </div>
        <p>
          {game.members.length} Spieler · Tarnung {chargesFor(game.members.length)} Ladungen ·{" "}
          {guardCount(game.members.length)} {guardCount(game.members.length) === 1 ? "Wache" : "Wachen"}
          {game.watchers.length > 0 && " · " + game.watchers.length + " schauen zu"}
          {game.setup.rotation && game.rounds > 1 && " · " + game.rounds + " Runden"}
        </p>
        <div className="heist-split" aria-label="Aufgabenverteilung der Sicherheit">
          {team.map((b, i) => (
            <span key={i}>
              {b.map((s) => stationNames[s]).join(" + ")}
            </span>
          ))}
        </div>
        <button
          className="heist-go"
          disabled={!online || !ready}
          onClick={() => {
            unlock();
            send({ type: "begin" });
          }}
        >
          {ready ? "Einbruch starten" : "Warte auf Verbindung …"}
        </button>
        <button className="return" disabled={!online} onClick={() => send({ type: "back" })}>
          Zur Spielauswahl
        </button>
      </div>
    );
  }
  const stolen = game.loot.filter(Boolean).length;
  const done = game.phase === "result" || game.phase === "finished";
  const finished = game.phase === "finished";
  const series = game.setup.rotation && game.rounds > 1;
  const sorted = [...game.board].sort((a, b) => b.points - a.points || a.seat - b.seat);
  const watching = game.board.filter((b) => b.role === "watch");
  const nextThief = game.next && game.board.find((b) => b.seat === game.next!.thief);
  // Zuschauer, die in der nächsten Runde mitspielen.
  const incoming = (game.next?.cast ?? []).map((s) => game.board.find((b) => b.seat === s)).filter((b) => b?.role === "watch");
  return (
    <div className="heist-tv">
      <Suspense fallback={<Plan game={game} className="fallback" />}>
        {/* Karten- und Rundenwechsel bauen die Szene neu auf: sauberes dispose() der alten, Vorhang für die neue. */}
        <TV key={game.id + ":" + game.round + ":" + game.map} game={game} />
      </Suspense>
      <div className="hud-curtain" key={"c" + game.id + ":" + game.round + ":" + game.map} aria-hidden>
        <strong>{mapNames[game.map]}</strong>
        <span>{game.rounds > 1 ? "Runde " + game.round + " von " + game.rounds : "Der Einbruch beginnt"}</span>
      </div>
      <div className="hud top">
        <div>
          <div className={"hud-clock" + (game.phase === "heist" && game.seconds <= 30 ? " urgent" : "")}>
            {game.phase === "brief" ? "Start " + game.seconds : clock(game.seconds)}
          </div>
          {game.rounds > 1 && (
            <small className="hud-round">
              Runde {game.round}/{game.rounds}
            </small>
          )}
        </div>
        <div className="hud-loot">
          <span>
            {g.def.exhibits.map((e, i) => (
              <span key={i} className={"ex" + (game.loot[i] ? " gone" : "")} aria-hidden>
                {exhibitIcons[e]}
              </span>
            ))}
          </span>
          <strong>
            {stolen}/{game.target} Exponate
          </strong>
        </div>
        <div className="hud-charges" aria-label={"Tarnung " + game.charges}>
          <small>Tarnung</small>
          {"●".repeat(game.charges)}
          <span>{"○".repeat(Math.max(0, game.maxCharges - game.charges))}</span>
        </div>
      </div>
      {game.alarm && !done && <div className="hud-alarm" aria-hidden />}
      {game.alarm && !done && <div className="hud-alarm-text">{game.alarm.text}</div>}
      {game.alarm && !done && <div className="hud-flash" key={game.alarm.text + (game.tick + game.alarm.ticks)} aria-hidden />}
      {game.exitOpen && !done && !game.alarm && <div className="hud-exit">FLUCHTWEG OFFEN!</div>}
      <div className="hud-ticker" aria-live="assertive">
        {ticker?.text}
      </div>
      <aside className="hud-roles">
        {thief && (
          <div className="thief">
            <Avatar id={thief.character} />
            <span>
              <strong>
                {thief.name}
                <BotTag seat={thief.seat} />
              </strong>
              <small>Dieb</small>
            </span>
            <em className={player(thief.seat)?.online ? "on" : ""} />
          </div>
        )}
        {game.members
          .filter((m) => !m.thief)
          .map((m) => (
            <div key={m.seat} style={{ borderColor: colors[(m.seat - 1) % colors.length] }}>
              <Avatar id={m.character} />
              <span>
                <strong>
                  {m.name}
                  <BotTag seat={m.seat} />
                </strong>
                <small>{m.stations.map((s) => stationNames[s]).join(" · ") || "getrennt"}</small>
              </span>
              <em className={player(m.seat)?.online ? "on" : ""} />
            </div>
          ))}
        {watching.length > 0 && (
          <div className="watchers">
            <span>
              <small>Zuschauer</small>
              <strong>{watching.map((b) => b.name).join(", ")}</strong>
            </span>
          </div>
        )}
      </aside>
      {game.phase === "brief" && (
        <div className="hud-brief">
          <h2>{game.rounds > 1 ? "Runde " + game.round + ": Das Museum schließt …" : "Das Museum schließt …"}</h2>
          <p>
            {thief?.name} wählt geheim einen Einstiegsschacht. Sicherheit: Scheinwerfer ausrichten, Kameras und Laser
            takten, Wachen losschicken. Der Dieb blitzt nur auf, wenn er sprintet, Glas bricht, einen Laser streift
            oder ins Licht gerät – aber nicht jeder Ping ist echt.
          </p>
        </div>
      )}
      {game.paused && !done && (
        <div className="hud-pause" role="alert">
          <h2>
            {game.paused === "host"
              ? "Pause"
              : game.paused === "dieb"
                ? "Der Dieb ist getrennt"
                : "Das Sicherheits-Team ist getrennt"}
          </h2>
          <p>
            {game.paused === "dieb"
              ? "Wir warten auf die Rückkehr (" + (game.waited ?? 0) + " s, nach 90 s wird abgebrochen)."
              : "Das Spiel geht weiter, sobald wieder jemand verbunden ist."}
          </p>
          <button disabled={!online} onClick={() => send({ type: "abort" })}>
            Runde abbrechen
          </button>
        </div>
      )}
      {done && (
        <div className={"hud-result " + (game.outcome ?? "")}>
          <small>
            {mapNames[game.map]}
            {game.rounds > 1 && " · Runde " + game.round + " von " + game.rounds}
          </small>
          <h2>{game.outcome ? outcomeText[game.outcome] : ""}</h2>
          <p className="reason">{reason(game)}</p>
          <div className="facts">
            <span>
              <strong>
                {stolen}/{game.target}
              </strong>
              Exponate
            </span>
            {game.timeLeft !== undefined && (
              <span>
                <strong>{clock(game.timeLeft)}</strong>
                Restzeit
              </span>
            )}
            <span>
              <strong>
                {game.charges}/{game.maxCharges}
              </strong>
              Tarnung
            </span>
          </div>
          {finished && series && (
            <h3 className="champion">
              {winners(game.board).length
                ? "Serien-Sieg: " + winners(game.board).map((b) => b.name).join(" & ")
                : "Endstand der Serie"}
            </h3>
          )}
          <ol className={sorted.length > 4 ? "cols" : ""}>
            {sorted.map((b) => (
              <li key={b.seat} className={b.role}>
                <Avatar id={b.character} />
                <strong>
                  {b.name}
                  <BotTag seat={b.seat} />
                </strong>
                <span>
                  {roleNames[b.role]}
                  {b.gain > 0 && <span className="gain"> +{b.gain}</span>}
                </span>
                <span className="pts">{b.points}</span>
              </li>
            ))}
          </ol>
          {game.phase === "result" && !game.ready && <p className="reason">Auflösung läuft …</p>}
          {game.phase === "result" && game.ready && game.next && (
            <>
              <button disabled={!online} onClick={() => send({ type: "next" })}>
                Nächste Runde – Dieb: {nextThief?.name}
              </button>
              {incoming.length > 0 && <p className="reason">Neu dabei: {incoming.map((b) => b!.name).join(", ")}</p>}
              <button className="secondary" disabled={!online} onClick={() => send({ type: "end" })}>
                Serie beenden
              </button>
            </>
          )}
          {finished && (
            <button disabled={!online} onClick={() => socket.emit("start", game.id, "heist")}>
              {series ? "Neue Serie starten" : "Revanche mit neuem Dieb"}
            </button>
          )}
          <button
            className="return"
            disabled={!online || (game.phase === "result" && !game.ready)}
            onClick={() => socket.emit("start", game.id, "lobby")}
          >
            {game.phase === "result" && game.ready ? "Zurück zur Lobby" : "Zur Spielauswahl"}
          </button>
        </div>
      )}
    </div>
  );
}
