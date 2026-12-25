// Monopoly: Fernseher mit Vorbereitung, 3D-Brett, HUD und Endstand.
import { useEffect } from "react";
import type { MonopolyAction, MonopolyView } from "../../shared/monopoly.ts";
import type { Player } from "../../shared/protocol.ts";
import { Dialogs, Finale } from "./Dialogs.tsx";
import { Hud } from "./Hud.tsx";
import { MonopolySetup } from "./Setup.tsx";
import { Stage } from "./Stage.tsx";

type Props = {
  game: MonopolyView;
  players: Player[];
  online: boolean;
  send: (action: MonopolyAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

export function MonopolyScreen(props: Props) {
  const { game, online, send } = props;
  useEffect(() => {
    void import("./scene/scene.ts").catch(() => undefined); // schon laden, während sich alle verbinden
  }, []);
  if (game.phase === "setup") return <MonopolySetup {...props} />;
  return (
    <>
      <Stage game={game} />
      {game.phase === "finished" ? (
        <Finale {...props} />
      ) : (
        <>
          <Hud game={game} online={online} evaluate={() => send({ type: "evaluate" })} />
          <Dialogs game={game} />
        </>
      )}
    </>
  );
}
