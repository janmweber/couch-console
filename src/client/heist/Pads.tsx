// Handy-Controller: Dieb (Blueprint), Sicherheit (Leitstand) und Zuschauer.
import { useEffect, useRef, useState } from "react";
import {
  crackTicks,
  grid,
  roomOf,
  stationNames,
  tps,
  type HeistCommand,
  type HeistPublic,
  type HeistThief,
  type HeistView,
  type LaserPattern,
  type Station,
} from "../../shared/heist.ts";
import { BotTag } from "../BotTag.tsx";
import { Plan, type Tap } from "./Plan.tsx";
import { colors } from "../duel/Booths.tsx";

type Send = (cmd: HeistCommand, volatile?: boolean) => void;
function capture(e: { currentTarget: Element; pointerId: number }) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // Kein aktiver Zeiger (z. B. Tastatur oder synthetisches Ereignis) – dann ohne Capture.
  }
}
// Zeitkritische Taps sofort (onPointerDown), Tastatur über onClick mit detail 0.
function press(fn: () => void) {
  return {
    onPointerDown: () => fn(),
    onClick: (e: { detail: number }) => {
      if (e.detail === 0) fn();
    },
  };
}
export const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const secs = (ticks: number) => Math.ceil(ticks / tps);
export const outcomeText = {
  escaped: "Der Dieb ist entkommen!",
  caught: "Festnahme!",
  timeout: "Zeit abgelaufen – Einbruch gescheitert!",
  aborted: "Einbruch abgebrochen",
};
function usePortrait() {
  const query = "(max-aspect-ratio: 1/1)";
  const [portrait, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const fn = () => set(m.matches);
    m.addEventListener("change", fn);
    return () => m.removeEventListener("change", fn);
  }, []);
  return portrait;
}

export function Status({ game }: { game: HeistView }) {
  const stolen = game.loot.filter(Boolean).length;
  return (
    <div className="heist-status" aria-live="polite">
      <strong className={game.phase === "heist" && game.seconds <= 30 ? "urgent" : ""}>
        {game.phase === "brief" ? "Start in " + game.seconds : clock(game.seconds)}
      </strong>
      <span>
        {stolen}/{game.target} Exponate
      </span>
      <span aria-label={"Tarnung " + game.charges + " von " + game.maxCharges}>
        {"●".repeat(game.charges) + "○".repeat(Math.max(0, game.maxCharges - game.charges))}
      </span>
    </div>
  );
}

// Was als Nächstes passiert, aus Sicht des eigenen Sitzes (nur öffentliche Daten: next ist für alle gleich).
export function nextLine(game: HeistView, seat: number) {
  const next = game.next;
  if (!next) return game.phase === "finished" ? "Der Gastgeber startet die nächste Partie." : "Auflösung am Fernseher …";
  const thief = game.board.find((b) => b.seat === next.thief);
  if (next.thief === seat) return "Nächste Runde bist DU der Dieb!";
  if (next.cast.includes(seat)) return "Nächste Runde: " + thief?.name + " ist Dieb, du gehörst zur Sicherheit.";
  return "Nächste Runde schaust du zu (Dieb: " + thief?.name + ").";
}

function Ending({ game, seat }: { game: HeistView; seat: number }) {
  const me = game.board.find((m) => m.seat === seat);
  return (
    <div className="heist-ending">
      <h2>{game.outcome ? outcomeText[game.outcome] : "Runde vorbei"}</h2>
      {game.rounds > 1 && (
        <p>
          Runde {game.round} von {game.rounds}
        </p>
      )}
      {me && (
        <p>
          Deine Punkte: {me.points}
          {me.gain > 0 && " (+" + me.gain + ")"}
        </p>
      )}
      <p>{nextLine(game, seat)}</p>
    </div>
  );
}

// Wer steuert was: öffentliche Teamübersicht für die Sicherheit (Name, Platzfarbe, Stationen).
function Team({ game, seat }: { game: HeistPublic; seat: number }) {
  const others = game.members.filter((m) => !m.thief && m.seat !== seat);
  if (!others.length) return null;
  return (
    <ul className="heist-team" aria-label="Team">
      {others.map((m) => (
        <li key={m.seat} style={{ borderColor: colors[(m.seat - 1) % colors.length] }}>
          <strong>
            {m.name}
            <BotTag seat={m.seat} />
          </strong>
          <span>{m.stations.map((s) => stationNames[s]).join(" · ") || "getrennt"}</span>
        </li>
      ))}
    </ul>
  );
}

