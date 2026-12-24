import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { DrawAction, DrawView } from "../../shared/draw.ts";
import { text as i18n } from "./i18n.ts";
import { DrawPad } from "./Pad.tsx";
import { DrawScreen } from "./Screen.tsx";
import { unlock, useDrawSound } from "./sound.ts";
import "./draw.css";

// Einstieg für „Kritzel-Bluff“ / „Doodle Bluff“: Fernseher oder Handy.
export function DrawGame({
  game,
  view,
  socket,
  online,
}: {
  game: DrawView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const host = view.role === "host";
  const t = i18n(game.lang);
  useDrawSound(game, host, online);
  // Offline nie senden: Gepufferte Events kämen vor dem Wiederanmelden an und gingen verloren.
  const send = (action: DrawAction) => {
    if (host) unlock(); // jeder Klick am TV ist die Geste, die den Ton freischaltet
    if (online) socket.emit("draw", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="draw draw-pad" lang={game.lang}>
        {/* Die Eingabe bleibt in der Pause stehen, nur gesperrt: Getipptes und Gezeichnetes geht nicht verloren. */}
        <DrawPad
          game={game}
          seat={view.player.seat}
          online={online && !game.paused}
          send={send}
        />
        {online && game.paused && (
          <div className="draw-paused" role="status">
            <h1>{t.pausedTitle}</h1>
            <p>{t.pausedText}</p>
          </div>
        )}
        {!online && (
          <div className="draw-lost" role="status">
            {t.disconnected}
          </div>
        )}
      </div>
    );
  return (
    <div
      className={
        "draw draw-tv on-" + game.phase + (game.reveal ? " beat-" + game.reveal.beat : "")
      }
      lang={game.lang}
    >
      <DrawScreen
        game={game}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        rematch={() => online && socket.emit("start", game.id, "draw")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
    </div>
  );
}
