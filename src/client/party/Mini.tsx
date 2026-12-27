// Ebbe & Flut: ein laufendes Minispiel am Fernseher oder Handy. Es sind dieselben Komponenten wie in der Lobby, samt Ton
// und Uhr. Nur das Senden läuft über `party`, und die Knöpfe für Revanche und Spielauswahl fehlen.
import { useMemo } from "react";
import type { Socket } from "socket.io-client";
import type { MiniKind, MiniPlay } from "../../shared/party.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { BalloonGame } from "../balloon/BalloonGame.tsx";
import { BlastGame } from "../blast/BlastGame.tsx";
import { FlagsGame } from "../flags/FlagsGame.tsx";
import { IceGame } from "../ice/IceGame.tsx";
import { LookGame } from "../lookaway/LookGame.tsx";
import { PotatoGame } from "../potato/PotatoGame.tsx";
import { Embedded } from "../show/parts.tsx";
import { SliceGame } from "../slice/SliceGame.tsx";
import { StopwatchGame } from "../stopwatch/StopwatchGame.tsx";

type Link = Socket<ServerEvents, ClientEvents>;

// Was das Minispiel als sein eigenes Event sendet, wird zur Eingabe `bonus` der Partie. Der Uhrenabgleich geht
// unverändert hinaus, alles andere (Raum verlassen, Spiel starten) gibt es eingebettet nicht.
function relay(socket: Link, id: string, step: number, kind: MiniKind): Link {
  const sender = (volatile: boolean) => (event: string, ...args: unknown[]) => {
    if (event === "stopwatchSync") (socket.emit as (...all: unknown[]) => unknown).call(socket, event, ...args);
    // Der Stick von Bumper Balls hat als Einziges ein eigenes Event.
    const stick = kind === "ice" && event === "iceStick";
    if (event !== kind && !stick) return;
    const [mini, at, x, y] = args as [string, number, unknown, unknown];
    const action = stick ? { type: "stick", x, y } : x;
    (volatile ? socket.volatile : socket).emit("party", id, step, { type: "bonus", input: { id: mini, step: at, action } });
  };
  // Die Minispiele rufen nur `emit` auf, Bumper Balls fragt vorher die Verbindung ab.
  return {
    emit: sender(false),
    volatile: { emit: sender(true) },
    get connected() {
      return socket.connected;
    },
  } as unknown as Link;
}

export function Mini({
  mini,
  party,
  view,
  socket,
  online,
}: {
  mini: MiniPlay;
  party: { id: string; step: number };
  view: View;
  socket: Link;
  online: boolean;
}) {
  // Muss stabil bleiben: Die Stoppuhr setzt ihren Uhrenabgleich bei jedem neuen Socket neu auf.
  const link = useMemo(() => relay(socket, party.id, party.step, mini.kind), [socket, party.id, party.step, mini.kind]);
  const props = { view, socket: link, online };
  return (
    <Embedded.Provider value>
      <div className="mp-mini">
        {mini.kind === "flags" ? (
          <FlagsGame game={mini.view} {...props} />
        ) : mini.kind === "lookaway" ? (
          <LookGame game={mini.view} {...props} />
        ) : mini.kind === "balloon" ? (
          <BalloonGame game={mini.view} {...props} />
        ) : mini.kind === "stopwatch" ? (
          <StopwatchGame game={mini.view} {...props} />
        ) : mini.kind === "blast" ? (
          <BlastGame game={mini.view} {...props} />
        ) : mini.kind === "slice" ? (
          <SliceGame game={mini.view} {...props} />
        ) : mini.kind === "ice" ? (
          <IceGame game={mini.view} {...props} />
        ) : (
          <PotatoGame game={mini.view} {...props} />
        )}
      </div>
    </Embedded.Provider>
  );
}
