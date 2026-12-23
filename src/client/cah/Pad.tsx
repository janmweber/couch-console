import { useEffect, useState, type ReactNode } from "react";
import {
  capital,
  cleanText,
  maxInsider,
  maxText,
  reactionMs,
  reactions,
  type CahAction,
  type CahAuthor,
  type CahLang,
  type CahView,
} from "../../shared/cah.ts";
import { Sentence } from "./Card.tsx";
import { text as i18n } from "./i18n.ts";
import { reactionLabels } from "./Reactions.ts";

type Send = (action: CahAction) => void;
type Part = { game: CahView; ready: boolean; send: Send };
type Entry = { card: string } | { blank: string };

const time = (seconds: number) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");

export function CahPad({
  game,
  seat,
  online,
  send,
}: {
  game: CahView;
  seat: number;
  online: boolean;
  send: Send;
}) {
  const t = i18n(game.lang);
  const own = game.seats.find((p) => p.seat === seat);
  if (!game.me || !own) return <Wait title={t.title} text={t.nextMatchWait} />;
  if (game.paused) return <Wait title={t.pausedTitle} text={t.pausedText} />;

  const part = { game, send, ready: online };
  const vote = game.mode === "vote";
  const czar = game.seats.find((p) => p.seat === game.czar)?.name ?? t.czarFallback;
  const judge = !vote && seat === game.czar;
  const points = t.pointsLine(own.points);
  const react = <Reactions lang={game.lang} ready={online} send={send} />;
  const clock = game.clock && (
    <div className={"cah-clock" + (game.clock.left <= 10 ? " low" : "")} role="timer">
      {time(game.clock.left)}
    </div>
  );

  const screen = () => {
    switch (game.phase) {
      case "setup":
        return game.setup?.insider ? (
          <Insider game={game} ready={online} send={send} />
        ) : (
          <Wait title={t.title} text={t.setupWaitText} />
        );
      case "select":
        if (judge)
          return (
            <Wait title={t.youAreCzarTitle} text={t.youAreCzarText}>
              <Prompt game={game} />
            </Wait>
          );
        if (game.me!.submitted)
          return (
            <Wait title={t.submittedTitle} text={t.submittedText}>
              <Prompt game={game} answers={game.me!.submitted} />
            </Wait>
          );
        return <Choose key={game.round} {...part} />;
      case "reveal":
        if (judge) return <Reveal {...part} />;
        return (
          <Wait
            title={t.eyesOnTv}
            text={vote ? t.hostRevealsText : t.czarReadsPad(czar)}
          >
            {react}
          </Wait>
        );
      case "judge":
        if (judge) return <Judge key={game.round} {...part} />;
        if (vote && !game.me!.voted) return <Vote key={game.round} {...part} />;
        return (
          <Wait
            title={vote ? t.voteCastTitle : t.verdictTitle}
            text={vote ? t.waitOthers : t.czarDecides(czar)}
          >
            {react}
          </Wait>
        );
      case "result": {
        const winners = game.submissions.filter((s) => s.id && game.winners?.includes(s.id));
        const names = winners.map((s) => name(game, s.author) ?? "");
        const mine = winners.some((s) => s.author === seat);
        const title = mine
          ? t.youScored
          : names.length
            ? t.winnersPoint(names)
            : t.noPointTitle;
        const mock = winners.some((s) => s.author === "rando") ? t.randoRoundBanner : "";
        return (
          <Wait title={title} text={game.waiting ? t.waitingPlayers : mock || points}>
            {react}
            {judge && !game.waiting && (
              <button className="cah-go" disabled={!online} onClick={() => send({ type: "next" })}>
                {t.next}
              </button>
            )}
          </Wait>
        );
      }
      case "finished":
        return (
          <Wait
            title={game.champions?.includes(seat) ? t.wonTitle : t.lostTitle}
            text={game.champions?.includes("rando") ? t.randoChampPad : points}
          />
        );
    }
  };
  return (
    <>
      {clock}
      {screen()}
    </>
  );
}

const name = (game: CahView, author?: CahAuthor) =>
  author === "rando" ? "Rando" : game.seats.find((p) => p.seat === author)?.name;

