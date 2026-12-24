import { QuizStudio } from "./studio/QuizStudio.tsx";
import { Estimate } from "./Estimate.tsx";
import { BotTag } from "./BotTag.tsx";
import { rounds, type QuizState, type Player } from "../shared/protocol.ts";

function Question({
  game,
  answer,
  available,
}: {
  game: QuizState;
  answer?: (i: number) => void;
  available?: boolean;
}) {
  const open = game.phase === "question";
  const locked = !available || !open;
  const all = game.scores.every((p) => p.answered);
  return (
    <>
      <div className="quiz-meta">
        <small>
          Frage {game.round} / {rounds}
        </small>
        <strong>{open ? game.seconds + " s" : "Auflösung"}</strong>
      </div>
      <progress max={15} value={game.seconds} aria-label="Verbleibende Zeit" />
      <div className="quiz-topic">{game.category}</div>
      <h1>{game.question}</h1>
      <div className="answers">
        {game.options.map((text, i) => {
          const selected = game.choice === i;
          const correct = game.correct === i;
          const style =
            "option " + (correct ? "correct" : selected ? "selected" : "");
          const label = (
            <>
              <b>{"ABCD"[i]}</b>
              {text}
              {correct ? " ✓" : selected ? " •" : ""}
            </>
          );
          return answer ? (
            <button
              key={i}
              className={style}
              disabled={locked}
              aria-pressed={selected}
              onClick={() => answer(i)}
            >
              {label}
            </button>
          ) : (
            <div key={i} className={style}>
              {label}
            </div>
          );
        })}
      </div>
      <p aria-live="polite">
        {answer
          ? open
            ? game.choice === undefined
              ? "Wähle eine Antwort."
              : all
                ? "Alle haben geantwortet – letzte Chance zum Ändern!"
                : "Antwort gespeichert – du kannst sie noch ändern."
            : game.choice === undefined
              ? "Zeit abgelaufen"
              : game.choice === game.correct
                ? "Richtig! +1 Punkt"
                : "Leider falsch"
          : open
            ? all
              ? "Alle haben geantwortet – letzte Änderungen!"
              : game.scores.filter((p) => p.answered).length +
                " von " +
                game.scores.length +
                " haben geantwortet"
            : "Richtig ist " + game.options[game.correct!]}
      </p>
    </>
  );
}

function Result({ game }: { game: QuizState }) {
  const best = Math.max(...game.scores.map((p) => p.points));
  const leaders = game.scores.filter((p) => p.points === best);
  return (
    <>
      <small>
        {game.mode === "estimate" ? "Schätzspiel" : "Quizduell"} · Endstand
      </small>
      <h1>
        {leaders.length === 1 ? leaders[0].name + " gewinnt!" : "Gleichstand!"}
      </h1>
      <p>
        {leaders.map((p) => p.name).join(" · ")} · {best} / {rounds} Punkte
      </p>
    </>
  );
}

export function QuizScreen({
  game,
  players,
  rematch,
}: {
  game: QuizState;
  players: Player[];
  rematch: () => void;
}) {
  const done = game.phase === "finished";
  const ready = players.filter((p) => p.online).length;
  return (
    <div className={game.mode === "quiz" ? "show" : "lobby quiz-layout"}>
      {game.mode === "quiz" && (
        <QuizStudio key={game.id} game={game} players={players} />
      )}
      <section className="quiz">
        {done ? (
          <>
            <Result game={game} />
            <button disabled={ready < 2} onClick={rematch}>
              {ready < 2 ? "Zwei Spieler benötigt" : "Revanche starten"}
            </button>
          </>
        ) : game.mode === "estimate" ? (
          <Estimate game={game} />
        ) : (
          <Question game={game} />
        )}
      </section>
      {game.mode === "estimate" && (
        <section className="list">
          <h2>
            Tipps <span>Punkte</span>
          </h2>
          <ol>
            {[...game.scores]
              .sort((a, b) => b.points - a.points)
              .map((p) => (
                <li key={p.seat}>
                  <b>{p.seat}</b>
                  <strong>
                    {p.name}
                    <BotTag seat={p.seat} />
                    {!done && p.guess !== undefined && (
                      <div>{p.guess.toLocaleString("de-DE")}</div>
                    )}
                  </strong>
                  {!done && (
                    <span>
                      {game.phase === "reveal"
                        ? p.right
                          ? "+1"
                          : "–"
                        : p.answered
                          ? "✓"
                          : players.find((x) => x.seat === p.seat)?.online
                            ? "…"
                            : "Offline"}
                    </span>
                  )}
                  <b>{p.points}</b>
                </li>
              ))}
          </ol>
        </section>
      )}
    </div>
  );
}
export function QuizPad({
  game,
  seat,
  available,
  answer,
}: {
  game: QuizState;
  seat: number;
  available: boolean;
  answer: (i: number) => void;
}) {
  const me = game.scores.find((p) => p.seat === seat);
  return (
    <section className="quiz card">
      {!me ? (
        <p>Du bist bei der nächsten Partie dabei.</p>
      ) : (
        <>
          {game.phase === "finished" ? (
            <Result game={game} />
          ) : game.mode === "estimate" ? (
            <Estimate
              game={game}
              seat={seat}
              answer={answer}
              available={available}
            />
          ) : (
            <Question game={game} answer={answer} available={available} />
          )}
          <small>
            {me.name} · Punkte {me.points}
          </small>
        </>
      )}
    </section>
  );
}
