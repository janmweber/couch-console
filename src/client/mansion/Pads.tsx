// Spukvilla: Handy-Controller (Spec 3.5) – reines 2D, Querformat zuerst.
import { useEffect, useRef, useState } from "react";
import {
  flickerRules,
  ghostRules,
  helpRules,
  lamp as lampRules,
  reviveRules,
  scareRules,
  solo as soloRules,
  tps,
  type MansionCommand,
  type MansionGhostView,
  type MansionHunterView,
  type MansionPublic,
} from "../../shared/mansion.ts";
import { colors } from "../duel/Booths.tsx";
import { buzz, canVibrate, useHeartbeat, vibrateKey } from "./heartbeat.ts";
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

// Rotation: Wer ist in der nächsten Runde dran? Aus der öffentlichen Vorschau, nur mit dem eigenen Sitz verglichen.
export function nextLine(next: MansionPublic["next"], seat: number, finished: boolean) {
  if (!next) return finished ? "Die Serie ist zu Ende." : "";
  if (next.ghost === seat) return "Nächste Runde bist du der Geist!";
  if (next.cast.includes(seat)) return "Nächste Runde bist du Jäger.";
  return "Nächste Runde schaust du zu.";
}
function ending(
  game: { outcome?: keyof typeof outcomeText; phase: string; next?: MansionPublic["next"] },
  ghost: boolean,
  seat: number,
) {
  if (!game.outcome) return "Die Auflösung läuft …";
  const out =
    game.outcome === "aborted"
      ? "Die Runde wurde abgebrochen. Es gibt keine Punkte."
      : (game.outcome === "gebannt") === ghost
        ? "Diesmal hat die andere Seite gewonnen."
        : "Gewonnen!";
  return (out + " " + nextLine(game.next, seat, game.phase === "finished")).trim();
}
const secs = (ticks: number) => (Math.ceil((ticks / tps) * 10) / 10).toFixed(1).replace(".", ",");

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
  const [vibrate, setVibrate] = useState(() => stored(vibrateKey, "on") === "on");
  const pressed = useRef(false);
  const live = game.phase === "hunt" && !game.paused;
  const awake = me.state === "active";
  const usable = available && live && me.online && awake;
  const lamp = (on: boolean) => {
    if (usable) send({ type: "lamp", on });
  };
  // Herzschlag aus dem eigenen proximity-Wert: Randpuls immer, Vibration wo erlaubt (Spec 3.5).
  const beat = useHeartbeat(me.proximity, live && me.online, vibrate);
  // Der Geist holt gegen mich aus: langer Vibrationsstoß, roter Blitz, Lauf weg!
  useEffect(() => {
    if (me.targeted && vibrate) buzz([350, 60, 350]);
  }, [me.targeted, vibrate]);
  // Beim Verlassen der Jagd oder Verbindungsverlust die Halten-Taste loslassen.
  useEffect(() => {
    if (!usable && pressed.current) pressed.current = false;
  }, [usable]);
  const style = { "--seat": seat } as React.CSSProperties;
  if (game.phase === "setup")
    return (
      <div className="mv-pad hunter" style={style}>
        <Waiting title="Luigi's Ghost Mansion" text="Der Gastgeber stellt die Spuknacht ein. Gleich geht's los." />
      </div>
    );
  if (game.phase === "brief")
    return (
      <div className="mv-pad hunter" style={style}>
        <Waiting
          title="Du bist Geisterjäger!"
          text="Links laufen und zielen (wenig auslenken = nur drehen), rechts das Licht. Leuchtet den Geist gemeinsam an – mehrere Kegel schaden viel mehr. Den Geist seht ihr nur am Fernseher. Wenn dein Herz schneller schlägt, ist er nah."
        />
        <div className="mv-count">Start in {game.seconds}</div>
      </div>
    );
  if (game.phase === "result" || game.phase === "finished")
    return (
      <div className="mv-pad hunter" style={style}>
        <Waiting
          title={game.outcome ? outcomeText[game.outcome] : "Auflösung"}
          text={ending(game, false, me.seat)}
          cls={game.outcome === "gebannt" ? "win" : ""}
        />
        <div className="mv-count">
          {game.members.find((m) => m.seat === me.seat)?.points ?? 0} Punkte in dieser Serie
        </div>
      </div>
    );
  const on = me.lamp === "on";
  const switched = me.lamp === "on" || me.lamp === "flicker";
  const low = me.lamp !== "empty" && me.battery < lampRules.low;
  const stunned = me.state === "fainted" && me.stun > 0;
  const downed = me.state === "fainted" && !stunned;
  const near = me.proximity >= 0.5;
  const glitch = game.flicker > 0 && live;
  const state =
    !available
      ? "Verbinde …"
      : game.paused
        ? "Pause"
        : glitch && awake
          ? "Licht gestört!"
        : me.state === "shock"
          ? "Schock!"
          : stunned
            ? "Betäubt"
            : downed
              ? "Ohnmächtig"
              : switched
                ? "Licht an"
                : "Licht aus";
  return (
    <div
      className={
        "mv-pad hunter play" + (glitch ? " glitch" : "") + (on ? " lit" : "") + (me.state !== "active" ? " down" : "") + (me.targeted ? " targeted" : "")
      }
      style={style}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Portrait />
      {me.proximity > 0 && live && (
        // Randpuls: pro Herzschlag neuer Key = Animation startet neu; Stärke aus proximity (--p).
        <div key={beat} className="mv-near" style={{ "--p": me.proximity, "--t": beatMs(me.proximity) + "ms" } as React.CSSProperties} aria-hidden>
          <div className="glow" />
          <span className="beat">♥</span>
        </div>
      )}
      {glitch && (
        <div className="mv-glitch" role="alert">
          DIE LICHTER FLACKERN!
        </div>
      )}
      {me.targeted && (
        <div className="mv-scare" aria-hidden>
          <strong>LAUF WEG!</strong>
        </div>
      )}
      <header className="mv-top">
        <span className={"time" + (game.seconds <= 30 ? " mv-urgent" : "")}>{clock(game.seconds)}</span>
        <span className="hp">
          Geist {Math.ceil(game.hp)}/{game.maxHp}
        </span>
        {me.hearts !== undefined && (
          <span className="hearts" aria-label={me.hearts + " von " + soloRules.hearts + " Mut-Herzen"}>
            {Array.from({ length: soloRules.hearts }, (_, i) => (
              <span key={i} className={"heart" + (i < me.hearts! ? " full" : "")}>
                ♥
              </span>
            ))}
          </span>
        )}
        {me.shield && live && <span className="mv-shield">Geschützt</span>}
        <span className="mv-state" role="status">
          {state}
        </span>
        <span className="mv-sr" aria-live="polite">
          {near ? "Der Geist ist nah!" : ""}
        </span>
      </header>
      <Stick send={steer} disabled={!usable} className="left" />
      {!usable && live && me.online && (
        <div className="mv-down" role="status">
          {me.state === "shock" ? (
            <>
              <strong>SCHOCK!</strong>
              <span>Du bist erschrocken …</span>
            </>
          ) : stunned ? (
            <>
              <strong>Betäubt</strong>
              <span>
                Du stehst in {secs(me.stun)} s von selbst auf – Akku mindestens {reviveRules.battery} %, dann{" "}
                {secs(reviveRules.shield)} s Schutz.
              </span>
            </>
          ) : (
            <>
              <strong>Ohnmächtig</strong>
              <span>Ein Mitspieler muss dich {secs((100 / reviveRules.one) * 1)} s anleuchten. Ruf um Hilfe!</span>
            </>
          )}
        </div>
      )}
      <div className="mv-right">
        {downed ? (
          <button
            className={"mv-lamp mv-help" + (me.help ? " calling" : "")}
            disabled={!available || !me.online || me.helpCool > 0}
            style={{ "--cool": me.helpCool / helpRules.cool } as React.CSSProperties}
            onPointerDown={() => available && me.online && send({ type: "help" })}
            onClick={(e) => e.detail === 0 && available && me.online && send({ type: "help" })}
          >
            <svg viewBox="0 0 100 100" aria-hidden>
              <circle cx="50" cy="50" r="46" className="track" />
              <circle cx="50" cy="50" r="46" className="revive" style={{ strokeDasharray: `${me.revive * 289} 289` }} />
            </svg>
            <strong>HILFE!</strong>
            <span>{me.helpCool > 0 ? secs(me.helpCool) + " s" : Math.round(me.revive * 100) + " %"}</span>
          </button>
        ) : (
          <button
            className={
              "mv-lamp" + (on ? " on" : "") + (me.hitting ? " hit" : "") + (low ? " low" : "") + (me.lamp === "empty" ? " empty" : "")
            }
            disabled={!usable}
            aria-pressed={switched}
            onPointerDown={(e) => {
              if (!usable) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              if (mode === "hold") {
                pressed.current = true;
                lamp(true);
              } else lamp(!switched);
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
              if (e.detail === 0) lamp(!switched);
            }}
          >
            <svg viewBox="0 0 100 100" aria-hidden>
              <circle cx="50" cy="50" r="46" className="track" />
              <circle cx="50" cy="50" r="46" className="level" style={{ strokeDasharray: `${me.battery * 2.89} 289` }} />
            </svg>
            <strong>{me.lamp === "empty" ? "LEER" : "LICHT"}</strong>
            <span>{me.lamp === "empty" ? "Batterie suchen!" : me.battery + " %"}</span>
          </button>
        )}
        {me.state === "active" && (me.lamp === "empty" || low) && (
          <p className={"mv-battery" + (me.lamp === "empty" ? " empty" : "")} role="status">
            {me.lamp === "empty"
              ? "LEER – Batterie suchen! Ab " + lampRules.relight + " % wieder an."
              : "Akku schwach – Batterie suchen!"}
          </p>
        )}
        <div className="mv-opts">
          <button
            className="mv-mode"
            disabled={!available}
            onClick={() => {
              const next = mode === "hold" ? "toggle" : "hold";
              setMode(next);
              store(lampKey, next);
              if (switched && usable) lamp(false);
            }}
          >
            {mode === "hold" ? "Modus: Halten" : "Modus: Umschalten"}
          </button>
          {canVibrate() && (
            <button
              className="mv-mode"
              aria-pressed={vibrate}
              onClick={() => {
                const next = !vibrate;
                setVibrate(next);
                store(vibrateKey, next ? "on" : "off");
                if (next) buzz(40);
              }}
            >
              Vibration {vibrate ? "an" : "aus"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Dauer des Randpulses je Schlag: kürzer als die Periode, damit sich Schläge nicht überlappen.
function beatMs(proximity: number) {
  return Math.round(Math.min(560, (1.2 - 0.85 * proximity) * 1000 * 0.9));
}

// --- Geist --------------------------------------------------------------------------------------
export function GhostPad({
  game,
  seat,
  available,
  send,
  steer,
}: {
  game: MansionGhostView;
  seat: number;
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
        <Waiting title="Luigi's Ghost Mansion" text="Du bist als Geist vorgesehen. Der Gastgeber kann das noch ändern." />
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
          text={ending(game, true, seat)}
          cls={game.outcome === "ueberstanden" || game.outcome === "erschreckt" ? "win" : ""}
        />
      </div>
    );
  const flashIn = Math.ceil(game.nextFlash / 20);
  const self = game.self;
  const hidden = dim && !peek;
  const winding = !!game.scare;
  const canScare = game.canScare.length > 0 && game.scareCool === 0 && !winding;
  const scareMax = game.hunters.length === 1 ? soloRules.scareCool : scareRules.cool;
  const sprinting = game.sprint.left > 0;
  const targetName = game.members.find((m) => m.seat === game.canScare[0])?.name;
  const mirrors = game.map === "bibliothek";
  const gliding = !!self?.gliding;
  const flickerReady = game.flickers > 0 && game.flickerCool === 0 && game.flicker === 0;
  const act = available && live;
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
        packs={game.packs}
        events={game.events}
        tick={game.tick}
        scare={game.scare}
        mirrorReady={mirrors && game.mirrorCool === 0 && !hidden}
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
      {game.flicker > 0 && <div className="mv-glitch">Lichter aus – {secs(game.flicker)} s</div>}
      {self?.visible && <div className="mv-alert">Du bist {game.flash > 0 && !game.scare ? "im Blitz zu sehen" : winding ? "beim Schrecken zu sehen" : "im Licht"}!</div>}
      <Stick send={steer} disabled={!available || !live || winding} className="left" />
      <div className="mv-actions">
        <button
          className={"mv-act scare" + (canScare ? " ready" : "") + (winding ? " going" : "")}
          disabled={!act}
          style={{ "--cool": game.scareCool / scareMax } as React.CSSProperties}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (act) send({ type: "scare" });
          }}
          onClick={(e) => e.detail === 0 && act && send({ type: "scare" })}
        >
          <strong>ERSCHRECKEN</strong>
          <span>{winding ? "holt aus …" : game.scareCool > 0 ? secs(game.scareCool) + " s" : canScare ? "→ " + targetName : "zu weit weg"}</span>
        </button>
        <button
          className={"mv-act flicker" + (flickerReady ? " ready" : "")}
          disabled={!act || !flickerReady}
          style={{ "--cool": game.flickerCool / flickerRules.cool } as React.CSSProperties}
          aria-label={"Licht-Flackern, " + game.flickers + " Ladungen"}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (act && flickerReady) send({ type: "flicker" });
          }}
          onClick={(e) => e.detail === 0 && act && flickerReady && send({ type: "flicker" })}
        >
          <strong>FLACKERN</strong>
          <span>{game.flickers === 0 ? "leer" : game.flickerCool > 0 ? secs(game.flickerCool) + " s" : "×" + game.flickers}</span>
        </button>
        <button
          className={"mv-act sprint" + (game.sprint.cool === 0 ? " ready" : "") + (sprinting ? " going" : "")}
          disabled={!act}
          style={{ "--cool": game.sprint.cool / ghostRules.sprintCool } as React.CSSProperties}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (act) send({ type: "sprint" });
          }}
          onClick={(e) => e.detail === 0 && act && send({ type: "sprint" })}
        >
          <strong>SPRINT</strong>
          <span>{sprinting ? "los!" : game.sprint.cool > 0 ? secs(game.sprint.cool) + " s" : "bereit"}</span>
        </button>
      </div>
      <p className="mv-status" role="status">
        {!available
          ? "Verbinde …"
          : game.paused
            ? "Pause"
            : gliding
              ? "Du gleitest durch den Spiegel …"
              : mirrors && game.mirrorCool > 0
                ? "Spiegel in " + secs(game.mirrorCool) + " s"
                : mirrors
                  ? "Spiegel bereit – lauf auf ihn zu"
                  : peek && dim
                    ? "Spähen"
                    : ""}
      </p>
    </div>
  );
}

// --- Zuschauer ----------------------------------------------------------------------------------
export function WatchPad({ game, seat }: { game: MansionPublic; seat: number }) {
  const line = nextLine(game.next, seat, game.phase === "finished");
  return (
    <div className="mv-pad watch">
      <p className="mv-hint">{line && game.phase === "result" ? "Du schaust zu. " + line : "Du schaust diesmal zu."}</p>
      {game.phase !== "setup" && (
        <Plan
          map={game.map}
          hunters={game.hunters}
          ghost={game.ghost}
          flash={game.flash}
          packs={game.packs}
          events={game.events}
          tick={game.tick}
          scare={game.scare}
          mode="watch"
        />
      )}
    </div>
  );
}
