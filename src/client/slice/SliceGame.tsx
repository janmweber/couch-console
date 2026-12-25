// Perfect Slice: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { SliceAction, SliceView } from "../../shared/slice.ts";
import { Lost } from "../show/parts.tsx";
import { Atelier } from "./Atelier.tsx";
import { SlicePad } from "./Pad.tsx";
import { SliceScreen } from "./Screen.tsx";
import { unlock, useSliceSound } from "./sound.ts";
import "./slice.css";

export function SliceGame({
  game,
  view,
  socket,
  online,
}: {
  game: SliceView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  useSliceSound(game, view.role === "host", online);
  const send = (action: SliceAction) => {
    if (online) socket.emit("slice", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className={"show slice show-pad on-" + game.phase} onContextMenu={(e) => e.preventDefault()}>
        <SlicePad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={"show slice show-tv on-" + game.phase} onClick={unlock}>
      <Atelier />
      <SliceScreen
        game={game}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "slice")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
