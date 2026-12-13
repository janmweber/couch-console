import { rounds, type QuizState } from "../shared/protocol.ts";

export function Estimate({
  game,
  answer,
  available,
  seat,
}: {
  game: QuizState;
  answer?: (i: number) => void;
  available?: boolean;
  seat?: number;
}) {
  const open = game.phase === "question";
  const me = game.scores.find((p) => p.seat === seat);
  const count = game.scores.filter((p) => p.answered).length;
  return (
    <>
      <div className="quiz-meta">
        <small>
          Schätzung {game.round} / {rounds}
        </small>
        <strong>{open ? game.seconds + " s" : "Auflösung"}</strong>
      </div>
      <progress max={15} value={game.seconds} aria-label="Verbleibende Zeit" />
      <h1>{game.question}</h1>
      {!open && (
        <div className="solution">
          Lösung <strong>{game.correct?.toLocaleString("de-DE")}</strong>
        </div>
      )}
      {answer ? (
        <>
          {open && game.choice === undefined ? (
            <form
              key={game.round}
              onSubmit={(event) => {
                event.preventDefault();
                const value = new FormData(event.currentTarget).get("guess");
                if (
                  available &&
                  typeof value === "string" &&
                  /^[0-9]{1,9}$/.test(value)
                )
                  answer(Number(value));
              }}
            >
              <label>
                Dein Tipp
                <input
                  name="guess"
                  inputMode="numeric"
                  pattern="[0-9]{1,9}"
                  required
                  maxLength={9}
                  placeholder="Ganze Zahl ab 0"
                  title="Ganze Zahl mit bis zu neun Ziffern"
                  autoComplete="off"
                />
              </label>
              <button disabled={!available}>Tipp abgeben</button>
            </form>
          ) : (
            <p>
              {game.choice === undefined
                ? "Kein Tipp"
                : "Dein Tipp · " + game.choice.toLocaleString("de-DE")}
            </p>
          )}
          <p aria-live="polite">
            {open
              ? game.choice === undefined
                ? "Wer am nächsten liegt, punktet."
                : "Tipp gespeichert"
              : me?.right
                ? "Am nächsten! +1 Punkt"
                : game.choice === undefined
                  ? "Zeit abgelaufen"
                  : "Um " +
                    Math.abs(game.choice - game.correct!).toLocaleString(
                      "de-DE",
                    ) +
                    " daneben"}
          </p>
        </>
      ) : (
        <p>
          {open
            ? count + " von " + game.scores.length + " Tipps abgegeben"
            : count === 0
              ? "Keine Tipps abgegeben"
              : game.scores
                  .filter((p) => p.right)
                  .map((p) => p.name)
                  .join(" · ") + " +1"}
        </p>
      )}
    </>
  );
}