function Paused({ game }: { game: HeistView }) {
  if (!game.paused) return null;
  return (
    <div className="heist-paused" role="status">
      {game.paused === "host"
        ? "Pause – der Fernseher ist getrennt."
        : game.paused === "dieb"
          ? "Pause – der Dieb ist getrennt."
          : "Pause – das Sicherheits-Team ist getrennt."}
    </div>
  );
}

type Mode = "route" | "decoy" | "jam";

export function ThiefPad({
  game,
  seat,
  available,
  send,
}: {
  game: HeistThief;
  seat: number;
  available: boolean;
  send: Send;
}) {
  const portrait = usePortrait();
  const [dim, setDim] = useState(() => localStorage.getItem("couch:heist-dim") === "1");
  const [peek, setPeek] = useState(false);
  const [mode, setMode] = useState<Mode>("route");
  const press0 = useRef<{ at: Tap; timer: number; long: boolean } | undefined>(undefined);
  const g = grid(game.map);
  useEffect(() => () => clearTimeout(press0.current?.timer), []);
  function toggleDim() {
    localStorage.setItem("couch:heist-dim", dim ? "0" : "1");
    setDim(!dim);
  }
  const live = game.phase === "heist" && !game.paused && available;
  useEffect(() => {
    if (!live) setMode("route");
  }, [live]);
  const self = game.self;
  // Störsender-Ziele: öffentlich bekannte Kameras und Laser, schon gestörte sind gesperrt.
  const targets = [
    ...g.def.cameras.map((c) => ({
      id: c.id,
      label: "Kamera " + c.id.slice(1),
      down: (game.cams.find((x) => x.id === c.id)?.down ?? 0) > 0,
    })),
    ...g.def.lasers.map((l, i) => ({
      id: l.id,
      label: "Laser " + l.id.slice(1),
      down: game.lasers.jammed.includes(i),
    })),
  ];
  let body;
  if (game.phase === "setup")
    body = (
      <div className="heist-brief">
        <h2>Du bist als Dieb vorgesehen</h2>
        <p>Halte dein Handy verdeckt. Der Gastgeber startet gleich.</p>
      </div>
    );
  else if (game.phase === "result" || game.phase === "finished")
    body = <Ending game={game} seat={seat} />;
  else
    body = (
      <>
        <Plan
          game={game}
          portrait={portrait}
          className={"blueprint" + (mode === "decoy" ? " pick" : "")}
          hideSelf={dim && !peek}
          onDown={(p, e) => {
            if (!live) return;
            capture(e);
            setPeek(true);
            if (mode !== "route") return;
            const timer = window.setTimeout(() => {
              if (!press0.current) return;
              press0.current.long = true;
              send({ type: "route", to: [[p.col, p.row]], append: true });
            }, 450);
            press0.current = { at: p, timer, long: false };
          }}
          onUp={(p) => {
            setPeek(false);
            if (mode === "decoy") {
              // Köder: Raum antippen, in dem es scheppern soll.
              const room = roomOf(g, p.col, p.row);
              if (live && room !== "Durchgang") {
                send({ type: "decoy", room });
                setMode("route");
              }
              return;
            }
            const down = press0.current;
            press0.current = undefined;
            if (!down) return;
            clearTimeout(down.timer);
            if (down.long || !live) return;
            if (Math.hypot(p.x - down.at.x, p.z - down.at.z) > 1.2) return;
            send({ type: "route", to: [[down.at.col, down.at.row]] });
          }}
        />
        {game.phase === "brief" ? (
          <div className="heist-entries" role="group" aria-label="Einstieg wählen">
            {g.entries.map((c, i) => (
              <button
                key={i}
                aria-pressed={game.entry === i}
                disabled={!available || !!game.paused}
                onPointerDown={() => send({ type: "entry", entry: i })}
                onClick={(e) => {
                  if (e.detail === 0) send({ type: "entry", entry: i });
                }}
              >
                Schacht {i + 1}
                <small>{roomOf(g, c.col, c.row)}</small>
              </button>
            ))}
          </div>
        ) : mode === "jam" ? (
          <div className="heist-jam" role="group" aria-label="Störsender-Ziel">
            {targets.map((t) => (
              <button
                key={t.id}
                disabled={!live || t.down}
                {...press(() => {
                  send({ type: "jam", target: t.id });
                  setMode("route");
                })}
              >
                {t.label}
                {t.down && <small>gestört</small>}
              </button>
            ))}
            <button className="cancel" {...press(() => setMode("route"))}>
              Abbrechen
            </button>
          </div>
        ) : (
          <div className="heist-actions grid6">
            <button aria-pressed={!!self?.sprint} disabled={!live} {...press(() => send({ type: "sprint", on: !self?.sprint }))}>
              {self?.sprint ? "Sprint" : "Schleichen"}
            </button>
            <button disabled={!live} {...press(() => send({ type: "stop" }))}>
              Stopp
            </button>
            <button
              aria-pressed={mode === "decoy"}
              disabled={!live || game.decoys <= 0}
              {...press(() => setMode(mode === "decoy" ? "route" : "decoy"))}
            >
              Köder ({game.decoys})
            </button>
            <button disabled={!live || game.jams <= 0} {...press(() => setMode("jam"))}>
              Störsender ({game.jams})
            </button>
            <button aria-pressed={dim} onClick={toggleDim}>
              {dim ? "Aufhellen" : "Abblenden"}
            </button>
            <div className="crack" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={self ? Math.round((self.crack / crackTicks) * 100) : 0}>
              <span style={{ width: (self ? (self.crack / crackTicks) * 100 : 0) + "%" }} />
              <small>{self && self.crack > 0 ? "Knacken " + Math.round((self.crack / crackTicks) * 100) + " %" : "Knacken"}</small>
            </div>
          </div>
        )}
        <p className="heist-hint" aria-live="polite">
          {game.phase === "brief"
            ? game.entry === undefined
              ? "Wähle geheim deinen Einstieg."
              : "Einstieg gewählt. Gleich geht es los."
            : mode === "decoy"
              ? "Tippe den Raum, in dem der Köder Lärm machen soll."
              : mode === "jam"
                ? "Welche Kamera oder welchen Laser stören? 6 s, einmal pro Runde."
                : self?.blocked
                  ? "Weg versperrt – warte oder wähle ein anderes Ziel."
                  : self && self.crack > 0
                    ? "Knacken … " + Math.round((self.crack / crackTicks) * 100) + " %"
                    : game.exitOpen
                      ? "Fluchtweg offen! Zu einem beleuchteten Schacht."
                      : "Tippen: hinlaufen · Halten: Wegpunkt anhängen · Vitrine: knacken"}
        </p>
      </>
    );
  return (
    <div className={"heist-pad thief" + (dim ? " dim" : "") + (peek ? " peek" : "")}>
      <div className="heist-role">
        <strong>Dieb</strong>
        {game.phase !== "setup" && <Status game={game} />}
      </div>
      {body}
      <Paused game={game} />
    </div>
  );
}

