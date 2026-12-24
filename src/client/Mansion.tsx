// Spukvilla: Weiche zwischen TV (Host) und den Handy-Rollen Jäger, Geist und Zuschauer.
import { lazy, Suspense, useEffect } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";
import {
  durations,
  defaultSeconds,
  grid,
  mapKeys,
  maxPlayers,
  scale,
  type MansionCommand,
  type MansionPublic,
  type MansionView,
} from "../shared/mansion.ts";
import { BotTag } from "./BotTag.tsx";
import { Avatar } from "./Character.tsx";
import { Plan } from "./mansion/Plan.tsx";
import { Banner, clock, outcomeText, Power, Roles, Ticker } from "./mansion/Hud.tsx";
import { GhostPad, HunterPad, WatchPad } from "./mansion/Pads.tsx";
import { useMansionAudio } from "./mansion/sound.ts";
import { useMuted } from "./settings.ts";
import "./mansion/mansion.css";

const loadTV = () => import("./mansion/TV.tsx");
const TV = lazy(loadTV);
type Props = {
  game: MansionView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};

export function MansionGame({ game, view, socket, online }: Props) {
  const send = (cmd: MansionCommand) => {
    if (socket.connected) socket.emit("mansion", game.id, game.round, cmd);
  };
  const steer = (x: number, y: number, volatile: boolean) => {
    if (socket.connected) (volatile ? socket.volatile : socket).emit("mansionStick", game.id, game.round, x, y);
  };
  if (view.role === "host")
    return (
      <div className="mansion">
        <MansionScreen game={game as MansionPublic} view={view} socket={socket} online={online} send={send} />
      </div>
    );
  return (
    <div className="mansion phone" onContextMenu={(e) => e.preventDefault()}>
      {game.role === "hunter" ? (
        <HunterPad game={game} available={online} send={send} steer={steer} />
      ) : game.role === "ghost" ? (
        <GhostPad game={game} seat={view.player.seat} available={online} send={send} steer={steer} />
      ) : (
        <WatchPad game={game} seat={view.player.seat} />
      )}
      {!online && <div className="mv-lost">Verbindung unterbrochen</div>}
    </div>
  );
}

function reason(game: MansionPublic) {
  if (game.outcome === "gebannt") return "Mit vereintem Licht haben die Jäger den Geist gebannt.";
  if (game.outcome === "ueberstanden")
    return `Die Zeit ist um – der Geist hat mit ${Math.ceil(game.hp)} von ${game.maxHp} Geisterkraft überlebt.`;
  if (game.outcome === "erschreckt") return "Alle Jäger liegen ohnmächtig am Boden.";
  return "Die Runde wurde abgebrochen. Es gibt keine Punkte.";
}

