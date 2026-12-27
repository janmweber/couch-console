// Eisschollen-Arena: Handy mit schwebendem Stick und Ramm-Knopf, reines 2D (Spec 3.8). Wer nicht auf dem Eis steht, sieht
// Spielstand, Runde und Reaktionen.
import { useEffect, useRef, type CSSProperties } from "react";
import {
  dash,
  emoteKinds,
  emoteTexts,
  emoteTicks,
  modTexts,
  tps,
  type IceCommand,
  type IceEmote,
  type IcePadView,
} from "../../shared/ice.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Stick } from "../mansion/Stick.tsx";
import { Ringed } from "./IceArt.tsx";
import { seatStyle } from "./Screen.tsx";

function status(game: IcePadView, online: boolean, seat: number) {
  const { me, phase, count } = game;
  if (!online) return "Verbindung unterbrochen";
  if (game.paused) return "Fernseher getrennt";
  if (phase === "setup") return "Bereit";
  if (phase === "finished") return "Partie vorbei";
  if (phase === "play" && count) return `Weiter in ${count} …`;
  if (!me) return "Du schaust zu";
  if (phase === "roundEnd") {
    const gain = game.gains?.find((g) => g.seat === seat);
    if (game.waiting) return "Warten auf Mitspieler";
    return gain ? `+${gain.points} ${gain.points === 1 ? "Punkt" : "Punkte"}` : "Runde vorbei";
  }
  if (me.state === "absent") return "Nächste Runde wieder dabei";
  if (me.state === "out") return "Im Wasser";
  // Die Zahl steht vorn, damit sie auch auf schmalen Handys nicht abgeschnitten wird.
  if (phase === "roundIntro") return `${count ? `${count} … ` : ""}${game.mod ? modTexts[game.mod].title : "Gleich geht’s los"}`;
  if (me.heavy && me.state === "in") return `Schwergewicht! ${Math.ceil(me.heavy / tps)}`;
  return me.state === "edge" ? "Kante!" : "Auf dem Eis";
}

// Was statt der Steuerung zu lesen ist, solange die eigene Figur nicht auf dem Eis steht.
function message(game: IcePadView, seat: number): [string, string] {
  const { me, phase, champions = [], seats } = game;
  if (phase === "setup") return ["Bumper Balls", "Links steuern, rechts rammen. Der Gastgeber startet am Fernseher."];
  if (phase === "finished") {
    if (!me) return ["Das war’s!", "Bei der nächsten Partie bist du dabei."];
    if (!champions.includes(seat)) return ["Das war’s!", "Den Endstand zeigt auch der Fernseher."];
    return champions.length > 1 ? ["Geteilter Sieg!", "Ihr habt gleich viele Punkte."] : ["Gewonnen!", "Standfester war niemand."];
  }
  if (!me) return ["Du schaust zu", "Du bist bei der nächsten Partie dabei."];
  if (phase === "roundEnd")
    return [
      me.state === "in" ? "Letzter auf dem Eis!" : "Runde vorbei",
      game.waiting ? "Sobald zwei Handys verbunden sind, geht es weiter." : "Gleich geht es weiter.",
    ];
  const left = seats.filter((s) => s.alive).length;
  return [
    me.state === "out" ? "Platsch!" : "Willkommen zurück!",
    (game.rounds > 1 ? "Nächste Runde bist du wieder dabei. " : "") + `Noch ${left} auf dem Eis.`,
  ];
}

