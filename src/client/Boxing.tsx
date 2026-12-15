// Boxkampf: TV-Ansicht (3D-Ring mit HUD oder 2D-Fallback) und Handy-Controller (Touch).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import {
  aiNames,
  type BoxEvent,
  type BoxingCommand,
  type BoxingView,
  type BoxMove,
  type FighterView,
} from "../shared/boxing.ts";
import type { ClientEvents, Player, ServerEvents, View } from "../shared/protocol.ts";
import { Avatar } from "./Character.tsx";
import type { Frame } from "./boxing/Arena.ts";
import { clock, color, FighterBar, RoundClock } from "./boxing/Hud.tsx";
import { silence, sounds, unlock } from "./boxing/sound.ts";
import { TouchPad } from "./boxing/Touch.tsx";
import "./boxing/boxing.css";

type Props = {
  game: BoxingView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};

export function BoxingGame({ game, view, socket, online }: Props) {
  return (
    <div className="boxing">
      {view.role === "host" ? (
        <BoxingScreen
          game={game}
          players={view.players}
          online={online}
          command={(cmd) => socket.emit("boxing", game.id, cmd)}
          start={(kind) => {
            unlock();
            if (kind === "boxing")
              socket.emit("start", game.id, "boxing", undefined, undefined, game.options);
            else socket.emit("start", game.id, "lobby");
          }}
        />
      ) : (
        <BoxingPad
          game={game}
          player={view.player}
          online={online}
          send={(move) => socket.emit("box", game.id, game.bout, move)}
        />
      )}
      {!online && <div className="box-lost">Verbindung unterbrochen</div>}
    </div>
  );
}

// Jedes Kampfereignis genau einmal verarbeiten; nach Reconnect ältere als 1 s ignorieren.
function useEvents(game: BoxingView, handle: (e: BoxEvent) => void) {
  const seen = useRef({ id: "", seq: 0 });
  const fn = useRef(handle);
  fn.current = handle;
  useEffect(() => {
    const s = seen.current;
    if (s.id !== game.id) {
      s.id = game.id;
      s.seq = 0;
    }
    for (const e of game.events) {
      if (e.seq <= s.seq) continue;
      s.seq = e.seq;
      if (game.now - e.at < 1000) fn.current(e);
    }
  }, [game]);
}

function verdict(game: BoxingView) {
  const o = game.outcome;
  if (!o) return "";
  const name = (c?: 0 | 1) => (c === undefined ? "" : game.corners[c].name);
  switch (o.method) {
    case "ko":
      return "K. o.! " + name(o.winner) + " gewinnt";
    case "points":
      return name(o.winner) + " gewinnt nach Punkten";
    case "draw":
      return "Unentschieden";
    case "forfeit":
      return "Aufgabe – " + name(o.winner) + " gewinnt";
    case "aborted":
      return "Kampf abgebrochen";
  }
}

function pauseText(game: BoxingView, who: (seat: number) => string) {
  const p = game.paused;
  if (!p) return "";
  if (p.reason === "host")
    return p.resumeIn !== undefined ? "Weiter in " + p.resumeIn + " …" : "Pause";
  if (p.seat === 0) return "Pause – der Bildschirm ist getrennt";
  return (
    "Pause – " +
    who(p.seat ?? 0) +
    " hat die Verbindung verloren" +
    (p.forfeitIn !== undefined ? " · Aufgabe in " + p.forfeitIn + " s" : "")
  );
}

