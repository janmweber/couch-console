// Museums-Einbruch: Weiche zwischen TV (Host) und den drei Handy-Rollen.
import { lazy, Suspense, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";
import {
  chargesFor,
  durations,
  grid,
  mapNames,
  stationNames,
  targets,
  type HeistCommand,
  type HeistPublic,
  type HeistView,
} from "../shared/heist.ts";
import { Avatar } from "./Character.tsx";
import { colors } from "./duel/Booths.tsx";
import { Plan } from "./heist/Plan.tsx";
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
        <WatchPad game={game} />
      )}
      {!online && <div className="heist-lost">Verbindung unterbrochen</div>}
    </div>
  );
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
    return (
      <div className="heist-card">
        <small>✦ {mapNames[game.map]} ✦</small>
        <h1>Museums-Einbruch</h1>
        <p>
          Eine Person bricht unsichtbar ins Museum ein und stiehlt {game.setup.target} von 5 Exponaten. Alle anderen
          bewachen es mit Scheinwerfern, Kameras, Laser-Schranken, Wachen und Sicherheitstüren – der Dieb blitzt am
          Fernseher nur auf, wenn er Lärm macht oder im Licht steht. Mit Köder und Störsender legt er falsche Spuren.
        </p>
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
              <strong>{m.name}</strong>
              <span>{!game.setup.random && game.setup.thief === m.seat ? "Dieb" : "Sicherheit"}</span>
            </button>
          ))}
          <button disabled={!online} aria-pressed={game.setup.random} onClick={() => send({ type: "random" })}>
            <span className="dice">?</span>
            <strong>Zufall</strong>
            <span>wird beim Start gelost</span>
          </button>
        </div>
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
        </div>
        <p>
          {game.members.length} Spieler · Tarnung {chargesFor(game.members.length)} Ladungen
          {game.watchers.length > 0 && " · " + game.watchers.length + " schauen zu"}
        </p>
        <button
          className="go"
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
  return (
    <div className="heist-tv">
      <Suspense fallback={<Plan game={game} className="fallback" />}>
        <TV game={game} />
      </Suspense>
      <div className="hud top">
        <div className={"hud-clock" + (game.phase === "heist" && game.seconds <= 30 ? " urgent" : "")}>
          {game.phase === "brief" ? "Start " + game.seconds : clock(game.seconds)}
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
      {game.exitOpen && !done && !game.alarm && <div className="hud-exit">FLUCHTWEG OFFEN!</div>}
      <div className="hud-ticker" aria-live="assertive">
        {ticker?.text}
      </div>
      <button
        className="hud-sound"
        aria-label={audio.muted ? "Ton einschalten" : "Ton ausschalten"}
        aria-pressed={audio.muted}
        onClick={audio.toggle}
      >
        {audio.muted ? "🔇" : "🔊"}
      </button>
      <aside className="hud-roles">
        {thief && (
          <div className="thief">
            <Avatar id={thief.character} />
            <span>
              <strong>{thief.name}</strong>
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
                <strong>{m.name}</strong>
                <small>{m.stations.map((s) => stationNames[s]).join(" · ") || "Reserve"}</small>
              </span>
              <em className={player(m.seat)?.online ? "on" : ""} />
            </div>
          ))}
      </aside>
      {game.phase === "brief" && (
        <div className="hud-brief">
          <h2>Das Museum schließt …</h2>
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
        <div className="hud-result">
          <small>{mapNames[game.map]}</small>
          <h2>{game.outcome ? outcomeText[game.outcome] : ""}</h2>
          <ol>
            {[...game.members]
              .sort((a, b) => b.points - a.points)
              .map((m) => (
                <li key={m.seat}>
                  <Avatar id={m.character} />
                  <strong>{m.name}</strong>
                  <span>{m.thief ? "Dieb" : "Sicherheit"}</span>
                  <span className="pts">{m.points}</span>
                </li>
              ))}
          </ol>
          <button
            disabled={!online || game.phase !== "finished"}
            onClick={() => socket.emit("start", game.id, "heist")}
          >
            {game.phase === "finished" ? "Revanche mit neuem Dieb" : "Auflösung läuft …"}
          </button>
          <button
            className="return"
            disabled={!online || game.phase !== "finished"}
            onClick={() => socket.emit("start", game.id, "lobby")}
          >
            Zur Spielauswahl
          </button>
        </div>
      )}
    </div>
  );
}