function MansionScreen({
  game,
  view,
  socket,
  online,
  send,
}: {
  game: MansionPublic;
  view: Extract<View, { role: "host" }>;
  socket: Props["socket"];
  online: boolean;
  send: (cmd: MansionCommand) => void;
}) {
  const player = (seat: number) => view.players.find((p) => p.seat === seat);
  const isOnline = (seat: number) => !!player(seat)?.online;
  // Ton nur am TV, nur aus öffentlichen Daten; wird beim Verlassen des Spiels wieder geschlossen.
  const audio = useMansionAudio(game);
  const muted = useMuted();
  useEffect(() => {
    if (game.phase === "setup") void loadTV();
  }, [game.phase]);

  if (game.phase === "setup") {
    const ready = game.members.length >= 2 && game.members.every((m) => isOnline(m.seat));
    const hunters = Math.max(1, game.members.length - 1);
    const s = scale(hunters);
    const pool = game.board.map((b) => b.seat);
    const def = grid(game.map).def;
    return (
      <div className="mv-card">
        <small>✦ {def.name} ✦</small>
        <h1>Spukvilla</h1>
        <p>
          Eine Person spukt unsichtbar durch die Villa, alle anderen jagen sie mit Taschenlampen. Am Fernseher zeigt sich
          der Geist nur im Lichtkegel und wenn draußen ein Blitz einschlägt. Leuchtet ihn gemeinsam an: Zwei Kegel
          schaden mehr als doppelt so stark wie einer. Der Geist gewinnt, wenn er die Nacht übersteht.
        </p>
        <div className="mv-setup">
          <div className="mv-map">
            <Plan map={game.map} hunters={[]} mode="thumb" starts />
            <strong>{def.name}</strong>
            <span>{def.blurb}</span>
          </div>
          <div>
            <h2>Welche Villa?</h2>
            <div className="mv-mapchoice" role="group" aria-label="Grundriss">
              {mapKeys.map((key) => (
                <button key={key} disabled={!online} aria-pressed={game.map === key} onClick={() => send({ type: "map", map: key })}>
                  <Plan map={key} hunters={[]} mode="thumb" starts />
                  <strong>{grid(key).def.name}</strong>
                  <small>{key === "villa" ? "Möbel als Abkürzung" : "Spiegel nur für den Geist"}</small>
                </button>
              ))}
            </div>
            <h2>Wer ist der Geist?</h2>
            <div className="mv-cast">
              {game.members.map((m) => (
                <button
                  key={m.seat}
                  disabled={!online}
                  aria-pressed={!game.setup.random && game.setup.ghost === m.seat}
                  onClick={() => send({ type: "ghost", seat: m.seat })}
                >
                  <Avatar id={m.character} />
                  <strong>
                    {m.name}
                    <BotTag seat={m.seat} />
                  </strong>
                  <span>{!game.setup.random && game.setup.ghost === m.seat ? "Geist" : "Jäger"}</span>
                </button>
              ))}
              <button disabled={!online} aria-pressed={game.setup.random} onClick={() => send({ type: "random" })}>
                <span className="dice">?</span>
                <strong>Zufall</strong>
                <span>wird beim Start gelost</span>
              </button>
            </div>
            {pool.length > maxPlayers && (
              <>
                <h2>Wer spielt mit?</h2>
                <div className="mv-cast bench" role="group" aria-label="Besetzung">
                  {pool.map((seat) => {
                    const playing = game.members.some((m) => m.seat === seat);
                    const p = player(seat);
                    return (
                      <button
                        key={seat}
                        disabled={
                          !online ||
                          (playing && game.setup.ghost === seat) ||
                          (!playing && game.members.length >= maxPlayers) ||
                          (playing && game.members.length <= 2)
                        }
                        aria-pressed={playing}
                        onClick={() => send({ type: "watch", seat, on: playing })}
                      >
                        <Avatar id={p?.character ?? 0} />
                        <strong>
                          {p?.name}
                          <BotTag seat={seat} />
                        </strong>
                        <span>{playing ? "spielt mit" : "schaut zu"}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <h2>Wie lange dauert die Nacht?</h2>
            <div className="mv-options">
              <div role="group" aria-label="Dauer">
                {durations.map((d) => (
                  <button
                    key={d}
                    disabled={!online}
                    aria-pressed={game.setup.seconds === d}
                    onClick={() => send({ type: "seconds", seconds: d })}
                  >
                    {clock(d)} min
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Rotation">
                <button
                  disabled={!online}
                  aria-pressed={game.setup.rotation}
                  onClick={() => send({ type: "rotation", on: !game.setup.rotation })}
                >
                  {game.setup.rotation ? "Rotation an" : "Rotation aus"}
                </button>
              </div>
            </div>
            <p className="mv-note">
              {game.setup.manual
                ? "Dauer fest gewählt."
                : `Dauer folgt der Rotation: ${clock(defaultSeconds(true))} mit, ${clock(defaultSeconds(false))} ohne.`}{" "}
              {game.setup.rotation
                ? `Rotation: Jeder wird einmal Geist (${game.rounds} ${game.rounds === 1 ? "Runde" : "Runden"}), Zuschauer rücken fair nach.`
                : "Ohne Rotation spielt ihr eine einzelne Spuknacht."}
            </p>
          </div>
        </div>
        <p className="mv-facts">
          {hunters} Jäger · Geisterkraft {s.hp} · Geist schwebt mit {s.speed.toFixed(1).replace(".", ",")} m/s
          {game.watchers.length > 0 && " · " + game.watchers.length + " schauen zu"}
        </p>
        <button className="mv-go" disabled={!online || !ready} onClick={() => send({ type: "begin" })}>
          {ready ? "Spuk beginnen" : "Warte auf Verbindung …"}
        </button>
        <button className="mv-return" disabled={!online} onClick={() => socket.emit("start", game.id, "lobby")}>
          Zur Spielauswahl
        </button>
      </div>
    );
  }

  const done = game.phase === "result" || game.phase === "finished";
  const ghost = game.members.find((m) => m.ghost);
  const sorted = [...game.board].sort((a, b) => b.points - a.points || a.seat - b.seat);
  return (
    <div className="mv-tv">
      <Suspense
        fallback={
          <Plan
            map={game.map}
            hunters={game.hunters}
            ghost={game.ghost}
            flash={game.flash}
            packs={game.packs}
            events={game.events}
            tick={game.tick}
            scare={game.scare}
            mode="tv"
            className="mv-fallback"
          />
        }
      >
        {/* Runden- und Kartenwechsel bauen die Szene neu auf (sauberes dispose der alten). */}
        <TV key={game.id + ":" + game.round + ":" + game.map} game={game} />
      </Suspense>
      <div className="mv-hud">
        <div className={"mv-clock" + (game.phase === "hunt" && game.seconds <= 30 ? " mv-urgent" : "")}>
          {game.phase === "brief" ? "Start " + game.seconds : clock(game.seconds)}
        </div>
        <Power game={game} />
        {game.rounds > 1 && (
          <div className="mv-roundno" aria-label={"Runde " + game.round + " von " + game.rounds}>
            Runde {game.round}/{game.rounds}
          </div>
        )}
      </div>
      <Roles game={game} online={isOnline} />
      {game.flash > 0 && <div className="mv-flash" aria-hidden />}
      <Banner game={game} />
      {!done && <Ticker game={game} />}
      {audio.locked && !muted && <div className="mv-sound-hint">Zum Aktivieren des Tons tippen</div>}
      {game.phase === "brief" && (
        <div className="mv-brief">
          <h2>Die Nacht bricht herein …</h2>
          <p>
            {ghost?.name} wählt als Geist geheim eine Startecke. Jäger: Links laufen und zielen, rechts das Licht. Der
            Geist ist nur im Lichtkegel und beim Blitz zu sehen – im Licht wird er langsamer und verliert Geisterkraft.
          </p>
        </div>
      )}
      {game.paused && !done && (
        <div className="mv-pause" role="alert">
          <h2>{game.paused === "host" ? "Pause" : game.paused === "geist" ? "Der Geist ist verschwunden …" : "Alle Jäger sind getrennt"}</h2>
          <p>
            {game.paused === "geist"
              ? "Wir warten auf die Rückkehr (" + (game.waited ?? 0) + " s)."
              : "Das Spiel geht weiter, sobald wieder alle verbunden sind."}
          </p>
          <button disabled={!online} onClick={() => send({ type: "abort" })}>
            Runde abbrechen
          </button>
        </div>
      )}
      {done && (
        // In der Auflösung bleibt die Leuchtspur sichtbar (Karte unten), im Endstand Vollbild-Karte.
        <div className={"mv-result " + (game.outcome ?? "") + (game.phase === "result" ? " compact" : "")}>
          <small>{grid(game.map).def.name}</small>
          <h2>{game.phase === "finished" && game.rounds > 1 ? "Endstand der Serie" : game.outcome ? outcomeText[game.outcome] : ""}</h2>
          <p className="reason">{reason(game)}</p>
          <ol>
            {sorted.map((b) => {
              const p = player(b.seat);
              const role = ghost?.seat === b.seat ? "Geist" : game.hunters.some((h) => h.seat === b.seat) ? "Jäger" : "Zuschauer";
              return (
                <li key={b.seat}>
                  <Avatar id={p?.character ?? 0} />
                  <strong>
                    {p?.name}
                    <BotTag seat={b.seat} />
                  </strong>
                  <span>
                    {role}
                    {b.round > 0 && <span className="gain"> +{b.round}</span>}
                  </span>
                  <span className="pts">{b.points}</span>
                </li>
              );
            })}
          </ol>
          {game.rounds > 1 && (
            <p className="mv-series">
              Runde {game.round} von {game.rounds}
            </p>
          )}
          {game.phase === "result" && game.ready && game.next && (
            <>
              <div className="mv-next" aria-live="polite">
                <span>Als Nächstes:</span>
                <span className="who">
                  <Avatar id={player(game.next.ghost)?.character ?? 0} />
                  {player(game.next.ghost)?.name} ist der Geist
                </span>
                {game.next.watchers.length > 0 && (
                  <span>
                    Zuschauer: {game.next.watchers.map((s) => player(s)?.name).join(", ")}
                  </span>
                )}
              </div>
              <button disabled={!online} onClick={() => send({ type: "next" })}>
                Nächste Runde
              </button>
              <button className="mv-end" disabled={!online} onClick={() => send({ type: "end" })}>
                Serie beenden
              </button>
            </>
          )}
          {game.phase === "finished" && (
            <button disabled={!online} onClick={() => socket.emit("start", game.id, "ghost-mansion")}>
              Revanche mit neuem Geist
            </button>
          )}
          <button
            className="mv-return"
            disabled={!online || (game.phase !== "finished" && !(game.phase === "result" && game.ready))}
            onClick={() => socket.emit("start", game.id, "lobby")}
          >
            Zur Spielauswahl
          </button>
        </div>
      )}
    </div>
  );
}
