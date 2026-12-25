// Lampionjagd: Handy-Controller (Spec 3.8) – reines 2D, Querformat zuerst, hochkant gestapelt voll bedienbar.
import { useState } from "react";
import {
  chaserLooks,
  heat,
  here,
  hintSeconds,
  nearOf,
  tps,
  zoneOf,
  type HuntChaserView,
  type HuntCommand,
  type HuntNext,
  type HuntRunnerView,
  type HuntWatchView,
  type Outcome,
} from "../../shared/hunt.ts";
import { canVibrate, useHeartbeat } from "../mansion/heartbeat.ts";
import { Stick } from "../mansion/Stick.tsx";
import { clock, heatText, inSeconds, Meters, poseTicks, StarInfo, ZonePlate } from "./Hud.tsx";
import { Mark, Plan } from "./Plan.tsx";

type Steer = (x: number, y: number, volatile: boolean) => void;
type Pad<G> = { game: G; seat: number; available: boolean };

const dimKey = "couch:hunt:dim";
const vibrateKey = "couch:hunt:vibrate";
function stored(key: string, fallback = "off") {
  try {
    return (localStorage.getItem(key) ?? fallback) === "on";
  } catch {
    return fallback === "on";
  }
}
function store(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "on" : "off");
  } catch {
    // Privater Modus: Einstellung gilt nur für diese Sitzung.
  }
}

export const outcomeText: Record<Outcome, string> = {
  gefangen: "Gefangen!",
  entkommen: "Entkommen!",
  aborted: "Runde abgebrochen",
};

