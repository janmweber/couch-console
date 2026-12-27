// Augen auf!: Fernsehbild (Spec 1.1 und 4.1).
import type { EyesAction, EyesView } from "../../shared/eyes.ts";
import { roundOptions, rushMs } from "../../shared/eyes.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { useLeft } from "./clock.ts";
import { isLong, OptionFace, ranking, seatStyle, tileOf } from "./parts.tsx";
import { useEyesSound } from "./sound.ts";
import Stage from "./Stage.tsx";

type Props = {
  game: EyesView;
  online: boolean;
  send: (action: EyesAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

const listed = new Intl.ListFormat("de");

export function EyesScreen(props: Props) {
  const { game, online, send } = props;
  const { phase } = game;
  useEyesSound(game, online);
  return (
    <>
      {/* Die Bühne hängt schon im Setup, damit die 3D-Szene rechtzeitig geladen ist. */}
      <Stage game={game} online={online} send={send} />
      {(phase === "watch" || phase === "answer" || phase === "reveal") && (
        <p className="ey-round">{game.finale ? "Finale" : `Runde ${game.round} von ${game.rounds}`}</p>
      )}
      {phase === "setup" && <Setup {...props} />}
      {phase === "intro" && (
        <section key={game.step} className="ey-intro" role="status">
          <h1>{game.finale ? "Finale" : `Runde ${game.round} von ${game.rounds}`}</h1>
          <p>{game.finale ? "Doppelte Punkte. Augen auf!" : "Augen auf!"}</p>
        </section>
      )}
      {phase === "watch" && game.stage?.beat === "cut" && (
        <section className="ey-intro" role="status">
          <h1>Und jetzt?</h1>
          <p>Schau noch einmal genau hin!</p>
        </section>
      )}
      {phase === "answer" && <Question game={game} online={online} />}
      {phase === "reveal" && <Reveal game={game} />}
      {phase === "finished" && <Finale {...props} />}
      {(game.paused || !online) && (
        <div className="ey-lost" role="status">
          {online ? "Pause – kein Handy verbunden" : "Verbindung unterbrochen"}
        </div>
      )}
    </>
  );
}

function Setup({ game, online, send, back }: Props) {
  return (
    <div className="ey-setup">
      <h1>Augen auf!</h1>
      <p>Merk dir alles. Gefragt wird erst, wenn der Vorhang fällt.</p>
      <ul className="ey-crew">
        {game.seats.map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)} data-off={!s.online || undefined}>
            <Avatar id={s.character} seat={s.seat} />
            <strong>
              {s.name}
              <BotTag seat={s.seat} />
            </strong>
          </li>
        ))}
      </ul>
      <div className="ey-options" role="group" aria-label="Anzahl der Runden">
        {roundOptions.map((rounds) => (
          <button key={rounds} disabled={!online} aria-pressed={game.rounds === rounds} onClick={() => send({ type: "setup", rounds })}>
            {rounds} Runden
          </button>
        ))}
      </div>
      <p className="ey-problem" role="status">
        {game.problem}
      </p>
      <div className="ey-options">
        <button className="ey-quiet" disabled={!online} onClick={back}>
          Zurück
        </button>
        <button className="ey-go" disabled={!online || !!game.problem} onClick={() => send({ type: "begin" })}>
          Los geht’s
        </button>
      </div>
    </div>
  );
}

function Question({ game, online }: Pick<Props, "game" | "online">) {
  const left = useLeft(game, online) ?? 0;
  const { ask } = game;
  if (!ask) return null;
  return (
    <section className="ey-question">
      <div className="ey-head">
        <h1 role="status">{ask.text}</h1>
        <span className="ey-clock" role="timer" data-low={left <= rushMs || undefined}>
          {Math.ceil(left / 1000)}
        </span>
      </div>
      <ol className="ey-tiles">
        {ask.options.map((option, i) => (
          <li key={i} data-tile={tileOf(i, ask.options)} data-long={isLong(option)}>
            <OptionFace option={option} index={i} />
          </li>
        ))}
      </ol>
      <ul className="ey-chips" aria-label="Wer schon geantwortet hat">
        {game.seats.map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)} data-done={s.locked || undefined} data-off={!s.online || undefined}>
            <Avatar id={s.character} seat={s.seat} />
            <strong>
              {s.name}
              <BotTag seat={s.seat} />
            </strong>
            <span>{s.locked ? "✓" : s.online ? "…" : "getrennt"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Reveal({ game }: Pick<Props, "game">) {
  const { ask, reveal } = game;
  if (!ask || !reveal) return null;
  const { settled } = reveal;
  const gain = (seat: number) => reveal.answers.find((a) => a.seat === seat)?.points ?? 0;
  return (
    <section className="ey-reveal" aria-live="polite" data-settled={settled || undefined}>
      <h2>{ask.text}</h2>
      <ol className="ey-tiles">
        {ask.options.map((option, i) => (
          <li key={i} data-tile={tileOf(i, ask.options)} data-long={isLong(option)} data-right={(settled && i === reveal.correct) || undefined}>
            <OptionFace option={option} index={i} />
            {settled && i === reveal.correct && (
              <span className="ey-picked" aria-hidden="true">
                {game.seats
                  .filter((s) => reveal.answers.some((a) => a.seat === s.seat && a.choice === i))
                  .map((s) => (
                    <Avatar key={s.seat} id={s.character} seat={s.seat} />
                  ))}
              </span>
            )}
          </li>
        ))}
      </ol>
      <ul className="ey-chips">
        {ranking(game).map((s) => {
          const choice = reveal.answers.find((a) => a.seat === s.seat)?.choice;
          return (
            <li key={s.seat} style={seatStyle(s.seat)} data-done={(settled && gain(s.seat) > 0) || undefined}>
              <Avatar id={s.character} seat={s.seat} />
              <strong>
                {s.name}
                <BotTag seat={s.seat} />
              </strong>
              <span className="ey-letter">{choice === undefined ? "–" : "ABCD"[choice]}</span>
              <span>{settled && gain(s.seat) > 0 ? "+" + gain(s.seat) : s.points}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Finale({ game, online, again, lobby }: Props) {
  const names = game.seats.filter((s) => game.champions?.includes(s.seat)).map((s) => s.name);
  const ready = game.seats.filter((s) => s.online).length;
  return (
    <section className="ey-end" aria-live="polite">
      <h1>{names.length > 1 ? `${listed.format(names)} teilen sich den Sieg!` : `${names[0]} gewinnt!`}</h1>
      <ol>
        {ranking(game).map((s) => (
          <li key={s.seat} style={seatStyle(s.seat)}>
            <span>{s.place}.</span>
            <Avatar id={s.character} seat={s.seat} />
            <strong>
              {s.name}
              <BotTag seat={s.seat} />
            </strong>
            <span>{s.points}</span>
          </li>
        ))}
      </ol>
      <div className="ey-options">
        <button disabled={!online} onClick={lobby}>
          Zur Spielauswahl
        </button>
        <button className="ey-go" disabled={!online || ready < 2} onClick={again}>
          Nochmal
        </button>
      </div>
    </section>
  );
}