function Stats({ game }: { game: BoxingView }) {
  return (
    <table className="box-stats">
      <thead>
        <tr>
          <th />
          {game.corners.map((c) => (
            <th key={c.seat} style={{ color: color(c) }}>
              {c.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(
          [
            ["Schläge", (c: FighterView) => c.stats.thrown],
            ["Treffer", (c: FighterView) => c.stats.landed],
            ["Schaden", (c: FighterView) => c.stats.damage],
            ["Runden", (c: FighterView) => c.rounds],
          ] as const
        ).map(([label, get]) => (
          <tr key={label}>
            <th>{label}</th>
            {game.corners.map((c) => (
              <td key={c.seat}>{get(c)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------- Fernseher ----------------

function BoxingScreen({
  game,
  players,
  online,
  command,
  start,
}: {
  game: BoxingView;
  players: Player[];
  online: boolean;
  command: (cmd: BoxingCommand) => void;
  start: (kind: "boxing" | "lobby") => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(game);
  current.current = game;
  // Uhrabgleich: offset = Minimum von (Empfangszeit − Kampfuhr) über die letzten 20 Views.
  const sync = useRef({ id: "", samples: [] as number[], paused: false });
  {
    const s = sync.current;
    const paused = !!game.paused;
    if (s.id !== game.id || paused !== s.paused) {
      s.id = game.id;
      s.samples = [];
      s.paused = paused;
    }
    const sample = performance.now() - game.now;
    if (!paused && s.samples[s.samples.length - 1] !== sample) {
      s.samples.push(sample);
      if (s.samples.length > 20) s.samples.shift();
    }
  }
  const read = useRef((): Frame => {
    const g = current.current;
    const s = sync.current;
    if (g.paused || !s.samples.length) return { game: g, tv: g.now };
    return { game: g, tv: performance.now() - Math.min(...s.samples) };
  });
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (fallback) return;
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./boxing/Arena.ts")
      .then((m) => {
        if (dead) return;
        try {
          cleanup = m.mount(canvas.current!, read.current, () => setFallback(true));
        } catch (e) {
          console.error(e);
          setFallback(true);
        }
      })
      .catch((e) => {
        console.error(e);
        setFallback(true);
      });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, [fallback]);
  useEffect(() => () => silence(), []);

  // Feedback aus Serverereignissen: Klang, roter Kachelrand, kurze Einblendung.
  const [flash, setFlash] = useState<{ corner: 0 | 1; text: string; kind: string; n: number }>();
  useEvents(game, (e) => {
    if (e.kind === "hit") sounds.hit(e.damage ?? 5);
    if (e.kind === "block") sounds.block();
    if (e.kind === "dodge") sounds.whoosh();
    if (e.kind === "bell") sounds.bell(game.phase === "fight" ? 3 : 1);
    if (e.kind === "ko") sounds.hit(30);
    const text =
      e.kind === "hit"
        ? e.graze
          ? "Gestreift"
          : e.zone === "body"
            ? "Körpertreffer"
            : "Treffer!"
        : e.kind === "block"
          ? "Geblockt"
          : e.kind === "dodge"
            ? "Ausgewichen!"
            : e.kind === "gassed"
              ? "Ausgepumpt!"
              : e.kind === "ko"
                ? "K. o.!"
                : "";
    if (text) setFlash((f) => ({ corner: e.corner, text, kind: e.kind + (e.zone === "head" ? " head" : ""), n: (f?.n ?? 0) + 1 }));
  });

  const who = (seat: number) => players.find((p) => p.seat === seat)?.name ?? "Jemand";
  const owners: (0 | 1)[] = game.mode === "ai" ? [0] : [0, 1];
  const close = game.phase === "fight" || (game.phase === "result" && game.outcome?.method === "ko");
  const ready = players.filter((p) => p.online).length;
  const left = (t?: number) => (t === undefined ? 0 : Math.max(0, Math.ceil((t - game.now) / 1000)));

  let panel: ReactNode = null;
  if (game.phase === "brief")
    panel = (
      <div className="box-panel">
        <small>Boxkampf · {game.mode === "ai" ? "gegen die KI (" + aiNames[game.options.ai] + ")" : "1 gegen 1"}</small>
        <h1>Ring frei!</h1>
        <div className="box-cards">
          {game.corners.map((c, i) => (
            <div key={c.seat} className="box-card" style={{ "--hue": color(c) } as CSSProperties}>
              <Avatar id={c.character} />
              <strong>{c.name}</strong>
              <span className={c.ready ? "ok" : ""}>{c.ready ? "bereit ✓" : "macht sich bereit …"}</span>
              <small>{i === 0 ? "blaue Ecke" : "rote Ecke"}</small>
            </div>
          ))}
        </div>
        <p>
          {game.options.rounds} {game.options.rounds === 1 ? "Runde" : "Runden"} à {game.options.seconds} s · Handy hochkant:
          oben tippen = Gerade, seitlich wischen = Haken, nach oben = Uppercut. Unten halten = Deckung und Ausweichen.
        </p>
        <button disabled={!online} onClick={() => command("begin")}>
          Los geht’s · startet automatisch in {left(game.until)} s
        </button>
      </div>
    );
  else if (game.phase === "intro")
    panel = (
      <div className="box-banner">
        <strong>Runde {game.round}</strong>
        <span>Boxt!</span>
      </div>
    );
  else if (game.phase === "roundEnd") {
    const card = game.cards[game.cards.length - 1];
    panel = (
      <div className="box-panel small">
        <small>Ende Runde {game.round}</small>
        <h2>{card === -1 || card === undefined ? "Geteilte Runde" : "Runde für " + game.corners[card].name}</h2>
        <Stats game={game} />
        <p>Runde {game.round + 1} in {left(game.until)} s · +15 Leben, Ausdauer voll</p>
      </div>
    );
  } else if (game.phase === "decision")
    panel = (
      <div className="box-banner">
        <strong>Die Punktrichter …</strong>
        <span>{game.cards.map((c) => (c === -1 ? "=" : c === 0 ? "◀" : "▶")).join(" ")}</span>
      </div>
    );
  else if (game.phase === "result" || game.phase === "finished")
    panel = (
      <div className={"box-panel" + (close && game.phase === "result" ? " low" : "")}>
        <small>{game.phase === "finished" ? "Endstand" : "Ergebnis"}</small>
        <h1 aria-live="polite">{verdict(game)}</h1>
        {game.outcome?.winner !== undefined && (
          <div className="box-winner" style={{ "--hue": color(game.corners[game.outcome.winner]) } as CSSProperties}>
            <Avatar id={game.corners[game.outcome.winner].character} />
          </div>
        )}
        <Stats game={game} />
        {game.phase === "finished" && (
          <div className="box-actions">
            <button disabled={!online || ready < 1} onClick={() => start("boxing")}>
              {ready < 1 ? "Ein Spieler benötigt" : ready === 1 ? "Revanche gegen die KI" : "Revanche"}
            </button>
            <button className="return" disabled={!online} onClick={() => start("lobby")}>
              Zur Spielauswahl
            </button>
          </div>
        )}
      </div>
    );

  return (
    <div className={"box-tv " + game.phase + (game.paused ? " paused" : "")}>
      {fallback ? <Fallback game={game} flash={flash} /> : <canvas ref={canvas} className="box-canvas" />}
      {close && !fallback && (
        <div className={"box-tiles n" + owners.length}>
          {owners.map((o) => (
            <div
              key={o}
              className={
                "box-tile" + (game.corners[o].hp < 25 && game.phase === "fight" ? " danger" : "")
              }
            >
              {flash && (flash.corner === o || owners.length === 1) && (
                <div
                  key={flash.n}
                  className={"box-pop " + flash.kind + (flash.corner === o ? " mine" : " theirs")}
                >
                  {flash.text}
                </div>
              )}
              {flash?.corner === o && flash.kind === "hit head" && <div key={"f" + flash.n} className="box-red" />}
            </div>
          ))}
        </div>
      )}
      <div className="box-hud">
        <FighterBar f={game.corners[0]} side="left" />
        <RoundClock game={game} />
        <FighterBar f={game.corners[1]} side="right" />
      </div>
      {panel}
      {game.paused && (
        <div className="box-pause" role="status" aria-live="polite">
          <strong>{pauseText(game, who)}</strong>
          <div className="box-actions">
            {game.paused.reason === "host" && game.paused.resumeIn === undefined && (
              <button disabled={!online} onClick={() => command("resume")}>
                Fortsetzen
              </button>
            )}
            <button className="return" disabled={!online} onClick={() => command("forfeit")}>
              {game.mode === "duel" && game.paused.reason === "offline" && game.paused.seat
                ? "Aufgabe werten"
                : "Kampf abbrechen"}
            </button>
          </div>
        </div>
      )}
      {game.phase !== "finished" && !game.paused && (
        <div className="box-host">
          <button disabled={!online} onClick={() => command("pause")}>
            Pause
          </button>
          {game.phase !== "fight" && game.phase !== "brief" && (
            <button disabled={!online} onClick={() => command("skip")}>
              Weiter
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// 2D-Ersatz ohne WebGL: zwei Figuren mit CSS-Animationen für Schlag, Deckung, Ausweichen und Treffer.
function Fallback({
  game,
  flash,
}: {
  game: BoxingView;
  flash?: { corner: 0 | 1; kind: string; n: number };
}) {
  return (
    <div className="box-fallback" aria-label="Vereinfachte Ringansicht">
      <div className="box-ring2d">
        {game.corners.map((c, i) => {
          const a = c.action;
          const punching = a && game.now < a.end ? " punch-" + a.kind + " " + a.hand : "";
          return (
            <div
              key={c.seat + ":" + (flash?.corner === i ? flash.n : 0)}
              className={
                "box-2d c" +
                i +
                punching +
                (c.guard ? " guard" : "") +
                (c.lean ? (c.lean < 0 ? " lean-l" : " lean-r") : "") +
                (flash?.corner === i && flash.kind.startsWith("hit") ? " hit" : "") +
                (game.outcome?.method === "ko" && game.outcome.winner !== i ? " down" : "")
              }
              style={{ "--hue": color(c) } as CSSProperties}
            >
              <Avatar id={c.character} />
              <span className="glove l" />
              <span className="glove r" />
            </div>
          );
        })}
      </div>
      <p>3D-Ansicht nicht verfügbar – vereinfachte Darstellung.</p>
    </div>
  );
}

// ---------------- Handy ----------------

function useWakeLock() {
  const lock = useRef<WakeLockSentinel | null>(null);
  const wanted = useRef(false);
  const supported = typeof navigator !== "undefined" && "wakeLock" in navigator && window.isSecureContext;
  async function request() {
    wanted.current = true;
    if (!supported) return;
    try {
      lock.current = await navigator.wakeLock.request("screen");
    } catch {
      // z. B. Energiesparmodus: nicht kritisch
    }
  }
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === "visible" && wanted.current) void request();
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      void lock.current?.release().catch(() => {});
    };
  }, []);
  return { request, supported };
}

function BoxingPad({
  game,
  player,
  online,
  send,
}: {
  game: BoxingView;
  player: Player;
  online: boolean;
  send: (move: BoxMove) => void;
}) {
  const wake = useWakeLock();
  const [banner, setBanner] = useState<{ text: string; tone: string; n: number }>();
  const you = game.you;
  const corner = you?.corner;
  useEvents(game, (e) => {
    if (corner === undefined) return;
    const mine = e.corner === corner;
    let text = "",
      tone = "";
    if (e.kind === "hit") [text, tone] = mine ? ["Getroffen!", "bad"] : ["Treffer!", "good"];
    if (e.kind === "block") [text, tone] = mine ? ["Geblockt!", "good"] : ["Abgeblockt", "bad"];
    if (e.kind === "dodge") [text, tone] = mine ? ["Ausgewichen!", "good"] : ["Daneben", "bad"];
    if (e.kind === "gassed" && mine) [text, tone] = ["Ausgepumpt!", "bad"];
    if (text) setBanner((b) => ({ text, tone, n: (b?.n ?? 0) + 1 }));
  });
  const note = (title: string, text: ReactNode) => (
    <div className="box-pad">
      <div className="box-note">
        <h2>{title}</h2>
        {text}
      </div>
    </div>
  );
  if (!you || you.role === "waiting")
    return note("Du bist bei der nächsten Partie dabei.", <p>Schau solange auf den Fernseher.</p>);
  if (you.role === "spectator" || corner === undefined)
    return note(
      "Du schaust zu",
      <p>
        {game.corners[0].name} gegen {game.corners[1].name}. Das Turnier für mehr Boxer folgt.
      </p>,
    );
  const me = game.corners[corner];
  const foe = game.corners[1 - corner];
  const fighting = game.phase === "fight" && !game.paused;
  const left = game.endsAt !== undefined ? game.endsAt - game.now : game.options.seconds * 1000;
  let overlay: ReactNode = null;
  if (game.phase === "brief")
    overlay = (
      <div className="box-note">
        <small>Steuerung · Touch</small>
        <h2>{me.ready ? "Warte auf den Gegner …" : "Bereit machen"}</h2>
        <ul className="box-help">
          <li>
            <strong>Oben tippen</strong> – Gerade (links/rechte Hand)
          </li>
          <li>
            <strong>Seitlich wischen</strong> – Haken · <strong>nach oben</strong> – Uppercut
          </li>
          <li>
            <strong>Oberes Band</strong> Kopf, <strong>unteres Band</strong> Körper
          </li>
          <li>
            <strong>Unten halten</strong> – Deckung, links/rechts ausweichen
          </li>
        </ul>
        {!me.ready && (
          <button
            className="box-ready"
            disabled={!online}
            onClick={() => {
              void wake.request();
              send({ t: "ready" });
            }}
          >
            Bereit!
          </button>
        )}
        {!wake.supported && <small className="box-hint">Tipp: Bildschirmsperre ggf. verlängern.</small>}
      </div>
    );
  else if (game.phase === "intro")
    overlay = <div className="box-note slim"><h2>Runde {game.round} – gleich geht’s los!</h2></div>;
  else if (game.phase === "roundEnd")
    overlay = (
      <div className="box-note slim">
        <h2>Rundenpause</h2>
        <p>
          Treffer {me.stats.landed} · Schaden {me.stats.damage} · Runden {me.rounds}:{foe.rounds}
        </p>
      </div>
    );
  else if (game.phase === "decision")
    overlay = <div className="box-note slim"><h2>Die Punktrichter entscheiden …</h2></div>;
  else if (game.phase === "result" || game.phase === "finished") {
    const w = game.outcome?.winner;
    overlay = (
      <div className={"box-note " + (w === corner ? "good" : w === undefined ? "" : "bad")}>
        <h2>{w === undefined ? (game.outcome?.method === "aborted" ? "Abgebrochen" : "Unentschieden") : w === corner ? "Gewonnen!" : "Verloren"}</h2>
        <p>{verdict(game)}</p>
        <p>
          Schläge {me.stats.thrown} · Treffer {me.stats.landed} · Schaden {me.stats.damage}
        </p>
        {game.phase === "finished" && <p>Warte auf den Gastgeber.</p>}
      </div>
    );
  }
  return (
    <div
      className={"box-pad" + (me.tired ? " tired" : "")}
      style={{ "--hue": color(me) } as CSSProperties}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="box-padbar">
        <div className="who">
          <Avatar id={player.character} />
          <strong>{player.name}</strong>
        </div>
        <div className="meters">
          <div className="box-hp" aria-label={"Leben " + me.hp}>
            <span className="trail" style={{ width: me.hp + "%" }} />
            <span className="fill" style={{ width: me.hp + "%", background: me.hp > 50 ? "#3bd67d" : me.hp > 25 ? "#ffcd3c" : "#ff4b5c" }} />
          </div>
          <div className="box-stamina" aria-label={"Ausdauer " + me.stamina}>
            <span style={{ width: me.stamina + "%" }} />
          </div>
        </div>
        <div className="time">
          <small>
            R{game.round}/{game.options.rounds}
          </small>
          <strong className={fighting && left <= 10000 ? "urgent" : ""}>{clock(left)}</strong>
        </div>
      </div>
      <div className="box-status" aria-live="polite">
        {banner && (
          <span key={banner.n} className={"box-flash " + banner.tone}>
            {banner.text}
          </span>
        )}
        {!banner &&
          (me.stun > game.now ? (
            <span className="box-flash bad">Benommen …</span>
          ) : (
            <span className="box-vs">gegen {foe.name} · Leben {foe.hp}</span>
          ))}
      </div>
      <TouchPad send={send} enabled={online && fighting} guard={me.guard} lean={me.lean} />
      {overlay && <div className="box-overlay">{overlay}</div>}
      {game.paused && (
        <div className="box-overlay">
          <div className="box-note slim">
            <h2>Pause</h2>
            <p>
              {pauseText(game, (seat) => (seat === player.seat ? "Du" : seat === foe.seat ? foe.name : "Jemand"))}
            </p>
          </div>
        </div>
      )}
      <div className="box-rotate">Bitte Handy hochkant halten</div>
    </div>
  );
}
