// Handy-Controller: Dieb (Blueprint), Sicherheit (Leitstand) und Zuschauer.
import { useEffect, useRef, useState } from "react";
import {
  crackTicks,
  grid,
  roomOf,
  stationNames,
  type HeistCommand,
  type HeistPublic,
  type HeistThief,
  type HeistView,
  type Station,
} from "../../shared/heist.ts";
import { Plan, type Tap } from "./Plan.tsx";

type Send = (cmd: HeistCommand, volatile?: boolean) => void;
function capture(e: { currentTarget: Element; pointerId: number }) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // Kein aktiver Zeiger (z. B. Tastatur oder synthetisches Ereignis) – dann ohne Capture.
  }
}
export const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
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

function Ending({ game, seat }: { game: HeistView; seat: number }) {
  const me = game.members.find((m) => m.seat === seat);
  return (
    <div className="heist-ending">
      <h2>{game.outcome ? outcomeText[game.outcome] : "Runde vorbei"}</h2>
      {me && <p>Deine Punkte: {me.points}</p>}
      <p>{game.phase === "finished" ? "Der Gastgeber startet die nächste Partie." : "Auflösung am Fernseher …"}</p>
    </div>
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
  const press = useRef<{ at: Tap; timer: number; long: boolean } | undefined>(undefined);
  const g = grid(game.map);
  useEffect(() => () => clearTimeout(press.current?.timer), []);
  function toggleDim() {
    localStorage.setItem("couch:heist-dim", dim ? "0" : "1");
    setDim(!dim);
  }
  const live = game.phase === "heist" && !game.paused && available;
  const self = game.self;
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
          className="blueprint"
          hideSelf={dim && !peek}
          onDown={(p, e) => {
            if (!live) return;
            capture(e);
            setPeek(true);
            const timer = window.setTimeout(() => {
              if (!press.current) return;
              press.current.long = true;
              send({ type: "route", to: [[p.col, p.row]], append: true });
            }, 450);
            press.current = { at: p, timer, long: false };
          }}
          onUp={(p) => {
            setPeek(false);
            const down = press.current;
            press.current = undefined;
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
        ) : (
          <div className="heist-actions">
            <button
              aria-pressed={!!self?.sprint}
              disabled={!live}
              onPointerDown={() => send({ type: "sprint", on: !self?.sprint })}
              onClick={(e) => {
                if (e.detail === 0) send({ type: "sprint", on: !self?.sprint });
              }}
            >
              {self?.sprint ? "Sprint" : "Schleichen"}
            </button>
            <button
              disabled={!live}
              onPointerDown={() => send({ type: "stop" })}
              onClick={(e) => {
                if (e.detail === 0) send({ type: "stop" });
              }}
            >
              Stopp
            </button>
            <button aria-pressed={dim} onClick={toggleDim}>
              {dim ? "Aufhellen" : "Abblenden"}
            </button>
          </div>
        )}
        <p className="heist-hint" aria-live="polite">
          {game.phase === "brief"
            ? game.entry === undefined
              ? "Wähle geheim deinen Einstieg."
              : "Einstieg gewählt. Gleich geht es los."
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

const tabs: { key: "spot" | "door"; label: string; has: (s: Station[]) => boolean }[] = [
  { key: "spot", label: "Scheinwerfer", has: (s) => s.includes("S1") || s.includes("S2") },
  { key: "door", label: "Türen", has: (s) => s.includes("T") },
];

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
  const [tab, setTab] = useState<"spot" | "door">("spot");
  const current = mine.find((t) => t.key === tab) ?? mine[0];
  const lights = owned.filter((s): s is "S1" | "S2" => s === "S1" || s === "S2");
  const [light, setLight] = useState<"S1" | "S2">("S1");
  const active = lights.includes(light) ? light : lights[0];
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
  const shut = game.doors.filter((d) => d.state === "closing" || d.state === "locked").length;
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
        <Plan
          game={game}
          portrait={portrait}
          className={"control " + (current?.key ?? "")}
          onDown={(p, e) => {
            capture(e);
            if (current?.key === "door") door(p);
            else aim(p, true);
          }}
          onMove={(p, e) => {
            if (e.buttons) aim(p);
          }}
          onUp={(p) => aim(p, true)}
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
          {current?.key === "door" &&
            g.doors.map((d, i) => (
              <circle key={i} className={"door-hit " + game.doors[i].state} cx={d.col + 0.5} cy={d.row + 0.5} r={0.95} />
            ))}
        </Plan>
        <p className="heist-hint" aria-live="polite">
          {!current
            ? "Keine Station – feuert die anderen an!"
            : current.key === "spot"
              ? "Ziehen: " + (active ? stationNames[active] : "") + " schwenken. Er dreht nur langsam – plant voraus."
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

export function WatchPad({ game }: { game: HeistPublic }) {
  const portrait = usePortrait();
  return (
    <div className="heist-pad watch">
      <div className="heist-role">
        <strong>Zuschauer</strong>
        {game.phase !== "setup" && <Status game={game} />}
      </div>
      {game.phase === "setup" ? null : <Plan game={game} portrait={portrait} />}
      <p className="heist-hint">Du schaust zu – bei der nächsten Partie bist du dabei.</p>
      <Paused game={game} />
    </div>
  );
}
