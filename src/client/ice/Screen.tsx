// Eisschollen-Arena: Fernseher mit Setup, HUD über der 3D-Bühne, Rundenende und Endstand (Spec 3.6).
import { lazy, Suspense, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  awardTexts,
  emoteTexts,
  modTexts,
  roundOptions,
  type IceCommand,
  type IceEmote,
  type IceEvent,
  type IceSeat,
  type IceTvView,
} from "../../shared/ice.ts";
import { BotTag } from "../BotTag.tsx";
import { Embedded } from "../show/parts.tsx";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";
import { Crown } from "../potato/PotatoArt.tsx";
import { PenguinArt, Ringed } from "./IceArt.tsx";
import { unlock, useIceSound } from "./sound.ts";

const loadStage = () => import("./Stage.tsx");
const Stage = lazy(loadStage);

export const seatStyle = (seat: number) => ({ "--seat": colors[(seat - 1) % colors.length] }) as CSSProperties;
const listed = new Intl.ListFormat("de", { type: "conjunction" });

type Props = {
  game: IceTvView;
  online: boolean;
  send: (cmd: IceCommand) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

export function IceScreen(props: Props) {
  useIceSound(props.game, props.online);
  return props.game.phase === "setup" ? <Setup {...props} /> : <Arena {...props} />;
}

function Setup({ game, online, send, back }: Props) {
  const { setup } = game;
  useEffect(() => {
    void loadStage(); // 3D schon laden, während noch eingestellt wird
    void import("./scene/scene.ts");
  }, []);
  if (!setup) return null;
  const { rounds: chosen, mods, problem } = setup;
  return (
    <div className="ic-setup">
     <div className="ic-sheet">
      <PenguinArt />
      <h1>Bumper Balls</h1>
      <p className="ic-how">Links steuern, rechts rammen. Wer zuletzt auf dem Eis steht, bekommt drei Punkte, jeder Rauswurf bringt einen.</p>
      <ul className="ic-crew">
        {game.seats.map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)} data-off={!s.online || undefined}>
            <Avatar id={s.character} seat={s.seat} />
            <strong>
              {s.name}
              <BotTag seat={s.seat} />
            </strong>
            {!s.online && <span>getrennt</span>}
          </li>
        ))}
      </ul>
      <div className="ic-options" role="group" aria-label="Anzahl der Runden">
        {roundOptions.map((rounds) => (
          <button
            key={rounds}
            disabled={!online}
            aria-pressed={chosen === rounds}
            onClick={() => send({ type: "setup", setup: { rounds, mods } })}
          >
            {rounds} {rounds === 1 ? "Runde" : "Runden"}
          </button>
        ))}
      </div>
      <p className="ic-problem" role="status">
        {problem ?? (chosen > 1 && mods.length > 0 && "Ab Runde 2 bringt jede Runde eine Überraschung.")}
      </p>
      <div className="ic-options">
        <button className="ic-quiet" disabled={!online} onClick={back}>
          Zurück
        </button>
        <button
          className="ic-go"
          disabled={!online || !!problem}
          onClick={() => {
            unlock(); // dieser Klick ist die Geste, die den Ton freischaltet
            send({ type: "begin" });
          }}
        >
          Los geht’s
        </button>
      </div>
     </div>
    </div>
  );
}

const bubbleMs = 1800;

// Neueste Reaktion je Platz. Ereignisse stehen nur 1 s in der Ansicht, die Blase etwas länger. Was beim ersten Stand schon
// da ist, gilt als gezeigt.
function useEmotes(events: IceEvent[]) {
  const [shown, setShown] = useState<Partial<Record<number, { id: number; emote: IceEmote }>>>({});
  const seen = useRef<number>(undefined);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const newest = Math.max(0, ...events.map((e) => e.id));
    const last = (seen.current ??= newest);
    seen.current = Math.max(last, newest);
    for (const e of events) {
      if (e.kind !== "emote" || e.id <= last) continue;
      const { id, seat, emote } = e;
      setShown((all) => ({ ...all, [seat]: { id, emote } }));
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        setShown((all) => (all[seat]?.id === id ? { ...all, [seat]: undefined } : all));
      }, bubbleMs);
      timers.current.add(timer);
    }
  }, [events]);
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);
  return shown;
}

