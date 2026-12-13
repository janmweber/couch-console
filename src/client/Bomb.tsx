import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Socket } from "socket.io-client";
import {
  maxStrikes,
  moduleNames,
  ruleText,
  stageCount,
  type BombMove,
  type BombView,
} from "../shared/bomb.ts";
import type {
  ClientEvents,
  Player,
  ServerEvents,
  View,
} from "../shared/protocol.ts";
import { Avatar } from "./Character.tsx";
import { colors } from "./duel/Booths.tsx";
import { BadgeCard } from "./bomb/Badge.tsx";
import { Device, Digits } from "./bomb/Device.tsx";
import { Code, Hold, Switches, Wires } from "./bomb/Modules.tsx";
import { boom, sounds, unlock } from "./bomb/sound.ts";
import "./bomb/bomb.css";

type Props = {
  game: BombView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};

// Reagiert nur auf neue Ereignisse, nicht auf den Stand beim Neuladen.
function useFresh(key: unknown, run: () => void | (() => void)) {
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    return run();
  }, [key]);
}
function useFlash(game: BombView, seat?: number) {
  const [effect, setEffect] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useFresh(game.flash?.n, () => {
    const flash = game.flash;
    if (!flash || (seat !== undefined && flash.seat !== seat)) return;
    setEffect(flash.kind === "strike" ? " hit" : " good");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setEffect(""), 700);
  });
  return effect;
}
function Lamps({ strikes }: { strikes: number }) {
  return (
    <span className="lamps" aria-label={strikes + " von " + maxStrikes + " Fehlern"}>
      {Array.from({ length: maxStrikes }, (_, i) => (
        <span key={i} className={i < strikes ? "lit" : ""} />
      ))}
    </span>
  );
}
function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => {
        const a = (i * 137.5 * Math.PI) / 180;
        const r = 30 + ((i * 53) % 45);
        return (
          <span
            key={i}
            style={
              {
                "--x": Math.cos(a) * r + "vw",
                "--y": Math.sin(a) * r * 0.8 + "vh",
                "--r": i * 47 + "deg",
                "--c": colors[i % colors.length],
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
function describe(move: BombMove) {
  if (move.kind === "cut") return "Kabel " + (move.wire + 1) + " von oben";
  if (move.kind === "switches")
    return "Schalter " + move.up.map((u) => (u ? "↑" : "↓")).join(" ");
  if (move.kind === "code") return "Code " + move.digits.join(" ");
  return "";
}
function headline(game: BombView) {
  if (game.paused) return "Pause";
  switch (game.phase) {
    case "intro":
      return "Zünder " + game.stage + " wird scharf …";
    case "armed":
      return "Entschärft die Bombe!";
    case "cleared":
      return "Zünder " + game.stage + " entschärft!";
    case "finale":
      return "Alle Daumen drauf!";
    case "finished":
      return game.outcome === "defused" ? "Entschärft!" : "BUMM!";
  }
}
function stars(game: BombView) {
  return "★".repeat(maxStrikes - game.strikes) + "☆".repeat(game.strikes);
}

export function BombGame({ game, view, socket, online }: Props) {
  return (
    <div className="bomb">
      {view.role === "host" ? (
        <BombScreen
          game={game}
          players={view.players}
          online={online}
          start={(kind) => {
            unlock();
            socket.emit("start", game.id, kind, undefined, game.hard);
          }}
        />
      ) : (
        <BombPad
          game={game}
          player={view.player}
          online={online}
          send={(move) => socket.emit("defuse", game.id, game.stage, move)}
        />
      )}
      {!online && <div className="bomb-lost">Verbindung unterbrochen</div>}
    </div>
  );
}

function BombScreen({
  game,
  players,
  online,
  start,
}: {
  game: BombView;
  players: Player[];
  online: boolean;
  start: (kind: "bomb" | "lobby") => void;
}) {
  const effect = useFlash(game);
  const { phase, team } = game;
  const running = (phase === "armed" || phase === "finale") && !game.paused;
  const name = (seat: number) => team.find((m) => m.seat === seat)?.name ?? "?";
  const hue = (seat: number) =>
    ({ "--hue": colors[team.findIndex((m) => m.seat === seat)] }) as CSSProperties;
  const ready = players.filter((p) => p.online).length;
  useFresh(running ? game.seconds : undefined, () => {
    if (running) sounds.tick(game.seconds <= 10);
  });
  useFresh(game.flash?.n, () => {
    if (game.flash) sounds[game.flash.kind]();
  });
  useFresh(phase, () => {
    if (phase === "cleared") sounds.cleared();
    if (phase === "finished") {
      if (game.outcome === "defused") sounds.defused();
      else boom();
    }
  });
  let panel;
  if (phase === "finished")
    panel = (
      <>
        <h2>
          {game.outcome === "defused" ? "Geschafft" : "Konfettialarm"}
          <span>{game.hard ? "Merkmale" : "Namen"}</span>
        </h2>
        {game.outcome === "defused" ? (
          <div className="verdict">
            <strong aria-label={maxStrikes - game.strikes + " Sterne"}>{stars(game)}</strong>
            <p>
              Restzeit {game.seconds} s · {game.strikes} Fehler
            </p>
          </div>
        ) : (
          <>
            <p>
              {game.strikes >= maxStrikes
                ? "Drei Fehler. Die Bombe ist explodiert."
                : "Die Zeit ist abgelaufen."}{" "}
              {game.solutions?.length ? "So wäre es richtig gewesen:" : ""}
            </p>
            <ol
              className={
                "rule-list solutions" +
                ((game.solutions?.length ?? 0) > 4 ? " many" : "")
              }
            >
              {game.solutions?.map((s) => (
                <li key={s.seat} style={hue(s.seat)}>
                  <Avatar id={players[s.seat - 1]?.character ?? 0} />
                  <p>
                    <strong>{name(s.seat)}</strong> {describe(s.move)}
                  </p>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="actions">
          <button disabled={!online || ready < 2} onClick={() => start("bomb")}>
            {ready < 2 ? "Zwei Spieler benötigt" : "Neue Bombe · " + ready + " Spieler"}
          </button>
          <button className="return" disabled={!online} onClick={() => start("lobby")}>
            Zur Spielauswahl
          </button>
        </div>
      </>
    );
  else if (phase === "finale")
    panel = (
      <>
        <h2>Finale</h2>
        <p className="tip">Alle gleichzeitig zwei Sekunden halten. Zählt laut: 3, 2, 1!</p>
        <ol className={"rule-list" + (team.length > 5 ? " many" : "")}>
          {team.map((m) => (
            <li key={m.seat} style={hue(m.seat)}>
              <Avatar id={players[m.seat - 1]?.character ?? 0} />
              <p>
                <strong>{m.name}</strong>
              </p>
              <span className={"state" + (m.holding ? " ok" : "")}>
                {!players[m.seat - 1]?.online ? "Offline" : m.holding ? "hält ✓" : "…"}
              </span>
            </li>
          ))}
        </ol>
        <div className="progress" style={{ "--p": game.hold } as CSSProperties}>
          <span />
        </div>
      </>
    );
  else
    panel = (
      <>
        <h2>
          Entschärfungsregeln
          <span>
            Zünder {game.stage} / {stageCount}
          </span>
        </h2>
        <ol
          className={
            "rule-list" + (team.length > 5 ? " many" : team.length < 5 ? " few" : "")
          }
        >
          {game.rules?.map(({ seat, rule }) => {
            const m = team.find((t) => t.seat === seat)!;
            const offline = !players[seat - 1]?.online;
            return (
              <li key={seat} style={hue(seat)} className={m.solved || m.bypassed ? "done" : ""}>
                <Avatar id={players[seat - 1]?.character ?? 0} />
                <p>
                  <strong>
                    {m.name} · {moduleNames[rule.module]}
                  </strong>
                  {ruleText(rule, name)}
                </p>
                <span className={"state" + (m.solved ? " ok" : m.bypassed || offline ? " off" : "")}>
                  {m.solved ? "✓" : m.bypassed ? "überbrückt" : offline ? "Offline" : "…"}
                </span>
              </li>
            );
          })}
        </ol>
        {!!game.open?.length && (
          <div className="open-badges">
            {game.open.map((o) => (
              <BadgeCard key={o.seat} badge={o.badge} title={"Plakette von " + name(o.seat)} />
            ))}
          </div>
        )}
        <p className="tip">
          {game.hard && game.stage > 1
            ? "„vom Herz“ = Plakette mit Herz, „von der 5“ = Plakette mit der 5. Ruft laut!"
            : "Lest eure Zeile vor und fragt nach den Plaketten auf den Handys!"}
        </p>
      </>
    );
  return (
    <div className={"bomb-tv " + phase + " " + (game.outcome ?? "") + effect}>
      <section className="device">
        <div className="pips" aria-label={"Zünder " + game.stage + " von " + stageCount}>
          {Array.from({ length: stageCount }, (_, i) => (
            <span
              key={i}
              className={
                i + 1 < game.stage || (i + 1 === game.stage && (phase === "cleared" || game.outcome === "defused" || phase === "finale"))
                  ? "done"
                  : i + 1 === game.stage
                    ? "now"
                    : ""
              }
            />
          ))}
        </div>
        <Device game={game} />
        <div className="display">
          <Digits
            text={String(Math.min(99, game.seconds)).padStart(2, "0")}
            label={game.seconds + " Sekunden"}
          />
          <Lamps strikes={game.strikes} />
        </div>
        <h1 aria-live="polite">{headline(game)}</h1>
      </section>
      <section className="rules">{panel}</section>
      {phase === "finished" && <Confetti />}
    </div>
  );
}

function BombPad({
  game,
  player,
  online,
  send,
}: {
  game: BombView;
  player: Player;
  online: boolean;
  send: (move: BombMove) => void;
}) {
  const [pending, setPending] = useState(false);
  const effect = useFlash(game, player.seat);
  useEffect(() => setPending(false), [game]);
  useFresh(game.flash?.n, () => {
    if (game.flash?.seat === player.seat)
      navigator.vibrate?.(game.flash.kind === "strike" ? [70, 50, 70] : 40);
  });
  const index = game.team.findIndex((m) => m.seat === player.seat);
  const me = game.team[index];
  const style = { "--hue": colors[index] ?? "#ffbc22" } as CSSProperties;
  if (!me || !game.module || !game.badge)
    return (
      <div className="bomb-pad" style={style}>
        <div className="pad-note">
          <h2>Du bist bei der nächsten Partie dabei.</h2>
          <p>Schau solange auf den Fernseher und feuere die anderen an.</p>
        </div>
      </div>
    );
  const { phase, module } = game;
  const locked =
    !online || pending || game.paused || phase !== "armed" || me.solved || me.bypassed;
  const commit = (move: BombMove) => {
    setPending(true);
    send(move);
  };
  let body;
  if (phase === "finished")
    body = (
      <div className="pad-note">
        <h2>{game.outcome === "defused" ? "Entschärft! " + stars(game) : "BUMM!"}</h2>
        <p>Warte auf den Gastgeber.</p>
      </div>
    );
  else if (phase === "finale")
    body = (
      <div className="module finale">
        <p>Alle gleichzeitig halten!</p>
        <Hold
          holding={me.holding}
          locked={!online || game.paused}
          hold={(down) => send({ kind: "hold", down })}
        />
        <div className="progress" style={{ "--p": game.hold } as CSSProperties}>
          <span />
        </div>
      </div>
    );
  else if (me.bypassed)
    body = (
      <div className="pad-note">
        <h2>Überbrückt</h2>
        <p>Deine Plakette steht jetzt am Fernseher.</p>
      </div>
    );
  else if (me.solved || phase === "cleared")
    body = (
      <div className="pad-note good">
        <h2>✓ Entschärft!</h2>
        <p>{phase === "cleared" ? "Gleich kommt der nächste Zünder." : "Hilf den anderen mit deiner Plakette."}</p>
      </div>
    );
  else
    body = (
      <>
        <small className="module-title">Dein Modul · {moduleNames[module.kind]}</small>
        {module.kind === "wires" ? (
          <Wires key={game.stage} module={module} locked={locked} commit={commit} />
        ) : module.kind === "switches" ? (
          <Switches key={game.stage} module={module} locked={locked} commit={commit} />
        ) : (
          <Code key={game.stage} module={module} locked={locked} commit={commit} />
        )}
        {phase === "intro" && <div className="veil">Gleich scharf – schau auf den Fernseher!</div>}
      </>
    );
  return (
    <div className={"bomb-pad" + effect} style={style}>
      <div className="pad-bar">
        <strong>{player.name}</strong>
        <span>
          Zünder {game.stage}/{stageCount}
        </span>
        <span className={"clock" + (game.seconds <= 10 && phase !== "finished" ? " urgent" : "")}>
          {game.seconds} s
        </span>
        <Lamps strikes={game.strikes} />
      </div>
      <div className="module-area">{body}</div>
      {phase !== "finished" && phase !== "finale" && <BadgeCard badge={game.badge} />}
      {game.paused && <div className="bomb-lost">Bildschirm getrennt – Pause</div>}
    </div>
  );
}
