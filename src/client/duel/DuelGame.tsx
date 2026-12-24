import type { Socket } from "socket.io-client";
import type { ClientEvents, DuelState, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { unlock, useShowSound } from "../show/sound.ts";
import { DuelPad } from "./Pad.tsx";
import { DuelScreen } from "./Screen.tsx";
import { duelCues } from "./cues.ts";
import { duelSounds } from "./sound.ts";
import "./duel.css";

// Einstieg für das Reaktionsduell: Fernseher oder Handy.
export function DuelGame({
  game,
  view,
  socket,
  online,
}: {
  game: DuelState;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  useShowSound(game, view.role === "host", online, duelCues, duelSounds);
  const root = "show duel on-" + game.phase;
  if (view.role === "player")
    return (
      <div className={root + " show-pad"} onContextMenu={(e) => e.preventDefault()}>
        <DuelPad
          game={game}
          player={view.player}
          online={online}
          press={() => online && socket.volatile.emit("press", game.id, game.round)}
        />
        {!online && <Lost />}
      </div>
    );
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={root + " show-tv"} onClick={unlock}>
      <DuelScreen
        game={game}
        players={view.players}
        online={online}
        back={() => online && socket.emit("leave", game.id)}
        begin={() => online && socket.emit("duel", game.id, { type: "begin" })}
        again={() => online && socket.emit("start", game.id, "duel")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
