import { useEffect, useRef, useState } from "react";
import type { BeatKind, TavernView } from "../../shared/tavern/types.ts";
import { Hud } from "./Hud.tsx";
import { gestured } from "../settings.ts";
import { sounds, unlock } from "./sound.ts";
import { useFresh } from "./util.ts";

export type SceneInput = { game: TavernView; at: number };

// TV: 3D-Szene per dynamischem Import, HUD darüber, flacher Fallback ohne WebGL.
export function TavernScreen({
  game,
  online,
  rematch,
  lobby,
  forfeit,
}: {
  game: TavernView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
  forfeit: (seat: number) => void;
}) {
  const [mode, setMode] = useState<"loading" | "ready" | "fallback">("loading");
  const canvas = useRef<HTMLCanvasElement>(null);
  const plates = useRef(new Map<number, HTMLDivElement>());
  const input = useRef<SceneInput>({ game, at: performance.now() });
  if (input.current.game !== game) input.current = { game, at: performance.now() };

  useEffect(() => {
    if (gestured()) unlock();
  }, []);

  useEffect(() => {
    let stopped = false;
    let dispose: (() => void) | undefined;
    const el = canvas.current!;
    function fallback() {
      dispose?.();
      dispose = undefined;
      setMode("fallback");
    }
    el.addEventListener("webglcontextlost", fallback);
    import("./scene/Scene.ts")
      .then(({ mount }) => {
        if (stopped) return;
        dispose = mount(el, () => input.current, plates.current);
        setMode("ready");
      })
      .catch((e) => {
        if (!stopped) {
          console.warn("3D-Kneipe nicht verfügbar", e);
          fallback();
        }
      });
    return () => {
      stopped = true;
      el.removeEventListener("webglcontextlost", fallback);
      dispose?.();
    };
  }, []);

  // Klänge folgen den Beats des Servers.
  useFresh(game.beat?.n, () => {
    const beat = game.beat;
    if (!beat) return;
    const reveal = game.deck?.reveal;
    const dice = game.dice?.reveal;
    const map: Record<BeatKind, () => void> = {
      deal: () => sounds.rustle(8),
      play: () => sounds.rustle(game.deck?.last?.count ?? 2),
      accuse: () => sounds.accuse(),
      flip: () => {
        const n = game.poker ? (game.poker.showdown?.hands?.length ?? 1) * 2 : (reveal?.count ?? 1);
        for (let i = 0; i < n; i++) setTimeout(sounds.flip, i * (game.poker ? 400 : 600));
      },
      verdict: () => {
        if (game.poker) return sounds.truth();
        if (dice) {
          const ok = dice.call === "spotOn" ? dice.result === dice.bid.count : (dice.result ?? 0) >= dice.bid.count;
          return ok ? sounds.truth() : sounds.lie();
        }
        return reveal?.effect || reveal?.truthful ? sounds.truth() : sounds.lie();
      },
      devil: () => sounds.devil(),
      chaos: () => sounds.chaos(),
      aim: () => sounds.cock(),
      spin: () => sounds.spin(beat.ms),
      suspense: () => sounds.heartbeat(1.4),
      click: () => sounds.click(),
      bang: () => sounds.bang(),
      roll: () => sounds.roll(beat.ms),
      bid: () => sounds.knock(),
      lift: () => sounds.lift(),
      count: () => dice?.counted && sounds.tick(dice.counted),
      drink: () => sounds.drink(beat.ms),
      survive: () => sounds.survive(),
      poisoned: () => sounds.poisoned(),
      bet: () => sounds.knock(),
      board: () => {
        const n = game.poker?.board.length === 3 ? 3 : 1;
        for (let i = 0; i < n; i++) setTimeout(sounds.flip, i * 250);
      },
      fold: () => (game.poker?.last?.move === "coward" ? sounds.lie() : sounds.accuse()),
      load: () => {
        const n = game.poker?.shots?.find((s) => s.result === undefined)?.bullets ?? 1;
        for (let i = 0; i < n; i++) setTimeout(() => sounds.tick(i + 1), 200 + i * 250);
        setTimeout(sounds.cock, 200 + n * 250);
      },
      take: () => sounds.rustle(10),
      set: () => sounds.truth(),
      roundEnd: () => {},
      victory: () => sounds.bell(),
    };
    map[beat.kind]();
  });
  // Herzschlag, solange jemand den Revolver hält – schneller mit jedem bisherigen Abzug.
  // Kugelpoker: je mehr Kugeln in der Trommel, desto schneller.
  const pulls = game.poker
    ? game.poker.bet - 1
    : Math.max(0, ...game.actors.map((a) => game.seats.find((s) => s.seat === a)?.pulls ?? 0));
  useEffect(() => {
    if ((game.phase !== "trigger" && game.phase !== "aim") || game.paused) return;
    const ms = 1100 - pulls * 120;
    sounds.heartbeat(1 + pulls * 0.15);
    const id = setInterval(() => sounds.heartbeat(1 + pulls * 0.15), ms);
    return () => clearInterval(id);
  }, [game.phase, game.turn, game.paused]);

  return (
    <div className={"tv-stage" + (mode === "ready" ? " live" : "")}>
      {mode !== "fallback" && <canvas className="bar-canvas" ref={canvas} aria-label="3D-Kneipe mit rundem Tisch und Gästen" />}
      {mode === "loading" && <p className="loading">Die Lampe flackert an …</p>}
      <Hud
        game={game}
        plates={plates}
        flat={mode !== "ready"}
        online={online}
        rematch={rematch}
        lobby={lobby}
        forfeit={forfeit}
      />
    </div>
  );
}