function Message({ title, children, won }: { title: string; children: React.ReactNode; won?: boolean }) {
  return (
    <div className={"hu-message" + (won ? " won" : "")}>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
const Portrait = () => <div className="hu-portrait">Für beide Daumen quer halten</div>;

function status(available: boolean, game: { paused?: string }) {
  if (!available) return "Verbinde …";
  if (game.paused === "host") return "Pause – der Fernseher ist getrennt";
  if (game.paused === "team") return "Pause – alle Fänger sind getrennt";
  if (game.paused) return "Pause – der Läufer ist getrennt";
  return "";
}

// Rotation: Was die nächste Runde für dieses Handy bedeutet (die Serie weiß es schon nach dem Fang).
export function nextText(next: HuntNext | undefined, seat: number) {
  if (!next) return "";
  const who = next.runner === seat ? "Du bist der Läufer." : next.cast.includes(seat) ? "Du bist Fänger." : "Du schaust zu.";
  return `Runde ${next.round}: ${who}`;
}

function Ending({ game, seat, runner }: { game: HuntRunnerView | HuntChaserView; seat: number; runner: boolean }) {
  const won = game.outcome === "entkommen" ? runner : game.outcome === "gefangen" ? !runner : false;
  const catcher = game.members.find((m) => m.seat === game.caught);
  const me = game.members.find((m) => m.seat === seat);
  return (
    <Message title={game.outcome ? outcomeText[game.outcome] : "Auflösung"} won={won}>
      <p>
        {game.outcome === "aborted"
          ? "Es gibt keine Punkte."
          : game.caught === seat
            ? "Du hast den Läufer gefangen!"
            : catcher
              ? `${catcher.name} hat ${runner ? "dich" : "den Läufer"} gefangen.`
              : runner
                ? "Du warst zu schlau für alle Fänger."
                : "Der Läufer war diesmal schneller."}
      </p>
      <p className="points">{me?.points ?? 0} Punkte</p>
      {!runner && <p>Den Weg des Läufers seht ihr am Fernseher.</p>}
      {game.next && <p className="hu-next">{nextText(game.next, seat)}</p>}
    </Message>
  );
}

// --- Läufer -------------------------------------------------------------------------------------
export function RunnerPad({ game, seat, available, steer }: Pad<HuntRunnerView> & { steer: Steer }) {
  const [dim, setDim] = useState(() => stored(dimKey));
  const [held, hold] = useState(false);
  if (game.phase === "setup")
    return (
      <Message title="Mario Chase">
        <p>Du bist als Läufer vorgesehen. Der Gastgeber kann das noch ändern.</p>
      </Message>
    );
  if (game.phase === "result" || game.phase === "finished")
    return (
      <div className="hu-pad end">
        <Ending game={game} seat={seat} runner />
        <Plan arena={game.arena} chasers={game.chasers} route={game.reveal} mode="phone" />
      </div>
    );
  const me = game.self;
  const brief = game.phase === "brief";
  // 3 s vor jedem Zonen-Hinweis warnen; die Termine stehen nach der Uhr fest.
  const warned =
    !brief &&
    hintSeconds(game.setup.seconds, game.chasers.length, game.setup.hints).some((s) => game.seconds > s && game.seconds <= s + 3);
  return (
    // Abgeblendet verschwindet der eigene Marker; solange ein Daumen aufliegt, erscheint er gedimmt.
    <div className={"hu-pad runner" + (dim ? " dim" : "")}>
      <header>
        <button
          className="hu-dim"
          aria-pressed={dim}
          onClick={() => {
            setDim(!dim);
            store(dimKey, !dim);
          }}
        >
          Abblenden
        </button>
        <span className={"time" + (!brief && game.seconds <= 30 ? " last" : "")}>
          {brief ? "Vorsprung " + game.seconds : clock(game.seconds)}
        </span>
        {!brief && <StarInfo shine={game.star} />}
        {me && <ZonePlate zone={zoneOf(me.x, me.z)} />}
      </header>
      <Plan
        arena={game.arena}
        chasers={game.chasers}
        self={dim && !held ? undefined : me}
        gates={brief}
        shine={game.star}
        mode="phone"
      />
      <Stick send={steer} disabled={!available || !!game.paused} onHold={hold} />
      <p className="hu-status" role="status">
        {status(available, game) ||
          (brief
            ? "Lauf los! Die Fänger sind noch eingesperrt."
            : warned
              ? "Gleich blitzt deine Zone!"
              : game.star.state === "held"
                ? "Unverwundbar und schneller!"
                : "")}
      </p>
      <Portrait />
    </div>
  );
}

// --- Fänger -------------------------------------------------------------------------------------
export function ChaserPad({
  game,
  seat,
  available,
  send,
  steer,
}: Pad<HuntChaserView> & { send: (cmd: HuntCommand) => void; steer: Steer }) {
  const me = game.self;
  const look = chaserLooks[me.slot];
  const [vibrate, setVibrate] = useState(() => stored(vibrateKey, "on"));
  // Nähe-Puls nur aus der eigenen Meterzahl, die auch am Fernseher steht.
  const near = me.meters === undefined ? 0 : nearOf(me.meters);
  const beat = useHeartbeat(near, game.phase === "chase" && available && !game.paused && me.online, vibrate);
  const style = { "--look": look.color, "--near": near } as React.CSSProperties;
  if (game.phase === "setup")
    return (
      <Message title="Mario Chase">
        <p>Du bist als Fänger vorgesehen. Der Gastgeber stellt die Jagd ein.</p>
      </Message>
    );
  if (game.phase === "result" || game.phase === "finished")
    return (
      <div className="hu-pad end" style={style}>
        <Ending game={game} seat={seat} runner={false} />
      </div>
    );
  const text = status(available, game);
  if (game.phase === "brief")
    return (
      <div className="hu-pad brief" style={style}>
        <div className="hu-badge">
          <Mark mark={look.mark} />
        </div>
        <Message title={"Du bist Fänger " + look.name + "!"}>
          <p>Schau auf die Kachel mit diesem Symbol. Links den Daumen hochschieben und laufen, zur Seite neigen und abbiegen. Um Ecken lenkt die Figur mit.</p>
          <p>Kurz zurückziehen dreht dich einmal um.</p>
          <p>Rechts ist der Hechtsprung, er zielt auf den Läufer vor dir. Ruft euch zu, wo der Läufer steckt!</p>
          <p className="count">{text || "Start in " + game.seconds}</p>
        </Message>
      </div>
    );
  const usable = available && !game.paused && me.online;
  const jump = () => {
    if (usable) send({ type: "leap" });
  };
  const callable = usable && me.hereCool === 0;
  const shout = () => {
    if (callable) send({ type: "here" });
  };
  return (
    <div className="hu-pad chaser" style={style}>
      {usable && near > 0 && <div className="hu-near" key={beat} aria-hidden />}
      <header>
        <span className="hu-me">
          <Mark mark={look.mark} />
          <strong>{game.members.find((m) => m.seat === seat)?.name}</strong>
        </span>
        <ZonePlate zone={me.zone} />
        <span className={"time" + (game.seconds <= 30 ? " last" : "")}>{clock(game.seconds)}</span>
        {canVibrate() && (
          <button
            className="hu-vibrate"
            aria-pressed={vibrate}
            onClick={() => {
              setVibrate(!vibrate);
              store(vibrateKey, !vibrate);
            }}
          >
            Vibration {vibrate ? "an" : "aus"}
          </button>
        )}
      </header>
      <Stick send={steer} disabled={!usable}>
        <div className="hu-legend" aria-hidden>
          <span>↑ laufen</span>
          <span>← abbiegen →</span>
          <span>↓ umdrehen</span>
        </div>
      </Stick>
      <div className="hu-distance">
        <Meters m={me.meters} />
        <span aria-live="polite">{me.meters === undefined ? "" : heatText[heat(me.meters)]}</span>
        <button
          className="hu-shout"
          disabled={!callable}
          aria-label="HIER! Eigene Zone am Fernseher melden"
          onPointerDown={shout}
          onClick={(e) => e.detail === 0 && shout()}
        >
          <strong>HIER!</strong>
          {me.hereCool > 0 && <span>{inSeconds(me.hereCool)} s</span>}
          <div className="cool" style={{ width: (100 * me.hereCool) / here.cool + "%" }} aria-hidden />
        </button>
      </div>
      <button
        className={"hu-jump " + me.pose}
        disabled={!usable}
        aria-label="Hechtsprung"
        onPointerDown={jump}
        onClick={(e) => e.detail === 0 && jump()}
      >
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="45" className="track" />
          <circle
            cx="50"
            cy="50"
            r="45"
            pathLength="1"
            className="ring"
            style={{ strokeDasharray: `${me.pose === "run" ? 1 : Math.min(1, me.left / (poseTicks[me.pose] ?? 1))} 1` }}
          />
        </svg>
        <strong>{me.pose === "stun" ? "BENOMMEN" : me.pose === "recover" ? "AUFSTEHEN" : "HECHTSPRUNG"}</strong>
        {(me.pose === "stun" || me.pose === "recover") && <span>{(me.left / tps).toFixed(1).replace(".", ",")} s</span>}
      </button>
      <p className="hu-status" role="status">
        {text || (game.star.state === "held" ? "Der Läufer hat den Stern: ausweichen!" : "")}
      </p>
      <Portrait />
    </div>
  );
}

// --- Zuschauer ----------------------------------------------------------------------------------
export function WatchPad({ game, seat, available }: Pad<HuntWatchView>) {
  if (game.phase === "setup")
    return (
      <Message title="Mario Chase">
        <p>
          {game.members.some((m) => m.seat === seat)
            ? "Der Läufer wird beim Start ausgelost. Gleich geht es los!"
            : "Du schaust diesmal zu."}
        </p>
      </Message>
    );
  const done = game.phase === "result" || game.phase === "finished";
  return (
    <div className="hu-pad watch">
      <header>
        <strong>Du schaust zu</strong>
        {game.phase === "chase" && <StarInfo shine={game.star} />}
        <span className="time">{done && game.outcome ? outcomeText[game.outcome] : clock(game.seconds)}</span>
      </header>
      <Plan
        arena={game.arena}
        chasers={game.chasers}
        route={done ? game.reveal : undefined}
        gates={game.phase === "brief"}
        shine={game.star}
        mode="phone"
      />
      <p className="hu-status" role="status">
        {status(available, game) ||
          (done
            ? game.next
              ? nextText(game.next, seat)
              : "Bei der nächsten Partie kannst du mitspielen."
            : "Der Läufer bleibt geheim. Schau auf den Fernseher!")}
      </p>
    </div>
  );
}
