// Bowser's Big Blast: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import type { BlastAction, BlastView } from "../../shared/blast.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { BlastPad } from "./Pad.tsx";
import { BlastScreen } from "./Screen.tsx";
import { unlock, useBlastSound } from "./sound.ts";
import { useClock } from "./time.ts";
import "./blast.css";

export function BlastGame({
  game,
  view,
  socket,
  online,
}: {
  game: BlastView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const clock = useClock(game, online);
  useBlastSound(game, clock, view.role === "host", online);
  const send = (action: BlastAction) => {
    if (online) socket.emit("blast", game.id, game.step, action);
  };
  if (view.role === "player") {
    // Der eigene Druck färbt das ganze Handy: Zischen, Glück oder Knall.
    const own = !!game.me && game.turn === view.player.seat;
    const mood = own && (game.phase === "suspense" || game.phase === "safe" || game.phase === "explode") ? game.phase : undefined;
    return (
      <div className="show blast show-pad" data-mood={mood} onContextMenu={(e) => e.preventDefault()}>
        <BlastPad game={game} player={view.player} online={online} clock={clock} send={send} />
        {!online && <Lost />}
      </div>
    );
  }
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className="show blast show-tv" onClick={unlock}>
      <BlastScreen
        game={game}
        players={view.players}
        online={online}
        clock={clock}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "blast")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
