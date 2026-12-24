import { useState } from "react";
import { rounds, type Player, type QuizState } from "../../shared/protocol.ts";
import { champions, Clock, PadHead, Ranks, Wait } from "../show/parts.tsx";

type Props = { game: QuizState; player: Player; online: boolean; answer: (choice: number) => void };

export function QuizPad(props: Props) {
  const { game, player } = props;
  const me = game.scores.find((p) => p.seat === player.seat);
  return (
    <>
      <PadHead player={player} points={game.phase === "setup" ? undefined : me?.points} />
      <Body {...props} me={me} />
    </>
  );
}

function Body({ me, ...props }: Props & { me?: QuizState["scores"][number] }) {
  const { game } = props;
  const estimate = game.mode === "estimate";
  if (game.phase === "setup") return <Wait title={estimate ? "Schätzspiel" : "Quizduell"} text="Gleich geht’s los." />;
  if (!me) return <Wait title="Du schaust zu" text="Du bist bei der nächsten Partie dabei." />;
  if (game.phase === "finished") {
    const first = champions(game.scores);
    const won = first.includes(me);
    return (
      <Wait
        title={!won ? "Partie vorbei" : first.length > 1 ? "Geteilter Sieg!" : "Du hast gewonnen!"}
        text={`${me.points} von ${rounds} Punkten`}
      >
        <Ranks scores={game.scores} />
      </Wait>
    );
  }
  return (
    <div className="quiz-play">
      <div className="quiz-bar">
        <span>
          Frage {game.round} von {rounds}
        </span>
        {game.phase === "question" ? <Clock seconds={game.seconds} /> : <span>Auflösung</span>}
      </div>
      <h1>{game.question}</h1>
      {estimate ? <Guess key={game.round} {...props} right={me.right} /> : <Options {...props} />}
    </div>
  );
}

function Options({ game, online, answer }: Props) {
  const open = game.phase === "question";
  const { choice, correct } = game;
  const status = open
    ? choice === undefined
      ? "Wähle eine Antwort."
      : game.scores.every((p) => p.answered)
        ? "Alle haben geantwortet. Letzte Chance zum Ändern!"
        : "Gespeichert. Du kannst noch ändern."
    : choice === undefined
      ? "Zeit abgelaufen"
      : choice === correct
        ? "Richtig! +1 Punkt"
        : "Leider falsch";
  return (
    <>
      <div className="quiz-options">
        {game.options.map((text, i) => {
          const mark = correct === i ? " correct" : choice !== i ? "" : open ? " selected" : " wrong";
          return (
            <button
              key={i}
              className={"quiz-option" + mark + (!open && !mark ? " dim" : "")}
              disabled={!online || !open}
              aria-pressed={choice === i}
              onClick={() => answer(i)}
            >
              <span className="quiz-letter">{"ABCD"[i]}</span>
              <span>{text}</span>
              {mark && <span className="quiz-tick">{mark === " wrong" ? "✕" : mark === " correct" ? "✓" : "●"}</span>}
            </button>
          );
        })}
      </div>
      <p className="show-status" role="status">
        {status}
      </p>
    </>
  );
}

function Guess({ game, online, answer, right }: Props & { right?: boolean }) {
  const [text, setText] = useState("");
  const { choice, correct } = game;
  const open = game.phase === "question";
  const valid = /^[0-9]{1,9}$/.test(text);
  if (open && choice === undefined)
    return (
      <form
        className="quiz-entry"
        onSubmit={(event) => {
          event.preventDefault();
          if (online && valid) answer(Number(text));
        }}
      >
        <div>
          <input
            value={text}
            inputMode="numeric"
            maxLength={9}
            autoComplete="off"
            enterKeyHint="send"
            aria-label="Dein Tipp"
            placeholder="Deine Zahl"
            onChange={(event) => setText(event.target.value.replace(/\D/g, ""))}
          />
          <button className="show-go" disabled={!online || !valid}>
            Tippen
          </button>
        </div>
        <p className="show-status">Ein Versuch. Wer am nächsten liegt, punktet.</p>
      </form>
    );
  return (
    <div className="quiz-verdict" role="status">
      <p>
        {choice === undefined ? "Kein Tipp" : "Dein Tipp"}
        {choice !== undefined && <strong>{choice.toLocaleString("de-DE")}</strong>}
      </p>
      {!open && (
        <p>
          Lösung <strong>{correct?.toLocaleString("de-DE")}</strong>
        </p>
      )}
      <p className={"show-status" + (right ? " good" : "")}>
        {open
          ? "Tipp gespeichert"
          : right
            ? "Am nächsten! +1 Punkt"
            : choice === undefined
              ? "Zeit abgelaufen"
              : `Um ${Math.abs(choice - correct!).toLocaleString("de-DE")} daneben`}
      </p>
    </div>
  );
}