function Bubble({ said }: { said?: { id: number; emote: IceEmote } }) {
  return (
    said && (
      <span key={said.id} className="ic-bubble">
        {emoteTexts[said.emote]}
      </span>
    )
  );
}

function Arena({ game, online, send, again, lobby }: Props) {
  const { phase, round, rounds, count, seats, guests, mod, wind } = game;
  const emotes = useEmotes(game.events);
  // „LOS!“ nur, wenn der Countdown hier auch zu sehen war, nicht nach dem Neuladen mitten in der Runde.
  const counted = useRef(0);
  if (phase === "roundIntro") counted.current = round;
  // Die Kamerafahrt im Finale gibt es nur, wenn hier auch gespielt wurde; so lange wartet die Karte mit dem Endstand.
  const watched = useRef(false);
  if (phase !== "finished") watched.current = true;
  return (
    <>
      <Suspense fallback={null}>
        <Stage game={game} />
      </Suspense>
      {rounds > 1 && (
        <div className="ic-round">
          Runde {round} / {rounds}
          {mod && (
            <span className="ic-mod" data-now={wind?.blowing || undefined}>
              {modTexts[mod].title}
              {wind && (
                <span
                  className="ic-vane"
                  role="img"
                  aria-label="Windrichtung"
                  style={{ rotate: `${Math.atan2(wind.z, wind.x)}rad` }}
                />
              )}
            </span>
          )}
        </div>
      )}
      {phase !== "finished" && (
        <ol className="ic-board" aria-label="Punkte">
          {seats.map((s) => (
            <li
              key={s.seat}
              style={seatStyle(s.seat)}
              data-wet={(phase === "play" && !s.alive) || undefined}
              data-loud={!!emotes[s.seat] || undefined}
            >
              <Avatar id={s.character} seat={s.seat} />
              <strong>
                {s.name}
                <BotTag seat={s.seat} />
              </strong>
              {!s.online ? <small>getrennt</small> : phase === "play" && !s.alive && <small>im Wasser</small>}
              <span className="ic-score">{s.points}</span>
              <Bubble said={emotes[s.seat]} />
            </li>
          ))}
          {guests.map((g) => (
            <li key={g.seat} className="ic-guest" style={seatStyle(g.seat)}>
              <Avatar id={g.character} seat={g.seat} />
              <strong>
                {g.name}
                <BotTag seat={g.seat} />
              </strong>
              <small>schaut zu</small>
              <Bubble said={emotes[g.seat]} />
            </li>
          ))}
        </ol>
      )}
      {phase === "roundIntro" && mod && (
        <section key={round} className="ic-intro" role="status">
          <h2>{modTexts[mod].title}</h2>
          <p>{modTexts[mod].text}</p>
        </section>
      )}
      {count !== undefined && (
        <div key={count} className="ic-count" role="status">
          {count}
        </div>
      )}
      {phase === "play" && counted.current === round && <div className="ic-count ic-los">LOS!</div>}
      {phase === "roundEnd" && <RoundEnd game={game} online={online} send={send} />}
      {phase === "finished" && <Finale game={game} online={online} again={again} lobby={lobby} late={watched.current} />}
      {game.paused && (
        <div className="ic-lost" role="status">
          Pause
        </div>
      )}
    </>
  );
}

// Wer wen versenkt hat, in Sturzreihenfolge.
function Knocks({ game }: Pick<Props, "game">) {
  const who = (seat?: number) => game.seats.find((s) => s.seat === seat)?.name;
  const knocks = (game.falls ?? []).filter((f) => f.by !== undefined);
  return knocks.length > 0 && <p>{knocks.map((f) => `${who(f.by)} versenkt ${who(f.seat)}`).join(" · ")}</p>;
}