type Tab = "spot" | "cam" | "door" | "laser" | "guard";
const tabs: { key: Tab; label: string; has: (s: Station[]) => boolean }[] = [
  { key: "spot", label: "Scheinwerfer", has: (s) => s.includes("S1") || s.includes("S2") },
  { key: "cam", label: "Kameras", has: (s) => s.includes("K") },
  { key: "door", label: "Türen", has: (s) => s.includes("T") },
  { key: "laser", label: "Laser", has: (s) => s.includes("L") },
  { key: "guard", label: "Wachen", has: (s) => s.includes("W") },
];
const patterns: LaserPattern[] = ["A", "B", "Takt"];

export function SecurityPad({
  game,
  seat,
  available,
  send,
}: {
  game: HeistPublic;
  seat: number;
  available: boolean;
  send: Send;
}) {
  const portrait = usePortrait();
  const me = game.members.find((m) => m.seat === seat);
  const owned = me?.stations ?? [];
  const mine = tabs.filter((t) => t.has(owned));
  const [tab, setTab] = useState<Tab>("spot");
  const current = mine.find((t) => t.key === tab) ?? mine[0];
  const lights = owned.filter((s): s is "S1" | "S2" => s === "S1" || s === "S2");
  const [light, setLight] = useState<"S1" | "S2">("S1");
  const active = lights.includes(light) ? light : lights[0];
  const [camId, setCamId] = useState("K1");
  const [guardId, setGuardId] = useState(0);
  const last = useRef(0);
  const known = useRef(owned.join());
  const [toast, setToast] = useState("");
  const g = grid(game.map);
  useEffect(() => {
    const key = owned.join();
    if (known.current && key !== known.current && key)
      setToast("Du übernimmst jetzt: " + owned.map((s) => stationNames[s]).join(", "));
    known.current = key;
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [owned.join(), toast]);
  const live = (game.phase === "heist" || game.phase === "brief") && !game.paused && available;
  const heist = game.phase === "heist" && live;
  function aim(p: Tap, force = false) {
    if (!live || current?.key !== "spot" || !active) return;
    const now = performance.now();
    if (!force && now - last.current < 50) return;
    last.current = now;
    const def = g.def.spotlights.find((s) => s.id === active)!;
    send({ type: "aim", light: active, angle: Math.atan2(p.z - def.z, p.x - def.x) }, !force);
  }
  function door(p: Tap) {
    if (!live || current?.key !== "door") return;
    let best = -1,
      dist = 1.4;
    g.doors.forEach((d, i) => {
      const len = Math.hypot(p.x - d.col - 0.5, p.z - d.row - 0.5);
      if (len < dist) {
        dist = len;
        best = i;
      }
    });
    if (best >= 0) send({ type: "lock", door: best });
  }
  const cam = game.cams.find((c) => c.id === camId) ?? game.cams[0];
  const camDef = g.def.cameras.find((c) => c.id === cam?.id);
  function focus(p: Tap) {
    if (!heist || current?.key !== "cam" || !cam || !camDef) return;
    send({ type: "focus", camera: cam.id, angle: Math.atan2(p.z - camDef.z, p.x - camDef.x) });
  }
  function guard(p: Tap) {
    if (!heist || current?.key !== "guard") return;
    send({ type: "send", guard: guardId, to: [p.col, p.row] });
  }
  const shut = game.doors.filter((d) => d.state === "closing" || d.state === "locked").length;
  const camState = (c: (typeof game.cams)[number]) =>
    c.down > 0 ? "gestört " + secs(c.down) + " s" : c.focus > 0 ? "Fokus " + secs(c.focus) + " s" : c.cool > 0 ? "Abkühlen " + secs(c.cool) + " s" : "bereit";
  const lasers = game.lasers;
  const laserText =
    lasers.live === "warm"
      ? "Gruppe " + lasers.next + " flackert – gleich scharf"
      : "Gruppe " + lasers.live + " scharf" + (lasers.pattern === "Takt" ? " (Takt)" : "");
  let body;
  if (game.phase === "result" || game.phase === "finished") body = <Ending game={game} seat={seat} />;
  else if (game.phase === "setup")
    body = (
      <div className="heist-brief">
        <h2>Sicherheits-Team</h2>
        <p>Gleich bekommt ihr eure Stationen. Redet laut miteinander!</p>
      </div>
    );
  else
    body = (
      <>
        {mine.length > 1 && (
          <div className="heist-tabs" role="tablist">
            {mine.map((t) => (
              <button key={t.key} role="tab" aria-selected={current?.key === t.key} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
        )}
        {current?.key === "spot" && lights.length > 1 && (
          <div className="heist-chips">
            {lights.map((l) => (
              <button key={l} aria-pressed={active === l} onClick={() => setLight(l)}>
                {stationNames[l]}
              </button>
            ))}
          </div>
        )}
        {current?.key === "cam" && (
          <div className="heist-chips">
            {game.cams.map((c) => (
              <button key={c.id} aria-pressed={cam?.id === c.id} onClick={() => setCamId(c.id)}>
                {c.id}
                <small>{camState(c)}</small>
              </button>
            ))}
          </div>
        )}
        {current?.key === "guard" && game.guards.length > 1 && (
          <div className="heist-chips">
            {game.guards.map((w) => (
              <button key={w.id} aria-pressed={guardId === w.id} onClick={() => setGuardId(w.id)}>
                Wache {w.id + 1}
                {w.stunned && <small>betäubt</small>}
              </button>
            ))}
          </div>
        )}
        {current?.key === "laser" && (
          <div className="heist-laser" role="group" aria-label="Lasermuster">
            {patterns.map((pt) => (
              <button
                key={pt}
                aria-pressed={lasers.pattern === pt}
                disabled={!heist || (lasers.cool > 0 && lasers.pattern !== pt)}
                {...press(() => send({ type: "laser", pattern: pt }))}
              >
                {pt}
              </button>
            ))}
          </div>
        )}
        <Plan
          game={game}
          portrait={portrait}
          className={"control " + (current?.key ?? "")}
          onDown={(p, e) => {
            capture(e);
            if (current?.key === "door") door(p);
            else if (current?.key === "cam") focus(p);
            else if (current?.key === "spot") aim(p, true);
          }}
          onMove={(p, e) => {
            if (e.buttons) aim(p);
          }}
          onUp={(p) => {
            if (current?.key === "spot") aim(p, true);
            else if (current?.key === "guard") guard(p);
          }}
        >
          {current?.key === "spot" &&
            active &&
            (() => {
              const def = g.def.spotlights.find((s) => s.id === active)!;
              const t = game.lights.find((l) => l.id === active)!.target;
              return (
                <line
                  className="aim"
                  x1={def.x}
                  y1={def.z}
                  x2={def.x + Math.cos(t) * 3}
                  y2={def.z + Math.sin(t) * 3}
                />
              );
            })()}
          {current?.key === "cam" &&
            cam &&
            camDef &&
            cam.focus > 0 && (
              <line
                className="aim"
                x1={camDef.x}
                y1={camDef.z}
                x2={camDef.x + Math.cos(cam.target) * 3}
                y2={camDef.z + Math.sin(cam.target) * 3}
              />
            )}
          {current?.key === "door" &&
            g.doors.map((d, i) => (
              <circle key={i} className={"door-hit " + game.doors[i].state} cx={d.col + 0.5} cy={d.row + 0.5} r={0.95} />
            ))}
        </Plan>
        {game.alarm && (
          <div className="heist-alert" role="alert">
            {game.alarm.text}
          </div>
        )}
        <Team game={game} seat={seat} />
        <p className="heist-hint" aria-live="polite">
          {!current
            ? "Keine Station – feuert die anderen an!"
            : game.phase === "brief"
              ? "Du steuerst: " + owned.map((s) => stationNames[s]).join(", ") + (mine.length > 1 ? " – wechsle oben zwischen den Tabs." : ".") + " Sprecht euch laut ab!"
            : current.key === "spot"
              ? "Ziehen: " + (active ? stationNames[active] : "") + " schwenken. Er dreht nur langsam – plant voraus."
              : current.key === "cam"
                ? "Kamera wählen, dann Richtung tippen: 6 s Fokus (±60°), danach 10 s Abkühlen. " + (cam ? cam.id + ": " + camState(cam) : "")
                : current.key === "laser"
                  ? laserText + (lasers.cool > 0 ? " · Abkühlen " + secs(lasers.cool) + " s" : "") + (lasers.jammed.length ? " · Störung!" : "")
                  : current.key === "guard"
                    ? "Wache wählen, dann Zielkachel tippen. Sie patrouilliert danach rund ums Ziel und umgeht gesperrte Türen."
                    : "Tür antippen: 9 s zu. Max. 2 gleichzeitig (" + shut + "/2), danach 12 s Abkühlen. Wege zu Ausgängen bleiben immer offen."}
        </p>
      </>
    );
  return (
    <div className="heist-pad security">
      <div className="heist-role">
        <strong>{owned.length ? owned.map((s) => stationNames[s]).join(" · ") : "Sicherheit"}</strong>
        {game.phase !== "setup" && <Status game={game} />}
      </div>
      {body}
      {toast && (
        <div className="heist-toast" role="status">
          {toast}
        </div>
      )}
      <Paused game={game} />
    </div>
  );
}

export function WatchPad({ game, seat }: { game: HeistPublic; seat: number }) {
  const portrait = usePortrait();
  const thief = game.members.find((m) => m.thief);
  const me = game.board.find((b) => b.seat === seat);
  const done = game.phase === "result" || game.phase === "finished";
  return (
    <div className="heist-pad watch">
      <div className="heist-role">
        <strong>Zuschauer</strong>
        {game.phase !== "setup" && <Status game={game} />}
      </div>
      {game.phase === "setup" ? (
        <div className="heist-brief">
          <h2>Du schaust zu</h2>
          <p>{game.setup.rotation ? "In einer späteren Runde bist du dabei." : "Diese Partie spielen bis zu sechs."}</p>
        </div>
      ) : (
        <Plan game={game} portrait={portrait} />
      )}
      <p className="heist-hint" aria-live="polite">
        {done
          ? nextLine(game, seat)
          : "Du schaust zu" +
            (game.rounds > 1 ? " – nächste Runde bist du dabei." : ".") +
            (thief ? " Dieb: " + thief.name + "." : "")}
        {me && me.points > 0 && " Dein Stand: " + me.points + "."}
      </p>
      <Paused game={game} />
    </div>
  );
}
