import { categories, rounds, type Player, type QuizAction, type QuizState } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Clock, Encore, hue, Ranks, Setup, verdict } from "../show/parts.tsx";
import { QuizStudio } from "../studio/QuizStudio.tsx";

type Props = {
  game: QuizState;
  players: Player[];
  online: boolean;
  send: (action: QuizAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

export function QuizScreen(props: Props) {
  const { game, players } = props;
  if (game.phase === "setup") return <Before {...props} />;
  const estimate = game.mode === "estimate";
  if (game.phase === "finished")
    return (
      <>
        {!estimate && <QuizStudio key={game.id} game={game} players={players} />}
        <div className="quiz-finale">
          <h1 role="status">{verdict(game.scores)}</h1>
          <Ranks scores={game.scores} players={players} />
          <Encore label="Revanche" {...props} />
        </div>
      </>
    );
  return (
    <>
      <div className="quiz-top">
        <span>
          Frage {game.round} von {rounds}
        </span>
        <span>{game.category}</span>
        {game.phase === "question" ? <Clock seconds={game.seconds} /> : <span>Auflösung</span>}
      </div>
      {estimate ? <Estimate {...props} /> : <Question {...props} />}
    </>
  );
}

function Before({ game, players, online, send, back }: Props) {
  const topics = game.topics ?? [];
  const estimate = game.mode === "estimate";
  return (
    <Setup
      title={estimate ? "Schätzspiel" : "Quizduell"}
      tagline={
        estimate
          ? "Fünf Fragen mit Zahlen als Lösung. Wer am nächsten liegt, bekommt den Punkt."
          : "Fünf Fragen, je 15 Sekunden. Jede richtige Antwort bringt einen Punkt."
      }
      players={players}
      online={online}
      back={back}
      begin={() => send({ type: "begin" })}
    >
      {!estimate && (
        <div className="show-group" role="group" aria-label="Themen">
          <h2>Themen</h2>
          <button
            className="show-chip"
            aria-pressed={!topics.length}
            disabled={!online}
            onClick={() => send({ type: "setup", topics: [] })}
          >
            Alles gemischt
          </button>
          {categories.map((topic) => (
            <button
              key={topic}
              className="show-chip"
              aria-pressed={topics.includes(topic)}
              disabled={!online}
              onClick={() =>
                send({
                  type: "setup",
                  topics: topics.includes(topic) ? topics.filter((t) => t !== topic) : [...topics, topic],
                })
              }
            >
              {topic}
            </button>
          ))}
        </div>
      )}
    </Setup>
  );
}

function Question({ game, players }: Props) {
  const open = game.phase === "question";
  const answered = game.scores.filter((p) => p.answered).length;
  const all = answered === game.scores.length;
  return (
    <>
      <QuizStudio key={game.id} game={game} players={players} />
      <div className="quiz-board">
        <h1>{game.question}</h1>
        <div className="quiz-options">
          {game.options.map((text, i) => (
            <div key={i} className={"quiz-option" + (open ? "" : game.correct === i ? " correct" : " dim")}>
              <span className="quiz-letter">{"ABCD"[i]}</span>
              <span>{text}</span>
              {game.correct === i && (
                <span className="quiz-tick" role="img" aria-label="richtig">
                  ✓
                </span>
              )}
            </div>
          ))}
        </div>
        <p className="show-status" role="status">
          {!open
            ? "Richtig ist: " + game.options[game.correct!]
            : all
              ? "Alle haben geantwortet. Letzte Chance zum Ändern!"
              : `${answered} von ${game.scores.length} haben geantwortet`}
        </p>
      </div>
    </>
  );
}

function Estimate({ game, players }: Props) {
  const open = game.phase === "question";
  const answered = game.scores.filter((p) => p.answered).length;
  return (
    <div className="quiz-estimate">
      <h1>{game.question}</h1>
      <p className="quiz-solution" role="status">
        {open ? (
          `${answered} von ${game.scores.length} Tipps abgegeben`
        ) : (
          <>
            Lösung <strong>{game.correct?.toLocaleString("de-DE")}</strong>
          </>
        )}
      </p>
      <ul className="quiz-tips">
        {game.scores.map((p) => {
          const player = players[p.seat - 1];
          return (
            <li
              key={p.seat}
              className={"show-plate" + (player.online ? "" : " off") + (p.right ? " hit" : "")}
              style={hue(p.seat)}
            >
              <Avatar id={player.character} seat={player.seat} />
              <div>
                <span className="show-name">
                  {p.name}
                  <BotTag seat={p.seat} />
                </span>
                <span className="quiz-tip">
                  {!open
                    ? (p.guess?.toLocaleString("de-DE") ?? "kein Tipp")
                    : p.answered
                      ? "✓ Tipp steht"
                      : player.online
                        ? "überlegt …"
                        : "offline"}
                </span>
              </div>
              <strong>{p.right ? "+1" : p.points}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
