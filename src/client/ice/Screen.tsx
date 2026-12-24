// Eisschollen-Arena: Fernseher mit Setup, HUD über der 3D-Bühne, Rundenende und Endstand (Spec 3.6).
import { lazy, Suspense, useEffect, useRef, type CSSProperties } from "react";
import { roundOptions, type IceCommand, type IceSeat, type IceTvView } from "../../shared/ice.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";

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
  return props.game.phase === "setup" ? <Setup {...props} /> : <Arena {...props} />;
}

function Setup({ game, online, send, back }: Props) {
  const { setup } = game;
  useEffect(() => {
    void loadStage(); // 3D schon laden, während noch eingestellt wird
    void import("./scene/scene.ts");
  }, []);
  if (!setup) return null;
  return (
    <div className="ic-setup">
      <h1>Eisschollen-Arena</h1>
      <p>
        Schubst die anderen ins Polarmeer! Links steuern, rechts rammen. Alle acht Sekunden bricht der äußere Ring der Scholle
        ab. Wer zuletzt auf dem Eis steht, bekommt drei Punkte, jeder Rauswurf bringt einen.
      </p>
      <ul className="ic-crew">
        {game.seats.map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)} data-off={!s.online || undefined}>
            <Avatar id={s.character} />
            <strong>{s.name}</strong>
            {!s.online && <span>getrennt</span>}
          </li>
        ))}
      </ul>
      <div className="ic-options" role="group" aria-label="Anzahl der Runden">
        {roundOptions.map((rounds) => (
          <button
            key={rounds}
            disabled={!online}
            aria-pressed={setup.rounds === rounds}
            onClick={() => send({ type: "setup", setup: { rounds } })}
          >
            {rounds} Runden
          </button>
        ))}
      </div>
      <button className="ic-go" disabled={!online || !!setup.problem} onClick={() => send({ type: "begin" })}>
        Los geht’s
      </button>
      <p className="ic-problem" role="status">
        {setup.problem}
      </p>
      <button className="ic-quiet" disabled={!online} onClick={back}>
        Zurück
      </button>
    </div>
  );
}

function Arena({ game, online, again, lobby }: Props) {
  const { phase, round, rounds, count, seats } = game;
  // „LOS!“ nur, wenn der Countdown hier auch zu sehen war, nicht nach dem Neuladen mitten in der Runde.
  const counted = useRef(0);
  if (phase === "roundIntro") counted.current = round;
  return (
    <>
      <Suspense fallback={null}>
        <Stage game={game} />
      </Suspense>
      <div className="ic-round">
        Runde {round} / {rounds}
      </div>
      <ol className="ic-board" aria-label="Punkte">
        {seats.map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)} data-wet={(phase === "play" && !s.alive) || undefined}>
            <Avatar id={s.character} />
            <strong>{s.name}</strong>
            {!s.online ? <small>getrennt</small> : phase === "play" && !s.alive && <small>im Wasser</small>}
            <span>{s.points}</span>
          </li>
        ))}
      </ol>
      {phase === "roundIntro" && count !== undefined && (
        <div key={count} className="ic-count" role="status">
          {count}
        </div>
      )}
      {phase === "play" && counted.current === round && <div className="ic-count ic-los">LOS!</div>}
      {phase === "roundEnd" && <RoundEnd game={game} />}
      {phase === "finished" && <Finale game={game} online={online} again={again} lobby={lobby} />}
      {game.paused && (
        <div className="ic-lost" role="status">
          Pause
        </div>
      )}
    </>
  );
}

function RoundEnd({ game }: { game: IceTvView }) {
  const { gains = [], falls = [], seats } = game;
  const who = (seat: number) => seats.find((s) => s.seat === seat);
  const winner = gains.find((g) => g.survived);
  const knocks = falls.filter((f) => f.by !== undefined);
  return (
    <section className="ic-card" aria-live="polite">
      <h2>{winner ? `${who(winner.seat)?.name} bleibt stehen!` : "Alle baden gegangen!"}</h2>
      <ul className="ic-gains">
        {[...gains]
          .sort((a, b) => b.points - a.points)
          .map((g) => (
            <li key={g.seat} style={seatStyle(g.seat)}>
              <strong>{who(g.seat)?.name}</strong>
              <span>+{g.points}</span>
            </li>
          ))}
      </ul>
      {knocks.length > 0 && (
        <p>{knocks.map((f) => `${who(f.by!)?.name} versenkt ${who(f.seat)?.name}`).join(" · ")}</p>
      )}
      {game.waiting && <p role="status">Warten auf Mitspieler: Es müssen mindestens zwei Handys verbunden sein.</p>}
    </section>
  );
}

function Finale({ game, online, again, lobby }: Pick<Props, "game" | "online" | "again" | "lobby">) {
  const { champions = [] } = game;
  const names = game.seats.filter((s) => champions.includes(s.seat)).map((s) => s.name);
  const ranking: IceSeat[] = [...game.seats].sort((a, b) => b.points - a.points || a.seat - b.seat);
  return (
    <section className="ic-card ic-end" aria-live="polite">
      <h2>{names.length > 1 ? `${listed.format(names)} teilen sich den Sieg!` : `${names[0]} gewinnt!`}</h2>
      <ol className="ic-gains">
        {ranking.map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)}>
            <span>{ranking.findIndex((r) => r.points === s.points) + 1}.</span>
            <Avatar id={s.character} />
            <strong>{s.name}</strong>
            <span>{s.points}</span>
          </li>
        ))}
      </ol>
      <div className="ic-options">
        <button className="ic-go" disabled={!online} onClick={again}>
          Revanche
        </button>
        <button disabled={!online} onClick={lobby}>
          Zur Spielauswahl
        </button>
      </div>
    </section>
  );
}
