import type { Socket } from "socket.io-client";
import type { CasinoAction, CasinoView } from "../../shared/casino/types.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { clock } from "./clock.ts";
import { CasinoPad } from "./Pad.tsx";
import { unlock } from "./sound.ts";
import { CasinoTv } from "./Tv.tsx";
import "./casino.css";

// Einstieg ins Sofa-Casino, am Fernseher oder am Handy.
export function CasinoGame({
  game,
  view,
  socket,
  online,
}: {
  game: CasinoView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const { paused } = game;
  clock.hold(!online || !!paused); // vor den Kindern, damit alle Anzeigen dieselbe stehende Zeit lesen
  const active = online && paused !== "tv"; // ohne Fernseher nimmt der Server nichts an
  const send = (action: CasinoAction) => {
    if (active) socket.emit("casino", game.id, game.step, action);
  };
  const host = view.role === "host";
  return (
    <div
      className={"casino " + (host ? "cs-tv" : "cs-pad")}
      data-paused={!online || !!paused || undefined}
      onClick={host ? unlock : undefined} // jeder Klick am TV ist die Geste, die den Ton freischaltet
      onContextMenu={host ? undefined : (e) => e.preventDefault()}
    >
      {view.role === "host" ? (
        <CasinoTv
          game={game}
          players={view.players}
          online={online}
          send={send}
          back={() => online && socket.emit("leave", game.id)}
          again={() => online && socket.emit("start", game.id, "casino")}
          lobby={() => online && socket.emit("start", game.id, "lobby")}
        />
      ) : (
        <CasinoPad game={game} player={view.player} online={active} send={send} />
      )}
      {online && paused && (
        <div className="cs-pause" role="status">
          {paused === "tv" ? "Pause – der Fernseher fehlt" : "Pause – kein Handy mit Konto ist verbunden"}
        </div>
      )}
      {!online && (
        <div className="cs-lost" role="status">
          Verbindung unterbrochen
        </div>
      )}
    </div>
  );
}
