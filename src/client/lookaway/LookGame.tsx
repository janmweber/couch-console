import { useMemo } from "react";
import type { Socket } from "socket.io-client";
import type { LookAction, LookView } from "../../shared/lookaway.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { unlock, useShowSound } from "../show/sound.ts";
import { LookPad } from "./Pad.tsx";
import { LookScreen } from "./Screen.tsx";
import { lookCues } from "./cues.ts";
import { lookSounds } from "./sound.ts";
import { useBeat } from "./timeline.ts";
import "./lookaway.css";

// Look Away: Weiche zwischen Fernseher und Handy.
export function LookGame({
  game,
  view,
  socket,
  online,
}: {
  game: LookView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const { beat, time } = useBeat(game, online);
  const moment = useMemo(() => ({ game, beat }), [game, beat]);
  useShowSound(moment, view.role === "host", online, lookCues, lookSounds); // Handys bleiben stumm
  const send = (action: LookAction) => {
    if (online) socket.emit("lookaway", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className={"show lookaway show-pad on-" + game.phase} onContextMenu={(e) => e.preventDefault()}>
        <LookPad game={game} beat={beat} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={"show lookaway show-tv on-" + game.phase} onClick={unlock}>
      <LookScreen
        game={game}
        beat={beat}
        time={time}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "lookaway")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