function Wait({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="cah-wait">
      <div role="status">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Prompt({ game, answers }: { game: CahView; answers?: readonly string[] }) {
  return (
    <div className="cah-prompt" aria-live="polite">
      <Sentence black={game.black!.text} answers={answers} lang={game.lang} />
    </div>
  );
}

// Drei Reaktionen, danach kurze Pause (der Server erzwingt dieselben zwei Sekunden).
function Reactions({ lang, ready, send }: { lang: CahLang; ready: boolean; send: Send }) {
  const [cool, setCool] = useState(false);
  const t = i18n(lang);
  const labels = reactionLabels(lang);
  useEffect(() => {
    if (!cool) return;
    const timer = setTimeout(() => setCool(false), reactionMs);
    return () => clearTimeout(timer);
  }, [cool]);
  return (
    <div className={"cah-reacts" + (cool ? " cool" : "")} role="group" aria-label={t.reactionsAria}>
      {reactions.map((kind) => (
        <button
          key={kind}
          className="cah-react"
          disabled={!ready || cool}
          onClick={() => {
            send({ type: "react", kind });
            setCool(true);
          }}
        >
          {labels[kind]}
        </button>
      ))}
    </div>
  );
}

// Setup mit Insider-Karten: bis zu drei eigene weiße Karten anonym in den Stapel werfen.
function Insider({ game, ready, send }: Part) {
  const t = i18n(game.lang);
  const saved = game.me!.insider ?? [];
  const [draft, setDraft] = useState(() => Array.from({ length: maxInsider }, (_, i) => saved[i] ?? ""));
  const parsed = draft.map((text) => (text.trim() ? cleanText(text) : ""));
  const invalid = parsed.some((text) => text === undefined);
  const texts = parsed.filter((text): text is string => !!text);
  const same = JSON.stringify(texts) === JSON.stringify(saved);
  return (
    <div className="cah-wait">
      <div role="status">
        <h1>{t.insiderPadTitle}</h1>
        <p>{t.insiderPadText}</p>
      </div>
      <div className="cah-insider">
        {draft.map((text, i) => (
          <label key={i}>
            <input
              className="cah-field"
              value={text}
              maxLength={maxText * 2}
              placeholder={t.insiderPlaceholder(i + 1)}
              aria-invalid={parsed[i] === undefined}
              onChange={(e) => setDraft(draft.map((v, j) => (j === i ? e.target.value : v)))}
            />
            <span className={"cah-count" + (parsed[i] === undefined ? " bad" : "")}>
              {[...text.trim()].length}/{maxText}
            </span>
          </label>
        ))}
      </div>
      <button
        className="cah-go"
        disabled={!ready || invalid || same}
        onClick={() => send({ type: "insider", texts })}
      >
        {same ? (texts.length ? t.insiderSaved : t.insiderEmpty) : t.insiderSubmit}
      </button>
    </div>
  );
}

function Choose({ game, ready, send }: Part) {
  const t = i18n(game.lang);
  const [chosen, choose] = useState<Entry[]>([]);
  const [editing, edit] = useState(false);
  const [draft, setDraft] = useState("");
  const [asking, ask] = useState(false);
  const { pick } = game.black!;
  const { hand, blanks, mulligan } = game.me!;
  // Karten, die nach einem Hand-Reset nicht mehr da sind, fallen heraus.
  const entries = chosen.filter((e) => "blank" in e || hand.some((c) => c.id === e.card));
  const missing = pick - entries.length;
  const joker = entries.find((e): e is { blank: string } => "blank" in e);
  const cleaned = cleanText(draft);
  // Erneutes Antippen nimmt zurück; ist alles belegt, ersetzt die neue Karte die letzte.
  const toggle = (id: string) =>
    choose(
      entries.some((e) => "card" in e && e.card === id)
        ? entries.filter((e) => !("card" in e && e.card === id))
        : [...entries.slice(0, pick - 1), { card: id }],
    );
  const place = () => {
    if (cleaned === undefined) return;
    const rest = entries.filter((e) => !("blank" in e));
    choose([...rest.slice(0, pick - 1), { blank: cleaned }]);
    setDraft("");
    edit(false);
  };
  const texts = entries.map((e) => ("blank" in e ? e.blank : (hand.find((c) => c.id === e.card)?.text ?? "")));
  const numbered = (index: number) => (
    <span className="cah-num">{pick === 2 ? index + 1 : "✓"}</span>
  );
  return (
    <div className="cah-choose">
      <Prompt game={game} answers={texts} />
      <div className="cah-hand">
        {joker && (
          <button
            className="cah-option cah-joker"
            aria-pressed="true"
            disabled={!ready}
            onClick={() => choose(entries.filter((e) => !("blank" in e)))}
          >
            <span>{joker.blank}</span>
            {numbered(entries.indexOf(joker))}
          </button>
        )}
        {hand.map((card) => {
          const index = entries.findIndex((e) => "card" in e && e.card === card.id);
          return (
            <button
              key={card.id}
              className="cah-option"
              aria-pressed={index >= 0}
              disabled={!ready}
              onClick={() => toggle(card.id)}
            >
              <span>{capital(card.text)}</span>
              {index >= 0 && numbered(index)}
            </button>
          );
        })}
      </div>
      {blanks > 0 &&
        (editing ? (
          <div className="cah-tool">
            <input
              className="cah-field"
              autoFocus
              value={draft}
              maxLength={maxText * 2}
              placeholder={t.blankPlaceholder}
              aria-label={t.blankAria}
              onChange={(e) => setDraft(e.target.value)}
            />
            <span className={"cah-count" + (draft.trim() && cleaned === undefined ? " bad" : "")}>
              {[...draft.trim()].length}/{maxText}
            </span>
            <div className="cah-pair-buttons">
              <button className="cah-quiet" onClick={() => edit(false)}>
                {t.cancel}
              </button>
              <button className="cah-go" disabled={!ready || cleaned === undefined} onClick={place}>
                {t.insert}
              </button>
            </div>
          </div>
        ) : (
          <button className="cah-quiet cah-tool-button" disabled={!ready} onClick={() => edit(true)}>
            {t.blankLeft(blanks)}
          </button>
        ))}
      {mulligan &&
        (asking ? (
          <div className="cah-tool">
            <p>{t.mulliganConfirm}</p>
            <div className="cah-pair-buttons">
              <button className="cah-quiet" onClick={() => ask(false)}>
                {t.keep}
              </button>
              <button
                className="cah-go"
                disabled={!ready}
                onClick={() => {
                  ask(false);
                  choose([]);
                  send({ type: "mulligan" });
                }}
              >
                {t.swap}
              </button>
            </div>
          </div>
        ) : (
          <button className="cah-quiet cah-tool-button" disabled={!ready} onClick={() => ask(true)}>
            {t.mulliganButton}
          </button>
        ))}
      <button
        className="cah-go"
        disabled={!ready || missing > 0}
        onClick={() =>
          send({
            type: "submit",
            cards: entries.map((e) => ("blank" in e ? { blank: e.blank } : { card: e.card })),
          })
        }
      >
        {missing === 0 ? t.submit : missing === 1 ? t.oneMoreCard : t.pickTwoCards}
      </button>
    </div>
  );
}

function Reveal({ game, ready, send }: Part) {
  const t = i18n(game.lang);
  const opened = game.submissions.filter((s) => s.texts);
  const allOpen = opened.length === game.submissions.length;
  return (
    <div className="cah-choose">
      <p className="cah-hint">
        {opened.length ? t.readCard(opened.length, game.submissions.length) : t.readBlackFirst}
      </p>
      <div className="cah-read">
        <Prompt game={game} answers={opened.at(-1)?.texts} />
      </div>
      <button className="cah-go" disabled={!ready} onClick={() => send({ type: "reveal" })}>
        {allOpen ? t.toVerdict : t.revealNext}
      </button>
    </div>
  );
}

function Judge({ game, ready, send }: Part) {
  const t = i18n(game.lang);
  const [chosen, choose] = useState<string>();
  return (
    <div className="cah-choose">
      <Prompt game={game} answers={game.submissions.find((s) => s.id === chosen)?.texts} />
      <div className="cah-hand">
        {game.submissions.map((s, i) => (
          <button
            key={s.id}
            className="cah-option"
            aria-pressed={chosen === s.id}
            disabled={!ready}
            onClick={() => choose(s.id)}
          >
            <span className="cah-num">{i + 1}</span>
            <span>{s.texts?.map(capital).join(" / ")}</span>
          </button>
        ))}
      </div>
      <button
        className="cah-go"
        disabled={!ready || !chosen}
        onClick={() => chosen && send({ type: "pick", submission: chosen })}
      >
        {chosen ? t.crownWinner : t.chooseWinner}
      </button>
    </div>
  );
}

// Demokratie: anonym abstimmen, die eigene Karte ist gesperrt (der Server lehnt sie ebenfalls ab).
function Vote({ game, ready, send }: Part) {
  const t = i18n(game.lang);
  const [chosen, choose] = useState<string>();
  const own = game.me!.own;
  return (
    <div className="cah-choose">
      <Prompt game={game} answers={game.submissions.find((s) => s.id === chosen)?.texts} />
      <div className="cah-hand">
        {game.submissions.map((s, i) => (
          <button
            key={s.id}
            className="cah-option"
            aria-pressed={chosen === s.id}
            disabled={!ready || s.id === own}
            onClick={() => choose(s.id)}
          >
            <span className="cah-num">{i + 1}</span>
            <span>{s.texts?.map(capital).join(" / ")}</span>
            {s.id === own && <span className="cah-own">{t.ownCard}</span>}
          </button>
        ))}
      </div>
      <button
        className="cah-go"
        disabled={!ready || !chosen}
        onClick={() => chosen && send({ type: "pick", submission: chosen })}
      >
        {chosen ? t.castVote : t.chooseFavorite}
      </button>
    </div>
  );
}