function RoundEnd({ game, online, send }: Pick<Props, "game" | "online" | "send">) {
  const { gains = [], seats } = game;
  const who = (seat: number) => seats.find((s) => s.seat === seat);
  const winner = gains.find((g) => g.survived);
  return (
    <section className="ic-card" aria-live="polite">
      {winner && (
        <div className="ic-hero" style={seatStyle(winner.seat)}>
          <Ringed>
            <Avatar id={who(winner.seat)?.character ?? 0} seat={winner.seat} />
          </Ringed>
        </div>
      )}
      <h2>{winner ? `${who(winner.seat)?.name} bleibt stehen!` : "Alle baden gegangen!"}</h2>
      <ul className="ic-gains">
        {[...gains]
          .sort((a, b) => b.points - a.points)
          .map((g) => (
            <li key={g.seat} style={seatStyle(g.seat)}>
              <strong>
                {who(g.seat)?.name}
                <BotTag seat={g.seat} />
              </strong>
              <span>+{g.points}</span>
            </li>
          ))}
      </ul>
      <Knocks game={game} />
      {game.waiting && (
        <>
          <p role="status">Warten auf Mitspieler: Sobald zwei Handys verbunden sind, geht es weiter.</p>
          <button disabled={!online} onClick={() => send({ type: "finish" })}>
            Partie werten
          </button>
        </>
      )}
    </section>
  );
}

function Finale({
  game,
  online,
  again,
  lobby,
  late,
}: Pick<Props, "game" | "online" | "again" | "lobby"> & { late: boolean }) {
  const embedded = useContext(Embedded); // in Mario Party geht es von selbst zurück aufs Brett
  const { champions = [], awards = [] } = game;
  const named = (seats: number[]) => listed.format(game.seats.filter((s) => seats.includes(s.seat)).map((s) => s.name));
  const best = game.seats.filter((s) => champions.includes(s.seat));
  const names = best.map((s) => s.name);
  const ranking: IceSeat[] = [...game.seats].sort((a, b) => b.points - a.points || a.seat - b.seat);
  return (
    <section className="ic-card ic-end" data-late={late || undefined} aria-live="polite">
      <h2>{names.length > 1 ? `${listed.format(names)} teilen sich den Sieg!` : `${names[0]} gewinnt!`}</h2>
      <div className="ic-result">
        {/* Bei vielen Siegern reicht die Liste, sonst wird die Karte zu breit. */}
        {best.length < 3 && (
          <div className="ic-heroes">
            {best.map((s) => (
              <div key={s.seat} className="ic-hero" data-won style={seatStyle(s.seat)}>
                <Crown />
                <Ringed>
                  <Avatar id={s.character} seat={s.seat} />
                </Ringed>
              </div>
            ))}
          </div>
        )}
        <ol className="ic-gains">
          {ranking.map((s) => (
            <li key={s.seat} style={seatStyle(s.seat)} data-best={champions.includes(s.seat) || undefined}>
              <span>{ranking.findIndex((r) => r.points === s.points) + 1}.</span>
              <Avatar id={s.character} seat={s.seat} />
              <strong>
                {s.name}
                <BotTag seat={s.seat} />
              </strong>
              <span>{s.points}</span>
            </li>
          ))}
        </ol>
        {awards.length > 0 && (
          <ul className="ic-awards" aria-label="Auszeichnungen">
            {awards.map(({ title, seats, value }) => (
              <li key={title} style={seatStyle(seats[0])}>
                <strong>{awardTexts[title].title}</strong>
                <span>{named(seats)}</span>
                <small>
                  {seats.length > 1 && "je "}
                  {value} {value === 1 ? awardTexts[title].one : awardTexts[title].many}
                </small>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Knocks game={game} />
      {!embedded && (
        <div className="ic-options">
          <button className="ic-go" disabled={!online} onClick={again}>
            {game.rounds === 1 ? "Nochmal" : "Revanche"}
          </button>
          <button disabled={!online} onClick={lobby}>
            Zur Spielauswahl
          </button>
        </div>
      )}
    </section>
  );
}
