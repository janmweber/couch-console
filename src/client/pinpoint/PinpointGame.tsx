import type { Socket } from "socket.io-client";
import type { PinAction, PinView } from "../../shared/pinpoint.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { useClock } from "./clock.ts";
import { PinpointPad } from "./Pad.tsx";
import { PinpointScreen } from "./Screen.tsx";
import { unlock, usePinSound } from "./sound.ts";
import "./pinpoint.css";

// Punktlandung: Weiche zwischen Fernseher und Handy.
export function PinpointGame({
  game,
  view,
  socket,
  online,
}: {
  game: PinView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const clock = useClock(socket, game.id, online, game.phase === "intro" || game.phase === "play");
  if (game.role === "tv" && game.clock) clock.seed(game.clock.now);
  usePinSound(game, online);
  const send = (action: PinAction) => {
    if (online) socket.emit("pinpoint", game.id, game.step, action);
  };
  if (view.role === "player" && game.role === "pad")
    return (
      <div className={"show pinpoint show-pad on-" + game.phase} data-kind={game.discipline} onContextMenu={(e) => e.preventDefault()}>
        <PinpointPad game={game} player={view.player} online={online} clock={clock} send={send} />
        {!online && <Lost />}
      </div>
    );
  if (view.role !== "host" || game.role !== "tv") return null;
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={"show pinpoint show-tv on-" + game.phase} onClick={unlock}>
      <PinpointScreen
        game={game}
        players={view.players}
        online={online}
        clock={clock}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "pinpoint")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