function Board({ game, seat }: { game: IcePadView; seat: number }) {
  const { phase } = game;
  // In der Runde bleibt die Reihenfolge fest, am Ende zählt der Rang.
  const list = phase === "finished" ? [...game.seats].sort((a, b) => b.points - a.points || a.seat - b.seat) : game.seats;
  return (
    <ol className="ic-table" aria-label="Spielstand">
      {list.map((s) => {
        const wet = phase === "play" && !s.alive;
        return (
          <li key={s.seat} style={seatStyle(s.seat)} data-me={s.seat === seat || undefined} data-wet={wet || undefined}>
            <Avatar id={s.character} seat={s.seat} />
            <div>
              <strong>
                {s.name}
                <BotTag seat={s.seat} />
              </strong>
              {!s.online ? <small>getrennt</small> : phase === "play" && <small>{wet ? "im Wasser" : "auf dem Eis"}</small>}
            </div>
            <span>{s.points}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Watch({
  game,
  seat,
  character,
  usable,
  send,
}: {
  game: IcePadView;
  seat: number;
  character: number;
  usable: boolean;
  send: (cmd: IceCommand) => void;
}) {
  const { me, phase, mod, round, rounds } = game;
  const [title, text] = message(game, seat);
  const ready = usable && !!game.emote?.ready;
  const cooling = usable && game.emote?.ready === false;
  // Vor dem Start sind die Knöpfe schon da, aber gesperrt: So springt beim „LOS!“ nichts.
  const bar = game.emote || phase === "roundIntro";
  // Wer reagieren darf und wann wieder, entscheidet der Server.
  const cheer = (emote: IceEmote) => {
    if (ready) send({ type: "emote", emote });
  };
  return (
    <div className="ic-watch" data-bar={bar ? true : undefined}>
      <div className="ic-news">
        <Ringed>
          <Avatar id={character} seat={seat} />
        </Ringed>
        <h1>{title}</h1>
        <p className={me || phase === "finished" ? undefined : "ic-soon"}>{text}</p>
        {phase !== "setup" && phase !== "finished" && rounds > 1 && (
          <p className="ic-now">
            <strong>
              Runde {round} von {rounds}
            </strong>
            <span>{mod ? modTexts[mod].title : "Blankes Eis"}</span>
          </p>
        )}
      </div>
      {phase !== "setup" && <Board game={game} seat={seat} />}
      {bar && (
        <div className="ic-cheer">
          <div className="ic-emotes" role="group" aria-label="Reaktion am Fernseher zeigen">
            {emoteKinds.map((emote) => (
              <button
                key={emote}
                disabled={!ready}
                onPointerDown={() => cheer(emote)}
                onClick={(e) => e.detail === 0 && cheer(emote)}
              >
                {emoteTexts[emote]}
              </button>
            ))}
          </div>
          <p className="ic-cool" data-on={cooling || undefined} style={{ "--cool": `${emoteTicks / tps}s` } as CSSProperties}>
            {!usable
              ? "Gerade nicht möglich"
              : cooling
                ? "Gleich wieder …"
                : ready
                  ? "Reaktion am Fernseher zeigen"
                  : "Reaktionen ab „LOS!“"}
          </p>
        </div>
      )}
    </div>
  );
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
  const live = usable && phase === "play" && game.count === undefined; // nicht im Vorlauf nach einer Pause
  const armed = live && cool === 0;
  const points = game.seats.find((s) => s.seat === player.seat)?.points;

  // Vibration nur bei Änderungen, nicht beim ersten Bild und nicht für Verpasstes nach dem Wiederverbinden. Auf iPhones
  // gibt es sie nicht.
  const before = useRef<{ hits: number; state?: string; cool: number }>(undefined);
  useEffect(() => {
    const last = before.current;
    before.current = online ? { hits: me?.hits ?? 0, state: me?.state, cool } : undefined;
    if (!me || !online || !last) return;
    if (me.state === "out" && last.state !== "out" && last.state !== "absent") navigator.vibrate?.([60, 40, 120]);
    else if (me.hits > last.hits) navigator.vibrate?.(45);
    else if (cool > last.cool) navigator.vibrate?.(25);
  }, [me?.hits, me?.state, cool, online]);

  // Der Server merkt sich einen Druck kurz vor Ablauf der Abklingzeit, deshalb geht auch der hinaus.
  const ram = () => {
    if (live) send({ type: "dash" });
  };
  return (
    <div
      className="ic-hand"
      style={seatStyle(player.seat)}
      data-wet={(me?.state === "out" && phase === "play") || undefined}
      data-edge={(playing && me?.state === "edge") || undefined}
    >
      <header>
        <Avatar id={player.character} seat={player.seat} />
        <strong>{player.name}</strong>
        <span className="ic-status" role="status">
          {status(game, online, player.seat)}
        </span>
        {phase !== "setup" && game.rounds > 1 && (
          <span className="ic-lap">
            Runde {game.round}/{game.rounds}
          </span>
        )}
        {points !== undefined && phase !== "setup" && <span className="ic-points">{points} Pkt</span>}
      </header>
      {playing ? (
        <>
          <Stick send={steer} disabled={!usable} />
          <div className="ic-ramspot">
            <button
              className="ic-ram"
              disabled={!live}
              data-ready={armed || undefined}
              style={{ "--charge": 1 - cool / dash.cool } as CSSProperties}
              onPointerDown={ram}
              onClick={(e) => e.detail === 0 && ram()}
            >
              <span>RAMMEN</span>
            </button>
          </div>
        </>
      ) : (
        <Watch game={game} seat={player.seat} character={player.character} usable={usable} send={send} />
      )}
    </div>
  );
}
