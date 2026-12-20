import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { CahAction, CahView } from "../../shared/cah.ts";
import { text as i18n } from "./i18n.ts";
import { CahPad } from "./Pad.tsx";
import { CahScreen, CahSetupScreen } from "./Screen.tsx";
import { unlock, useCahSound } from "./sound.ts";
import "./cah.css";

// Einstieg für „Kein Anstand“ / „No Decency“: Fernseher oder Handy.
export function CahGame({
  game,
  view,
  socket,
  online,
}: {
  game: CahView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const host = view.role === "host";
  const t = i18n(game.lang);
  useCahSound(game, host);
  const send = (action: CahAction) => {
    if (host) unlock(); // jeder Klick am TV ist die Geste, die den Ton freischaltet
    if (online) socket.emit("cah", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="cah cah-pad">
        <CahPad game={game} seat={view.player.seat} online={online} send={send} />
        {!online && (
          <div className="cah-lost" role="status">
            {t.disconnected}
          </div>
        )}
      </div>
    );
  return (
    <div className="cah cah-tv">
      {game.phase === "setup" ? (
        <CahSetupScreen
          game={game}
          online={online}
          send={send}
          back={() => online && socket.emit("leave", game.id)}
        />
      ) : (
        <CahScreen
          game={game}
          online={online}
          send={send}
          rematch={() => {
            unlock();
            if (online) socket.emit("start", game.id, "cah");
          }}
          lobby={() => online && socket.emit("start", game.id, "lobby")}
        />
      )}
    </div>
  );
}
