// Lampionjagd: Weiche zwischen TV (Host) und den Handy-Rollen Läufer, Fänger und Zuschauer, dazu die Karten am TV.
import { lazy, Suspense, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";
import {
  durations,
  grid,
  mapKeys,
  maxPlayers,
  runnerOfflineTicks,
  scale,
  tps,
  type HuntCommand,
  type HuntHostView,
  type HuntView,
} from "../shared/hunt.ts";
import { BotTag } from "./BotTag.tsx";
import { Avatar } from "./Character.tsx";
import { clock, Hud } from "./hunt/Hud.tsx";
import { ChaserPad, outcomeText, RunnerPad, WatchPad } from "./hunt/Pads.tsx";
import { Plan } from "./hunt/Plan.tsx";
import { Radar } from "./hunt/Radar.tsx";
import { cheerSeconds, slowMotion } from "./hunt/replay.ts";
import { useHuntAudio } from "./hunt/sound.ts";
import { useMuted } from "./settings.ts";
import "./hunt/hunt.css";

const loadTV = () => import("./hunt/TV.tsx");
const TV = lazy(loadTV);
type Props = {
  game: HuntView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};
type ScreenProps = {
  game: HuntHostView;
  view: Extract<View, { role: "host" }>;
  socket: Props["socket"];
  online: boolean;
  send: (cmd: HuntCommand) => void;
};

export function HuntGame({ game, view, socket, online }: Props) {
  const send = (cmd: HuntCommand) => {
    if (socket.connected) socket.emit("hunt", game.id, game.round, cmd);
  };
  const steer = (x: number, y: number, volatile: boolean) => {
    if (socket.connected) (volatile ? socket.volatile : socket).emit("huntStick", game.id, game.round, x, y);
  };
  if (view.role === "host") {
    if (game.role !== "host") return null;
    return <HostGame {...{ game, view, socket, online, send }} />;
  }
  const pad = { seat: view.player.seat, available: online };
  return (
    <div className="hunt phone" onContextMenu={(e) => e.preventDefault()}>
      {game.role === "runner" ? (
        <RunnerPad game={game} {...pad} steer={steer} />
      ) : game.role === "chaser" ? (
        <ChaserPad game={game} {...pad} send={send} steer={steer} />
      ) : game.role === "watch" ? (
        <WatchPad game={game} {...pad} />
      ) : null}
    </div>
  );
}

// Der Ton hängt am ganzen Spiel: Schon der Klick auf „Jagd beginnen“ schaltet ihn frei, die Rückkehr zur Auswahl
// räumt ihn ab.
function HostGame(props: ScreenProps) {
  const { game } = props;
  const audio = useHuntAudio(game);
  const muted = useMuted();
  return (
    <div className="hunt">
      {game.phase === "setup" ? <Setup {...props} /> : <Screen {...props} />}
      <div className="hu-sound">
        {game.phase !== "setup" && audio.locked && !muted && <span>Für Ton hier klicken</span>}
      </div>
    </div>
  );
}

const speed = (v: number) => v.toFixed(1).replace(".", ",") + " m/s";

function Setup({ game, view, socket, online, send }: ScreenProps) {
  useEffect(() => void loadTV(), []);
  const player = (seat: number) => view.players.find((p) => p.seat === seat);
  const ready = game.members.length >= 2 && game.members.every((m) => player(m.seat)?.online);
  const f = Math.max(1, game.members.length - 1);
  const s = scale(f, game.arena);
  const pool = game.board.map((b) => b.seat);
  return (
    <div className="hu-card">
      <h1>Lampionjagd</h1>
      <p>
        Eine Person läuft mit dem Lampion davon und sieht als Einzige eine Karte. Die anderen jagen sie hier im geteilten
        Bild, mit Augen, Meterzahl und Zurufen.
      </p>
      <div className="hu-setup">
        <div className="hu-arenas" role="group" aria-label="Arena">
          {mapKeys.map((key) => {
            const { name, blurb } = grid(key).def;
            return (
              <button key={key} disabled={!online} aria-pressed={game.arena === key} onClick={() => send({ type: "arena", arena: key })}>
                <Plan arena={key} mode="thumb" gates />
                <strong>{name}</strong>
                <span>{blurb}</span>
              </button>
            );
          })}
        </div>
        <div>
          <h2>Wer läuft davon?</h2>
          <div className="hu-cast" role="group" aria-label="Läufer">
            {game.members.map((m) => {
              const picked = game.setup.runner === m.seat;
              return (
                <button key={m.seat} disabled={!online} aria-pressed={picked} onClick={() => send({ type: "runner", seat: m.seat })}>
                  <Avatar id={m.character} />
                  <strong>
                    {m.name}
                    <BotTag seat={m.seat} />
                  </strong>
                  <span>{picked ? "Läufer" : game.setup.random ? "?" : "Fänger"}</span>
                </button>
              );
            })}
            <button disabled={!online} aria-pressed={game.setup.random} onClick={() => send({ type: "random" })}>
              <span className="dice">?</span>
              <strong>Zufall</strong>
              <span>wird gelost</span>
            </button>
          </div>
          {pool.length > maxPlayers && (
            <>
              <h2>Wer spielt mit?</h2>
              <div className="hu-cast bench" role="group" aria-label="Besetzung">
                {pool.map((seat) => {
                  const playing = game.members.some((m) => m.seat === seat);
                  const p = player(seat);
                  const locked = playing
                    ? game.setup.runner === seat || game.members.length <= 2
                    : game.members.length >= maxPlayers || !p?.online;
                  return (
                    <button
                      key={seat}
                      disabled={!online || locked}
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
          <h2>Wie lange dauert die Jagd?</h2>
          <div className="hu-options" role="group" aria-label="Dauer">
            {durations.map((d) => (
              <button key={d} disabled={!online} aria-pressed={game.setup.seconds === d} onClick={() => send({ type: "seconds", seconds: d })}>
                {clock(d)} min
              </button>
            ))}
          </div>
          <h2>Rollen-Rotation</h2>
          <div className="hu-options" role="group" aria-label="Rollen-Rotation">
            {[true, false].map((on) => (
              <button key={String(on)} disabled={!online} aria-pressed={game.setup.rotation === on} onClick={() => send({ type: "rotation", on })}>
                {on ? "An" : "Aus"}
              </button>
            ))}
            <span className="hu-note">
              {game.setup.rotation
                ? `Jede Person läuft einmal davon: ${game.rounds} ${game.rounds === 1 ? "Runde" : "Runden"}, die Punkte laufen weiter.`
                : "Eine einzelne Runde. Danach gibt es eine Revanche mit neuem Läufer."}
            </span>
          </div>
          <h2>Zonen-Hinweise im Endspurt</h2>
          <div className="hu-options" role="group" aria-label="Zonen-Hinweise im Endspurt">
            {[true, false].map((on) => (
              <button key={String(on)} disabled={!online} aria-pressed={game.setup.hints === on} onClick={() => send({ type: "hints", on })}>
                {on ? "An" : "Aus"}
              </button>
            ))}
            <span className="hu-note">
              {game.setup.hints ? "Bei 30, 20 und 10 s zeigt der Fernseher die Zone des Läufers." : "Der Endspurt bleibt ohne Hilfe."}
              {f === 1 && " Zu zweit läutet außerdem alle 15 s die Zonen-Glocke."}
            </span>
          </div>
        </div>
      </div>
      <p className="hu-facts">
        1 Läufer mit {speed(s.runner)} gegen {f} Fänger mit {speed(s.chaser)} · 8 Sekunden Vorsprung
        {game.watchers.length > 0 && " · " + game.watchers.length + (game.watchers.length === 1 ? " schaut zu" : " schauen zu")}
      </p>
      <div className="hu-actions">
        <button className="hu-start" disabled={!online || !ready} onClick={() => send({ type: "begin" })}>
          {ready ? "Jagd beginnen" : "Warte auf Verbindung …"}
        </button>
        <button className="hu-leave" disabled={!online} onClick={() => socket.emit("start", game.id, "lobby")}>
          Zur Spielauswahl
        </button>
      </div>
    </div>
  );
}

function Screen({ game, view, socket, online, send }: ScreenProps) {
  const done = game.phase === "result" || game.phase === "finished";
  const runner = game.members.find((m) => m.runner);
  const slow = useSlowMotion(game);
  return (
    <div className={"hu-stage " + game.phase}>
      <Suspense fallback={<Radar game={game} />}>
        {/* Neue Runde oder Arena = neue Szene; die alte wird dabei vollständig freigegeben. */}
        <TV key={game.id + ":" + game.round + ":" + game.arena} game={game} />
      </Suspense>
      {slow ? (
        <div className="hu-caught" role="alert">
          GEFANGEN!
        </div>
      ) : done ? (
        <Result game={game} view={view} socket={socket} online={online} send={send} />
      ) : (
        <Hud game={game} />
      )}
      {game.paused && !done && (
        <div className="hu-pause" role="alert">
          <h2>
            {game.paused === "host" ? "Pause" : game.paused === "team" ? "Alle Fänger sind getrennt" : runner?.name + " ist getrennt"}
          </h2>
          <p>
            {game.paused === "host"
              ? "Der Fernseher verbindet sich neu."
              : game.paused === "team"
                ? "Es geht genau hier weiter, sobald wieder jemand verbunden ist."
                : `Wir warten auf den Läufer (${game.waited ?? 0} s). Nach ${runnerOfflineTicks / tps} s ohne ihn endet die Runde ohne Punkte, sonst geht es genau hier weiter.`}
          </p>
          {game.paused === "laeufer" && (
            <button disabled={!online} onClick={() => send({ type: "wait" })}>
              Weiter warten
            </button>
          )}
          <button disabled={!online} onClick={() => send({ type: "abort" })}>
            Runde abbrechen
          </button>
        </div>
      )}
    </div>
  );
}

// Solange die Zeitlupe läuft, wartet die Ergebniskarte. Nach dem Neuladen gibt es keine Zeitlupe.
function useSlowMotion(game: HuntHostView) {
  const [witnessed] = useState(game.phase === "brief" || game.phase === "chase");
  const [over, finish] = useState(false);
  const length = witnessed ? slowMotion(game) : 0;
  useEffect(() => {
    if (!length) return;
    const timer = setTimeout(() => finish(true), (length + cheerSeconds) * 1000);
    return () => clearTimeout(timer);
  }, [length]);
  return length > 0 && !over;
}

function reason(game: HuntHostView) {
  const name = (seat?: number) => game.members.find((m) => m.seat === seat)?.name;
  const runner = game.members.find((m) => m.runner)?.name;
  if (game.outcome === "gefangen")
    return `${name(game.caught)} hat ${runner} nach ${clock(game.setup.seconds - game.seconds)} min erwischt.`;
  if (game.outcome === "entkommen") return `${runner} ist allen Fängern entwischt.`;
  return "Es gibt keine Punkte.";
}

function Result({ game, view, socket, online, send }: ScreenProps) {
  const ready = online && game.phase === "finished";
  const series = online && game.ready && game.phase === "result" && !!game.next;
  const name = (seat: number) => view.players.find((p) => p.seat === seat)?.name;
  const board = [...game.board].sort((a, b) => b.points - a.points || a.seat - b.seat);
  const runner = game.members.find((m) => m.runner)?.seat;
  return (
    <div className={"hu-result " + game.outcome}>
      <h2>{game.outcome ? outcomeText[game.outcome] : ""}</h2>
      <p>{reason(game)}</p>
      {game.setup.rotation && (
        <p className="hu-series">
          {game.phase === "finished"
            ? `Serie beendet nach ${game.round} ${game.round === 1 ? "Runde" : "Runden"}`
            : `Runde ${game.round} von ${game.rounds}`}
        </p>
      )}
      <ol>
        {board.map((b) => {
          const p = view.players.find((x) => x.seat === b.seat);
          const role = b.seat === runner ? "Läufer" : game.members.some((m) => m.seat === b.seat) ? "Fänger" : "Zuschauer";
          return (
            <li key={b.seat}>
              <Avatar id={p?.character ?? 0} />
              <strong>
                {p?.name}
                <BotTag seat={b.seat} />
              </strong>
              <span>{role}</span>
              <span className="points">{b.points}</span>
            </li>
          );
        })}
      </ol>
      <p className="hint">Die Lampionkette zeigt den Weg des Läufers.</p>
      {series && game.next && (
        <>
          <p className="hu-next">
            Runde {game.next.round}: {name(game.next.runner)} läuft davon
            {game.next.watchers.length > 0 && " · schauen zu: " + game.next.watchers.map(name).join(", ")}
          </p>
          <button className="hu-start" onClick={() => send({ type: "next" })}>
            Nächste Runde
          </button>
          <button className="hu-leave" onClick={() => send({ type: "end" })}>
            Serie beenden
          </button>
        </>
      )}
      {!series && (
        <>
          <button disabled={!ready} onClick={() => socket.emit("start", game.id, "hunt")}>
            {game.setup.rotation ? "Neue Serie" : "Revanche mit neuem Läufer"}
          </button>
          <button className="hu-leave" disabled={!ready} onClick={() => socket.emit("start", game.id, "lobby")}>
            Zur Spielauswahl
          </button>
        </>
      )}
    </div>
  );
}
