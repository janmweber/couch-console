import { output } from "./settings.ts";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Socket } from "socket.io-client";
import type { View, ClientEvents, ServerEvents } from "../shared/protocol.ts";
import { loadPack, loadSounds, play } from "./platformer/pack.ts";
import { type PlatformerView, type Runner } from "../shared/platformer.ts";
import { Avatar } from "./Character.tsx";
import { colors } from "./duel/Booths.tsx";
import { Controls } from "./platformer/Controls.tsx";
import { paint, Motion } from "./platformer/scene.ts";
import "./platformer/style.css";

type Props = {
  game: PlatformerView;
  view: View;
  available: boolean;
  socket: Socket<ServerEvents, ClientEvents>;
};

function status(game: PlatformerView, available: boolean) {
  if (!available) return "Verbindung unterbrochen";
  if (game.phase === "finished") return game.lives ? "Ziel erreicht!" : "Game over";
  if (game.paused) return "Pause · Warte auf Verbindung";
  if (game.phase === "retry") return "Neuer Versuch …";
  if (game.phase === "clear") return "Geschafft!";
  if (game.phase === "brief") return "Super Mario Bros.";
  return "";
}

export function PlatformerGame(props: Props) {
  const { view, game } = props;
  const color = colors[game.seat - 1];
  return (
    <div className="sw" style={{ "--seat": color } as CSSProperties}
      onContextMenu={e => e.preventDefault()}>
      {view.role === "host"
        ? <Screen {...props} color={color} />
        : view.player.seat !== game.seat
          ? <p>Du bist bei der nächsten Partie dabei.</p>
          : <Pad {...props} />}
    </div>
  );
}

function Pad({ game, socket, view, available }: Props) {
  const [portrait, setPortrait] = useState(() => matchMedia("(orientation: portrait)").matches);
  useEffect(() => {
    const query = matchMedia("(orientation: portrait)");
    const change = () => setPortrait(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  if (view.role !== "player") return null;
  const active = available && !game.paused && game.phase === "running";
  return (
    <div className="sw-pad">
      <div className="sw-bar">
        <span><Avatar id={view.player.character} /> {game.seat} · {view.player.name}</span>
        <span>♥ {game.lives}</span>
      </div>
      {portrait || !active ? (
        <div aria-live="polite">
          <h1>{portrait && available ? "Handy quer halten" : status(game, available)}</h1>
          {game.phase === "brief" && <p>B Sprint · A Sprung · ↑ Zeituhr (+30 s)</p>}
          {portrait && game.paused && <p>{status(game, available)}</p>}
        </div>
      ) : (
        <Controls key={game.attemptId} send={mask => {
          if (socket.connected) socket.emit("platformerInput", game.id, game.attemptId, mask);
        }} />
      )}
    </div>
  );
}

type Frame = { at: number; tick: number; body: Runner };

function Landscape({ game, color, name }: { game: PlatformerView; color: string; name: string }) {
  const latest = useRef(game);
  useLayoutEffect(() => { latest.current = game; }, [game]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<Frame[]>([]);
  useLayoutEffect(() => {
    if (!game.runner) return;
    if (game.paused || game.phase !== "running") frames.current = [];
    frames.current.push({ at: performance.now(), tick: game.tick, body: game.runner });
    if (frames.current.length > 10) frames.current.shift();
  }, [game]);

  useEffect(() => {
    void loadPack();
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    c.imageSmoothingEnabled = false;
    function resize() {
      const ratio = Math.min(innerWidth / el.width, innerHeight / el.height);
      el.style.width = el.width * (ratio < 1 ? ratio : Math.floor(ratio)) + "px";
    }
    resize();
    window.addEventListener("resize", resize);
    const motion = new Motion();
    let id = 0, facing = 1;
    function draw() {
      const t = performance.now() - 80;
      const queue = frames.current;
      while (queue.length > 1 && queue[1].at <= t) queue.shift();
      const [a, b] = queue;
      if (a) {
        const f = b ? Math.max(0, (t - a.at) / (b.at - a.at)) : 0;
        const body = { ...a.body };
        if (b) {
          body.x += (b.body.x - body.x) * f;
          body.y += (b.body.y - body.y) * f;
        }
        facing = Math.sign(body.vx) || facing;
        paint(c, body, a.tick + (b ? (b.tick - a.tick) * f : 0), color, facing, latest.current, name, motion);
      }
      id = requestAnimationFrame(draw);
    }
    draw();
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", resize);
    };
  }, [color, name]);
  return <canvas ref={canvas} width="256" height="240" aria-label="Windwiese, Welt 1-1" />;
}

function chime(audio: AudioContext, id: "jump" | "fall" | "goal", notes: number[]) {
  if (play(audio, id)) return;
  notes.forEach((frequency, index) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + 0.075 * index;
    osc.type = "square";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.035, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    osc.connect(gain).connect(output(audio));
    osc.start(start);
    osc.stop(start + 0.13);
  });
}

function Screen({ game, color, view, available, socket }: Props & { color: string }) {
  const audio = useRef<AudioContext | null>(null);
  const previous = useRef(game);
  useEffect(() => () => { void audio.current?.close(); }, []);
  useEffect(() => {
    const old = previous.current;
    previous.current = game;
    if (!audio.current || !available || game.paused || old.paused) return;
    if (game.lives < old.lives) chime(audio.current, "fall", [330, 247, 165, 82]);
    else if (game.phase === "clear" && old.phase !== "clear")
      chime(audio.current, "goal", [392, 494, 587, 784, 988]);
    else if (game.jumps > old.jumps) chime(audio.current, "jump", [440, 660]);
  }, [game, available]);

  if (view.role !== "host") return null;
  const brief = game.phase === "brief";
  const done = game.phase === "finished";
  const label = status(game, available);
  const solo = view.players.filter(p => p.online).length === 1;
  return (
    <div className="sw-tv">
      <Landscape key={game.attemptId} game={game} color={color} name={view.players[game.seat - 1].name} />
      {label && (
        <div className="sw-panel" aria-live="polite">
          <small>WINDWIESE　/　{game.level}</small>
          <h1>{label}</h1>
          {brief && <p>Erreiche die Fahne! B für Tempo, A für Höhe. Mit ↑ die Zeituhr abwerfen und für 30 Extrasekunden auffangen.</p>}
          {done && <p>{game.time.toFixed(1).replace(".", ",")} s · {game.attempt}. Versuch · {game.lives} Leben</p>}
          {done && !solo && <p>Für die Revanche muss genau eine Person online sein.</p>}
          {(brief || done) && (
            <div className="sw-buttons">
              <button disabled={!available || (brief ? game.paused : !solo)}
                onClick={() => {
                  if (done) return socket.emit("start", game.id, "platformer");
                  try {
                    const ctx = audio.current ??= new AudioContext();
                    void loadSounds(ctx);
                    void ctx.resume().catch(() => {});
                  } catch { /* Auch ohne Web Audio spielbar. */ }
                  socket.emit("platformer", game.id, "begin");
                }}>
                {brief ? "Loslaufen" : "Revanche"}
              </button>
              <button disabled={!available} onClick={() => done
                ? socket.emit("start", game.id, "lobby")
                : socket.emit("platformer", game.id, "back")}>
                Spielauswahl
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
