import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { SwAction, SwView } from "../../shared/stopwatch.ts";
import { useClock } from "../pinpoint/clock.ts";
import { Lost } from "../show/parts.tsx";
import { StopwatchPad } from "./Pad.tsx";
import { StopwatchScreen } from "./Screen.tsx";
import { unlock, useStopwatchSound } from "./sound.ts";
import "./stopwatch.css";

// Blinde Stoppuhr: Weiche zwischen Fernseher und Handy.
export function StopwatchGame({
  game,
  view,
  socket,
  online,
}: {
  game: SwView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const busy = game.phase === "countdown" || game.phase === "run";
  const clock = useClock(socket, game.id, online, busy, "stopwatchSync");
  if (game.role === "tv" && game.clock?.now !== undefined) clock.seed(game.clock.now);
  useStopwatchSound(game, online, clock);
  const send = (action: SwAction) => {
    if (online) socket.emit("stopwatch", game.id, game.step, action);
  };
  if (view.role === "player" && game.role === "pad")
    return (
      <div className={"show stopwatch show-pad on-" + game.phase} onContextMenu={(e) => e.preventDefault()}>
        <StopwatchPad game={game} player={view.player} online={online} clock={clock} send={send} />
        {!online && <Lost />}
      </div>
    );
  if (view.role !== "host" || game.role !== "tv") return null;
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={"show stopwatch show-tv on-" + game.phase} onClick={unlock}>
      <StopwatchScreen
        game={game}
        players={view.players}
        online={online}
        clock={clock}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "stopwatch")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
