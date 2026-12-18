// Spukvilla: Handy-Controller (Spec 3.5) – reines 2D, Querformat zuerst.
import { useEffect, useRef, useState } from "react";
import type {
  MansionCommand,
  MansionGhostView,
  MansionHunterView,
  MansionPublic,
} from "../../shared/mansion.ts";
import { colors } from "../duel/Booths.tsx";
import { clock, outcomeText } from "./Hud.tsx";
import { Plan } from "./Plan.tsx";
import { Stick } from "./Stick.tsx";

type Send = (cmd: MansionCommand) => void;
type Steer = (x: number, y: number, volatile: boolean) => void;

const lampKey = "couch:mansion:lamp",
  dimKey = "couch:mansion:dim";
function stored(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Privater Modus: Einstellung gilt nur für diese Sitzung.
  }
}

function Portrait() {
  return <div className="mv-portrait">Für beide Daumen quer halten</div>;
}

function Waiting({ title, text, cls = "" }: { title: string; text: string; cls?: string }) {
  return (
    <div className={"mv-wait " + cls}>
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}

function ending(game: { outcome?: keyof typeof outcomeText; phase: string }, ghost: boolean) {
  if (!game.outcome) return "Die Auflösung läuft …";
  if (game.outcome === "aborted") return "Die Runde wurde abgebrochen. Es gibt keine Punkte.";
  const hunters = game.outcome === "gebannt";
  return hunters === ghost ? "Diesmal hat die andere Seite gewonnen." : "Gewonnen!";
}

// --- Jäger --------------------------------------------------------------------------------------
export function HunterPad({
  game,
  available,
  send,
  steer,
}: {
  game: MansionHunterView;
  available: boolean;
  send: Send;
  steer: Steer;
}) {
  const me = game.self;
  const seat = colors[me.color % colors.length];
  const [mode, setMode] = useState(() => stored(lampKey, "hold"));
  const pressed = useRef(false);
  const live = game.phase === "hunt" && !game.paused;
  const usable = available && live && me.online;
  const lamp = (on: boolean) => {
    if (usable) send({ type: "lamp", on });
  };
  // Beim Verlassen der Jagd oder Verbindungsverlust die Halten-Taste loslassen.
  useEffect(() => {
    if (!usable && pressed.current) pressed.current = false;
  }, [usable]);
  const style = { "--seat": seat } as React.CSSProperties;
  if (game.phase === "setup")
    return (
      <div className="mv-pad hunter" style={style}>
        <Waiting title="Spukvilla" text="Der Gastgeber stellt die Spuknacht ein. Gleich geht's los." />
      </div>
    );
  if (game.phase === "brief")
    return (
      <div className="mv-pad hunter" style={style}>
        <Waiting
          title="Du bist Geisterjäger!"
          text="Links laufen und zielen (wenig auslenken = nur drehen), rechts das Licht. Leuchtet den Geist gemeinsam an – mehrere Kegel schaden viel mehr. Den Geist seht ihr nur am Fernseher."
        />
        <div className="mv-count">Start in {game.seconds}</div>
      </div>
    );
  if (game.phase === "result" || game.phase === "finished")
    return (
      <div className="mv-pad hunter" style={style}>
        <Waiting
          title={game.outcome ? outcomeText[game.outcome] : "Auflösung"}
          text={ending(game, false)}
          cls={game.outcome === "gebannt" ? "win" : ""}
        />
        <div className="mv-count">
          {game.members.find((m) => m.seat === me.seat)?.points ?? 0} Punkte in dieser Serie
        </div>
      </div>
    );
  const on = me.lamp === "on";
  return (
    <div className={"mv-pad hunter play" + (on ? " lit" : "")} style={style} onContextMenu={(e) => e.preventDefault()}>
      <Portrait />
      <header className="mv-top">
        <span className={"time" + (game.seconds <= 30 ? " mv-urgent" : "")}>{clock(game.seconds)}</span>
        <span className="hp">
          Geist {Math.ceil(game.hp)}/{game.maxHp}
        </span>
        <span className="mv-state" role="status">
          {!available ? "Verbinde …" : game.paused ? "Pause" : on ? "Licht an" : "Licht aus"}
        </span>
      </header>
      <Stick send={steer} disabled={!usable} className="left" />
      <div className="mv-right">
        <button
          className={"mv-lamp" + (on ? " on" : "") + (me.hitting ? " hit" : "")}
          disabled={!usable}
          aria-pressed={on}
          onPointerDown={(e) => {
            if (!usable) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (mode === "hold") {
              pressed.current = true;
              lamp(true);
            } else lamp(!on);
          }}
          onPointerUp={() => {
            if (mode === "hold" && pressed.current) {
              pressed.current = false;
              lamp(false);
            }
          }}
          onPointerCancel={() => {
            if (mode === "hold" && pressed.current) {
              pressed.current = false;
              lamp(false);
            }
          }}
          onClick={(e) => {
            if (e.detail === 0) lamp(!on);
          }}
        >
          <svg viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="46" className="track" />
            <circle cx="50" cy="50" r="46" className="level" style={{ strokeDasharray: `${me.battery * 2.89} 289` }} />
          </svg>
          <strong>LICHT</strong>
          <span>{me.battery} %</span>
        </button>
        <button
          className="mv-mode"
          disabled={!available}
          onClick={() => {
            const next = mode === "hold" ? "toggle" : "hold";
            setMode(next);
            store(lampKey, next);
            if (on && usable) lamp(false);
          }}
        >
          {mode === "hold" ? "Modus: Halten" : "Modus: Umschalten"}
        </button>
      </div>
    </div>
  );
}

// --- Geist --------------------------------------------------------------------------------------
export function GhostPad({
  game,
  available,
  send,
  steer,
}: {
  game: MansionGhostView;
  available: boolean;
  send: Send;
  steer: Steer;
}) {
  const [dim, setDim] = useState(() => stored(dimKey, "off") === "on");
  const [peek, setPeek] = useState(false);
  const live = game.phase === "hunt" && !game.paused;
  if (game.phase === "setup")
    return (
      <div className="mv-pad ghost">
        <Waiting title="Spukvilla" text="Du bist als Geist vorgesehen. Der Gastgeber kann das noch ändern." />
      </div>
    );
  if (game.phase === "brief")
    return (
      <div className="mv-pad ghost brief" onContextMenu={(e) => e.preventDefault()}>
        <Portrait />
        <header className="mv-top">
          <span>Du bist der Geist!</span>
          <span className="time">Start in {game.seconds}</span>
        </header>
        <p className="mv-hint">Wähle geheim deine Startecke – ohne Wahl entscheidet der Zufall.</p>
        <Plan
          map={game.map}
          hunters={game.hunters}
          mode="ghost"
          starts
          corners={game.corners}
          pick={{ chosen: game.corner, choose: () => undefined }}
        />
        <div className="mv-corners" role="group" aria-label="Startecke">
          {(game.corners ?? []).map((c) => (
            <button
              key={c.id}
              className={"c" + c.id}
              disabled={!available}
              aria-pressed={game.corner === c.id}
              onPointerDown={() => send({ type: "corner", corner: c.id })}
              onClick={(e) => e.detail === 0 && send({ type: "corner", corner: c.id })}
            >
              {["Nordwest", "Nordost", "Südwest", "Südost"][c.id] ?? "Ecke " + (c.id + 1)}
            </button>
          ))}
        </div>
      </div>
    );
  if (game.phase === "result" || game.phase === "finished")
    return (
      <div className="mv-pad ghost">
        <Waiting
          title={game.outcome ? outcomeText[game.outcome] : "Auflösung"}
          text={ending(game, true)}
          cls={game.outcome === "ueberstanden" || game.outcome === "erschreckt" ? "win" : ""}
        />
      </div>
    );
  const flashIn = Math.ceil(game.nextFlash / 20);
  const self = game.self;
  const hidden = dim && !peek;
  return (
    // Spähen: Solange ein Daumen auf Stick oder Karte liegt, erscheint der eigene Marker gedimmt.
    <div
      className={"mv-pad ghost play" + (dim ? " dim" : "") + (peek ? " peek" : "")}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => setPeek(true)}
      onPointerUp={() => setPeek(false)}
      onPointerCancel={() => setPeek(false)}
    >
      <Portrait />
      <Plan
        map={game.map}
        hunters={game.hunters}
        self={self && !hidden ? self : undefined}
        flash={game.flash}
        mode="ghost"
      />
      <header className="mv-top">
        <button
          className="mv-dim"
          aria-pressed={dim}
          onClick={() => {
            setDim(!dim);
            store(dimKey, dim ? "off" : "on");
          }}
        >
          {dim ? "Abgeblendet" : "Abblenden"}
        </button>
        <span className={"flash" + (flashIn <= 3 ? " soon" : "")}>{game.flash > 0 ? "Blitz!" : "Blitz in " + flashIn + " s"}</span>
        <span className="time">{clock(game.seconds)}</span>
        <span className="hp">Kraft {Math.ceil(game.hp)}</span>
      </header>
      {self?.visible && <div className="mv-alert">Du bist {game.flash > 0 ? "im Blitz zu sehen" : "im Licht"}!</div>}
      <Stick send={steer} disabled={!available || !live} className="left" />
      <p className="mv-status" role="status">
        {!available ? "Verbinde …" : game.paused ? "Pause" : peek && dim ? "Spähen" : ""}
      </p>
    </div>
  );
}

// --- Zuschauer ----------------------------------------------------------------------------------
export function WatchPad({ game }: { game: MansionPublic }) {
  return (
    <div className="mv-pad watch">
      <p className="mv-hint">Du schaust zu – nächste Runde bist du dabei.</p>
      {game.phase !== "setup" && (
        <Plan map={game.map} hunters={game.hunters} ghost={game.ghost} flash={game.flash} mode="watch" />
      )}
    </div>
  );
}
