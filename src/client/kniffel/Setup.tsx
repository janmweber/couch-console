import type { CSSProperties } from "react";
import {
  clocks,
  lengths,
  maxSeats,
  minSeats,
  minutesFor,
  modes,
  playableModes,
  roundsFor,
  upperBonus,
  upperNeeded,
  type KniffelAction,
  type KniffelSetup,
  type KniffelView,
} from "../../shared/kniffel.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { seatColor, titleOf } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

const modeText = {
  steal: ["Klau-Kniffel", "Ein Block für alle. Felder einnehmen und klauen."],
  classic: ["Klassik", "Jeder füllt seinen eigenen Block."],
} as const;
const lengthText = { short: "Kurz", standard: "Standard" } as const;

export function SetupScreen({
  game,
  online,
  send,
  back,
}: {
  game: KniffelView;
  online: boolean;
  send: (action: KniffelAction) => void;
  back: () => void;
}) {
  const { setup } = game;
  const candidates = game.candidates ?? [];
  const change = (patch: Partial<KniffelSetup>) => send({ type: "setup", setup: { ...setup, ...patch } });
  const seated = candidates.filter((c) => setup.seats.includes(c.seat));
  const ready = seated.length >= minSeats && seated.every((c) => c.online);
  return (
    <div className="kn-setup">
      <h1>{titleOf(game)}</h1>
      <div className="kn-setup-cols">
        <div>
          <h2>Spiel</h2>
          <div className="kn-tiles">
            {modes.map((m) => {
              const open = playableModes.includes(m);
              return (
                <button
                  key={m}
                  className="kn-tile"
                  aria-pressed={setup.mode === m}
                  disabled={!online || !open}
                  onClick={() => change({ mode: m })}
                >
                  <strong>{modeText[m][0]}</strong>
                  <span>{open ? modeText[m][1] : "Bald"}</span>
                </button>
              );
            })}
          </div>
          {setup.mode === "classic" ? (
            <ul className="kn-rules">
              <li>
                <strong>Eigener Block.</strong> Jeder Zug füllt genau ein Feld, 0 Punkte streichen es.
              </li>
              <li>
                <strong>Bonus +{upperBonus}</strong> ab {upperNeeded[setup.length]} Punkten in Einser bis Sechser.
              </li>
              <li>
                <strong>Kniffel-Bonus +50</strong> für jeden weiteren Kniffel, wenn dein Kniffel-Feld auf 50 steht.
              </li>
            </ul>
          ) : (
            <ul className="kn-rules">
              <li>
                <strong>Frei?</strong> Jeder Wurf mit Punkten nimmt das Feld ein.
              </li>
              <li>
                <strong>Besetzt?</strong> Wer mehr Punkte wirft, klaut es.
              </li>
              <li>
                <strong>Versiegelt?</strong> Full House, Straßen und Kniffel knackt nur ein Kniffel.
              </li>
            </ul>
          )}
          <div className="kn-options">
            <div role="group" aria-label="Zeit pro Zug">
              <h2>Zeit pro Zug</h2>
              {clocks.map((c) => (
                <button
                  key={c}
                  className="kn-chip"
                  aria-pressed={setup.clock === c}
                  disabled={!online}
                  onClick={() => change({ clock: c })}
                >
                  {c ? c + " s" : "Aus"}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Rundenlänge">
              <h2>Länge</h2>
              {lengths.map((l) => (
                <button
                  key={l}
                  className="kn-chip"
                  aria-pressed={setup.length === l}
                  disabled={!online}
                  onClick={() => change({ length: l })}
                >
                  {lengthText[l]} · {roundsFor(setup.mode, l, seated.length)} Züge · ca. {minutesFor(setup.mode, l, seated.length)} Min.
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <h2>
            Am Tisch {seated.length}/{maxSeats}
          </h2>
          <div className="kn-guests">
            {candidates.map((c) => {
              const sits = setup.seats.includes(c.seat);
              return (
                <button
                  key={c.seat}
                  className="kn-guest"
                  aria-pressed={sits}
                  disabled={!online || (!sits && setup.seats.length >= maxSeats)}
                  style={{ "--hue": seatColor(game, c.seat) } as CSSProperties}
                  onClick={() =>
                    change({ seats: sits ? setup.seats.filter((s) => s !== c.seat) : [...setup.seats, c.seat] })
                  }
                >
                  <Avatar id={c.character} />
                  <strong>
                    {c.name}
                    <BotTag seat={c.seat} />
                  </strong>
                  <span>{!c.online ? "offline" : sits ? "spielt mit" : "schaut zu"}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="kn-actions">
        <button className="kn-ghost" disabled={!online} onClick={back}>
          Zurück
        </button>
        <button className="kn-go" disabled={!online || !ready} onClick={() => send({ type: "begin" })}>
          Los geht’s
        </button>
      </div>
    </div>
  );
}

export function SetupPad({ game, player }: { game: KniffelView; player: Player }) {
  const sits = game.setup.seats.includes(player.seat);
  return (
    <div className="kn-wait" style={{ "--hue": seatColor(game, player.seat) } as CSSProperties}>
      <h1>{titleOf(game)}</h1>
      <div className="kn-portrait">
        <Avatar id={player.character} />
      </div>
      <strong>{sits ? "Du sitzt am Tisch" : "Du schaust zu"}</strong>
      <p>
        {game.setup.mode === "classic"
          ? "Jeder füllt seinen eigenen Block. Ab 63 Punkten oben gibt es einen Bonus."
          : "Alle spielen auf einem Block. Wirf mehr Punkte als der Besitzer, und das Feld gehört dir."}
      </p>
      <p>Gleich geht es am Fernseher los.</p>
    </div>
  );
}
