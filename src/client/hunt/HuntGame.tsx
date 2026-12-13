import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import type { Socket } from "socket.io-client";
import type {
  View,
  ServerEvents,
  ClientEvents,
} from "../../shared/protocol.ts";
import {
  arenaNames,
  type Arena,
  teams,
  recovery,
  type HuntView,
} from "../../shared/fair.ts";
import { Plan } from "./Map.tsx";
import { Avatar } from "../Character.tsx";
import "./hunt.css";
const legends = {
  market: [
    ["Festzelt", "#db354c"],
    ["Fischbrunnen", "#18b6bf"],
    ["Sternentor", "#f9ba32"],
  ],
  harbor: [
    ["Leuchtturm", "#e34450"],
    ["Schneemann", "#549de3"],
    ["Tannen", "#147963"],
  ],
};
const loadTV = () => import("./TV.tsx");
const TV = lazy(loadTV);
type Props = {
  game: HuntView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};
let audio: AudioContext | undefined;
function chime(notes: number[], length = 0.16) {
  if (!audio) return;
  const ctx = audio;
  notes.forEach((f, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * length;
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.13, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length * 2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length * 2);
  });
}
function theme(i: number) {
  return { "--team": teams[i].color } as CSSProperties;
}
export function HuntGame({ game, view, socket, online }: Props) {
  const { phase, members, id, seconds } = game;
  const host = view.role === "host";
  const index = host
    ? -1
    : members.findIndex((m) => m.seat === view.player.seat);
  const done = phase === "finished";
  const lead = phase === "lead";
  const clock = lead
    ? "Vorsprung · " + seconds
    : Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  useEffect(() => {
    if (!host) return;
    if (phase === "brief") void loadTV();
    else if (phase === "chase" && seconds === 90) chime([392, 523, 784]);
    else if (phase === "chase" && seconds <= 10)
      chime([seconds <= 3 ? 1046 : 784]);
    else if (phase === "finished") chime([523, 659, 784, 1046]);
  }, [host, phase, seconds]);
  const caught = members.find((m) => m.seat === game.caught);
  const time = (
    <div className={"hunt-clock " + (!lead && seconds <= 10 ? "urgent" : "")}>
      {clock}
    </div>
  );
  let content;
  if (!host && index < 0) content = <p>Bei der nächsten Jagd bist du dabei.</p>;
  else if (done || phase === "brief") {
    const ready = host && members.every((m) => view.players[m.seat - 1].online);
    const count = host ? view.players.filter((p) => p.online).length : 0;
    content = (
      <div className="hunt-card">
        <small>✦ {arenaNames[game.arena]} ✦</small>
        <h1>{done ? (caught ? "Gefangen!" : "Entwischt!") : "Lampionjagd"}</h1>
        {done ? (
          <p>
            {caught
              ? caught.name +
                " hat " +
                members[0].name +
                " nach " +
                (game.tick - 8).toLocaleString("de-DE", {
                  maximumFractionDigits: 1,
                }) +
                " s gefangen."
              : members[0].name + " ist 90 Sekunden lang entkommen."}
          </p>
        ) : host ? (
          <p>
            Wer spielt den Fuchs? Wählt eine Figur. Nach 8 Sekunden Vorsprung
            jagen die Dachse 90 Sekunden lang gemeinsam.
          </p>
        ) : (
          <p>
            {index === 0
              ? "Du bist der Fuchs! Ziehe auf deiner geheimen Karte. Oben bleibt Norden. Nutze 8 Sekunden Vorsprung und entkomme 90 Sekunden lang."
              : "Du jagst als Dachs. Schau auf dein Symbol am TV. Schiebe hoch zum Laufen, seitwärts zum Lenken. Nur ein Hechtsprung fängt den Fuchs."}
          </p>
        )}
        {host && !done && (
          <div className="arena-picker" role="group" aria-label="Karte wählen">
            {(Object.keys(arenaNames) as Arena[]).map((key) => (
              <button
                key={key}
                disabled={!online}
                aria-pressed={game.arena === key}
                onClick={() => socket.emit("hunt", id, "arena", key)}
              >
                <span aria-hidden>{key === "market" ? "★" : "❄"}</span>
                {arenaNames[key]}
              </button>
            ))}
          </div>
        )}
        <div className="role-list">
          {members.map((m, i) => (
            <button
              key={m.seat}
              style={theme(i)}
              className={index === i ? "mine" : ""}
              disabled={!host || done || !online}
              onClick={() => socket.emit("hunt", id, "select", m.seat)}
            >
              {host && <Avatar id={view.players[m.seat - 1].character} />}
              <strong>
                {m.name}
                {index === i ? " (du)" : ""}
              </strong>
              <span>
                {teams[i].mark} {i ? "Dachs" : "Fuchs"}
              </span>
            </button>
          ))}
        </div>
        {host ? (
          <>
            {!done && (
              <p>
                Fangt den Fuchs mit einem Sprung. Nach einem Fehlversuch müsst
                ihr kurz aufstehen.
              </p>
            )}
            <button
              disabled={!online || (done ? count < 2 || count > 5 : !ready)}
              onClick={() => {
                if (done) socket.emit("start", id, "hunt");
                else {
                  if (window.AudioContext) {
                    audio ??= new AudioContext();
                    void audio.resume();
                    chime([330, 493, 659]);
                  }
                  socket.emit("hunt", id, "begin");
                }
              }}
            >
              {done
                ? "Revanche mit Rollenwechsel"
                : ready
                  ? "Jagd beginnen"
                  : "Warte auf Verbindung …"}
            </button>
            <button
              className="return"
              onClick={() =>
                done
                  ? socket.emit("start", id, "lobby")
                  : socket.emit("hunt", id, "back")
              }
            >
              Zur Spielauswahl
            </button>
          </>
        ) : (
          <p>
            {done
              ? "Warte auf die nächste Partie."
              : "Der Gastgeber startet die Jagd."}
          </p>
        )}
      </div>
    );
  } else if (host) {
    const hunters = members.slice(1);
    content = (
      <div className="hunt-tv">
        <Suspense fallback={<p>Die Lampions gehen an …</p>}>
          <TV game={game} />
        </Suspense>
        <div className={"windows n" + hunters.length}>
          {hunters.map((m, i) => (
            <div className="window" style={theme(i + 1)} key={m.seat}>
              <span>
                {teams[i + 1].mark} {m.name}
              </span>
            </div>
          ))}
          {hunters.length === 3 && (
            <div className="scoreboard">
              {time}
              {members.map((m, i) => (
                <p key={m.seat} style={theme(i)}>
                  {teams[i].mark} {m.name}
                </p>
              ))}
            </div>
          )}
        </div>
        {hunters.length !== 3 && time}
      </div>
    );
  } else
    content = <Pad game={game} index={index} socket={socket} clock={clock} />;
  return (
    <div className="hunt">
      {content}
      {!online && <div className="lost">Verbindung unterbrochen</div>}
    </div>
  );
}
function Pad({
  game,
  index,
  socket,
  clock,
}: {
  game: HuntView;
  index: number;
  socket: Props["socket"];
  clock: string;
}) {
  const stick = useRef({ id: -1, x: 0, z: 0, left: 0, top: 0 });
  const [, refresh] = useState(0);
  const s = stick.current;
  const runner = index === 0;
  const locked = !runner && game.phase === "lead";
  const dive =
    game.bodies.find((p) => p.seat === game.members[index].seat)?.dive ?? 0;
  function send(jump = false) {
    if (socket.connected)
      (jump ? socket : socket.volatile).emit("steer", game.id, s.x, s.z, jump);
  }
  useEffect(() => {
    const timer = setInterval(() => {
      if (s.id !== -1) send();
    }, 50);
    function reset() {
      s.id = -1;
      s.x = s.z = 0;
      send();
      refresh((n) => n + 1);
    }
    window.addEventListener("blur", reset);
    return () => {
      clearInterval(timer);
      window.removeEventListener("blur", reset);
      reset();
    };
  }, []);
  function drag(e: PointerEvent) {
    if (s.id !== e.pointerId) return;
    const dx = e.clientX - s.left,
      dz = e.clientY - s.top;
    const len = Math.hypot(dx, dz),
      scale = Math.min(1, Math.max(0, len - 5) / 48) / (len || 1);
    const idle = !s.x && !s.z;
    s.x = dx * scale;
    s.z = dz * scale;
    if (idle && scale) send();
    refresh((n) => n + 1);
  }
  function release(e: PointerEvent) {
    if (e.pointerId === s.id) {
      s.id = -1;
      s.x = s.z = 0;
      send();
      refresh((n) => n + 1);
    }
  }
  return (
    <div
      className={"hunt-pad " + (runner ? "runner" : "hunter")}
      style={theme(index)}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (s.id !== -1) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        s.id = e.pointerId;
        s.left = e.clientX;
        s.top = e.clientY;
        drag(e);
      }}
      onPointerMove={drag}
      onLostPointerCapture={release}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="pad-top">
        <strong>
          {teams[index].mark} {runner ? "Fuchs" : "Dachs"}
        </strong>
        <span
          className={
            !locked && game.phase === "chase" && game.seconds <= 10
              ? "urgent"
              : ""
          }
        >
          {clock}
        </span>
      </div>
      {runner ? (
        <>
          <div className="hunt-banner">
            <small>✦ GEHEIMER PLAN ✦</small>
            <h2>{arenaNames[game.arena]}</h2>
          </div>
          <Plan game={game} />
          <div className="legend">
            {legends[game.arena].map(([n, color]) => (
              <span
                key={n}
                style={
                  {
                    "--swatch": color,
                  } as CSSProperties
                }
              >
                {n}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="badge">{teams[index].mark}</div>
      )}
      <div className="guide">
        {runner
          ? "Zum Laufen ziehen · Oben ist Norden"
          : locked
            ? "Gleich geht’s los …"
            : "↑ Laufen · ↔ Lenken"}
      </div>
      {!runner && (
        <button
          className="leap"
          disabled={locked || dive > 0}
          onPointerDown={(e) => {
            e.stopPropagation();
            send(true);
          }}
          onClick={(e) => {
            if (e.detail === 0) send(true);
          }}
        >
          {locked
            ? "Warte"
            : dive > recovery
              ? "Sprung!"
              : dive
                ? "Aufstehen"
                : "Spring!"}
        </button>
      )}
      {s.id !== -1 && (
        <div className="stick" style={{ left: s.left, top: s.top }}>
          <div
            style={{
              transform: "translate(" + s.x * 46 + "px," + s.z * 46 + "px)",
            }}
          />
        </div>
      )}
    </div>
  );
}
