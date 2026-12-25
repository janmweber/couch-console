import type { Socket } from "socket.io-client";
import type { FlagsAction, FlagsView } from "../../shared/flags.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { FlagsPad } from "./Pad.tsx";
import { FlagsScreen } from "./Screen.tsx";
import { unlock, useFlagsSound } from "./sound.ts";
import "./flags.css";

// Shy Guy Says: Weiche zwischen Fernseher und Handy.
export function FlagsGame({
  game,
  view,
  socket,
  online,
}: {
  game: FlagsView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  useFlagsSound(game, online);
  const send = (action: FlagsAction) => {
    if (online) socket.emit("flags", game.id, game.step, action);
  };
  if (view.role === "player" && game.role === "pad")
    return (
      <div className={"show flags show-pad on-" + game.phase} onContextMenu={(e) => e.preventDefault()}>
        <FlagsPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  if (view.role !== "host" || game.role !== "tv") return null;
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={"show flags show-tv on-" + game.phase} onClick={unlock}>
      <FlagsScreen
        game={game}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "flags")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
