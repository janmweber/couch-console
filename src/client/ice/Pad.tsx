// Eisschollen-Arena: Handy mit schwebendem Stick und Ramm-Knopf, reines 2D (Spec 3.8).
import { useEffect, useRef, type CSSProperties } from "react";
import { dash, emoteKinds, emoteTexts, modTexts, tps, type IceCommand, type IceEmote, type IcePadView } from "../../shared/ice.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { Stick } from "../mansion/Stick.tsx";
import { seatStyle } from "./Screen.tsx";

function status(game: IcePadView, online: boolean, seat: number) {
  const { me, phase, count } = game;
  if (!online) return "Verbindung unterbrochen";
  if (game.paused) return "Fernseher getrennt";
  if (phase === "finished") return "Partie vorbei";
  if (!me) return "Du schaust zu";
  if (phase === "roundEnd") {
    const gain = game.gains?.find((g) => g.seat === seat);
    if (game.waiting) return "Warten auf Mitspieler";
    return gain ? `+${gain.points} ${gain.points === 1 ? "Punkt" : "Punkte"}` : "Runde vorbei";
  }
  if (me.state === "absent") return "Nächste Runde wieder dabei";
  if (me.state === "out") return "Im Wasser";
  if (phase === "roundIntro") return `${game.mod ? modTexts[game.mod].title : "Gleich geht’s los"} … ${count ?? ""}`;
  if (me.heavy && me.state === "in") return `Schwergewicht! ${Math.ceil(me.heavy / tps)}`;
  return me.state === "edge" ? "Kante!" : "Auf dem Eis";
}

// Was statt der Steuerung zu lesen ist, solange die eigene Figur nicht auf dem Eis steht.
function message(game: IcePadView, seat: number): [string, string] {
  const { me, phase, champions = [], seats } = game;
  if (phase === "setup") return ["Eisschollen-Arena", "Links steuern, rechts rammen. Der Gastgeber startet am Fernseher."];
  if (phase === "finished") {
    if (!champions.includes(seat)) return ["Das war’s!", "Schau auf den Fernseher: Dort steht der Endstand."];
    return champions.length > 1 ? ["Geteilter Sieg!", "Ihr habt gleich viele Punkte."] : ["Gewonnen!", "Standfester war niemand."];
  }
  if (!me) return ["Du schaust zu", "Du bist bei der nächsten Partie dabei."];
  if (phase === "roundEnd") return me.state === "in" ? ["Letzter auf dem Eis!", "Gleich geht es weiter."] : ["Runde vorbei", "Gleich geht es weiter."];
  const left = seats.filter((s) => s.alive).length;
  return [me.state === "out" ? "Platsch!" : "Willkommen zurück!", `Nächste Runde bist du wieder dabei. Noch ${left} auf dem Eis.`];
}

export function IcePad({
  game,
  player,
  online,
  send,
  steer,
}: {
  game: IcePadView;
  player: Player;
  online: boolean;
  send: (cmd: IceCommand) => void;
  steer: (x: number, y: number, volatile: boolean) => void;
}) {
  const { me, phase } = game;
  const afloat = me?.state === "in" || me?.state === "edge";
  const playing = afloat && (phase === "play" || phase === "roundIntro");
  const usable = online && !game.paused;
  const cool = me?.cool ?? 0;
  const armed = usable && phase === "play" && cool === 0;
  const points = game.seats.find((s) => s.seat === player.seat)?.points;

  // Vibration nur bei Änderungen, nicht beim ersten Bild. Auf iPhones gibt es sie nicht.
  const before = useRef({ hits: me?.hits ?? 0, state: me?.state, cool });
  useEffect(() => {
    const last = before.current;
    before.current = { hits: me?.hits ?? 0, state: me?.state, cool };
    if (!me) return;
    if (me.state === "out" && last.state !== "out" && last.state !== "absent") navigator.vibrate?.([60, 40, 120]);
    else if (me.hits > last.hits) navigator.vibrate?.(45);
    else if (cool > last.cool) navigator.vibrate?.(25);
  }, [me?.hits, me?.state, cool]);

  // Der Server merkt sich einen Druck kurz vor Ablauf der Abklingzeit, deshalb geht auch der hinaus.
  const ram = () => {
    if (usable && phase === "play") send({ type: "dash" });
  };
  // Wer reagieren darf und wann wieder, entscheidet der Server.
  const cheer = (emote: IceEmote) => {
    if (usable && game.emote?.ready) send({ type: "emote", emote });
  };
  const [title, text] = message(game, player.seat);
  return (
    <div
      className="ic-hand"
      style={seatStyle(player.seat)}
      data-wet={(me?.state === "out" && phase === "play") || undefined}
      data-edge={(playing && me?.state === "edge") || undefined}
    >
      <header>
        <Avatar id={player.character} />
        <strong>{player.name}</strong>
        <span className="ic-status" role="status">
          {phase === "setup" && online ? "Bereit" : status(game, online, player.seat)}
        </span>
        {points !== undefined && phase !== "setup" && <span className="ic-points">{points} Pkt</span>}
      </header>
      {playing ? (
        <>
          <Stick send={steer} disabled={!usable} />
          <button
            className="ic-ram"
            disabled={!usable || phase !== "play"}
            data-ready={armed || undefined}
            style={{ "--charge": 1 - cool / dash.cool } as CSSProperties}
            onPointerDown={ram}
            onClick={(e) => e.detail === 0 && ram()}
          >
            <span>RAMMEN</span>
          </button>
        </>
      ) : (
        <div className="ic-note">
          <h1>{title}</h1>
          <p>{text}</p>
          {game.emote && (
            <div className="ic-emotes" role="group" aria-label="Reaktion am Fernseher zeigen">
              {emoteKinds.map((emote) => (
                <button
                  key={emote}
                  disabled={!usable || !game.emote?.ready}
                  onPointerDown={() => cheer(emote)}
                  onClick={(e) => e.detail === 0 && cheer(emote)}
                >
                  {emoteTexts[emote]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
