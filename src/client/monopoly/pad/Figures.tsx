// Monopoly: Figurenwahl am Handy vor dem Start. Wer zuerst tippt, bekommt die Figur; das entscheidet der Server.
import { useState } from "react";
import type { TokenChoice } from "../../../shared/monopoly.ts";
import type { Player } from "../../../shared/protocol.ts";
import { Avatar } from "../../Character.tsx";
import { Tap, type Send } from "./Tap.tsx";

const pageSize = 9;

export function Figures({ tokens, player, online, send }: { tokens: TokenChoice[]; player: Player; online: boolean; send: Send }) {
  const pages = Math.ceil(tokens.length / pageSize);
  const [page, setPage] = useState(() => Math.max(0, Math.floor(tokens.findIndex((t) => t.mine) / pageSize)));
  const at = Math.min(page, pages - 1);
  return (
    <div className="mn-figures">
      <div className="mn-figure-grid" role="group" aria-label="Spielfigur">
        {tokens.slice(at * pageSize, (at + 1) * pageSize).map(({ id, name, cast, image, icon, takenBy, mine }) => {
          const taken = takenBy !== undefined && !mine;
          return (
            <Tap
              key={id}
              className="mn-figure"
              pressed={!!mine}
              disabled={!online || taken}
              tap={() => !mine && send({ type: "token", token: id })}
            >
              <span className="mn-figure-face" aria-hidden="true">
                {cast ? <Avatar id={player.character} seat={player.seat} /> : image ? <img src={image} alt="" draggable={false} /> : (icon ?? "♟")}
              </span>
              <span className="show-name">{name}</span>
              <small>{taken ? "vergeben" : mine ? "deine Figur" : "\u00a0"}</small>
            </Tap>
          );
        })}
      </div>
      <Pager at={at} pages={pages} turn={setPage} />
    </div>
  );
}

export function Pager({ at, pages, turn }: { at: number; pages: number; turn: (page: number) => void }) {
  if (pages < 2) return null;
  return (
    <div className="mn-pages">
      <Tap className="mn-step" disabled={!at} label="Vorherige Seite" tap={() => turn(at - 1)}>
        ‹
      </Tap>
      <span>
        {at + 1}/{pages}
      </span>
      <Tap className="mn-step" disabled={at === pages - 1} label="Nächste Seite" tap={() => turn(at + 1)}>
        ›
      </Tap>
    </div>
  );
}
