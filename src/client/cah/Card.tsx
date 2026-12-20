import type { CSSProperties } from "react";
import { capital, fill, type CahLang } from "../../shared/cah.ts";
import { text as i18n } from "./i18n.ts";

// Je länger der Text, desto kleiner die Schrift (cah.css, .len-0 bis .len-3).
const size = (length: number) =>
  "len-" + (length > 110 ? 3 : length > 75 ? 2 : length > 40 ? 1 : 0);

// Längstes Wort: begrenzt die Schrift auf der Bühne, damit nichts mitten im Wort umbricht.
const word = (text: string) =>
  ({ "--word": Math.max(...text.split(/[\s-]+/).map((w) => w.length)) }) as CSSProperties;

// Satz der schwarzen Karte; leere Lücken erscheinen als Strich.
// Das Satzzeichen nach einer Lücke bleibt mit ihr in einer Zeile.
const stick = /^[.,:;!?“”"„'’)]+/;
export function Sentence({
  black,
  answers,
  lang = "de",
}: {
  black: string;
  answers?: readonly string[];
  lang?: CahLang;
}) {
  const parts = fill(black, answers);
  const gapLabel = i18n(lang).gapLabel;
  return (
    <>
      {parts.map((part, i) => {
        if (!part.gap) {
          const lead = parts[i - 1]?.gap ? stick.exec(part.text)?.[0] ?? "" : "";
          return lead.length === part.text.length ? null : <span key={i}>{part.text.slice(lead.length)}</span>;
        }
        const next = parts[i + 1];
        const lead = next && !next.gap ? stick.exec(next.text)?.[0] ?? "" : "";
        return (
          <span key={i} className="cah-glue">
            {part.text ? (
              <mark>{part.text}</mark>
            ) : (
              <span className="cah-gap" role="img" aria-label={gapLabel} />
            )}
            {lead}
          </span>
        );
      })}
    </>
  );
}

export function BlackCard({
  text,
  pick,
  lang = "de",
}: {
  text: string;
  pick: 1 | 2;
  lang?: CahLang;
}) {
  const t = i18n(lang);
  return (
    <div className={"cah-card cah-black " + size(text.length)} style={word(text)}>
      <div className="cah-text">
        <Sentence black={text} lang={lang} />
      </div>
      <div className="cah-foot">{pick === 2 ? t.pickTwoFoot : t.title}</div>
    </div>
  );
}

// Eine Einreichung: eine oder zwei Antworten auf einer weißen Karte.
export function WhiteCard({ texts, flip }: { texts: readonly string[]; flip?: boolean }) {
  const length = texts.reduce((sum, text) => sum + text.length, 0);
  return (
    <div
      className={"cah-card cah-white " + size(length) + (texts.length > 1 ? " cah-pair" : "") + (flip ? " cah-flip" : "")}
      style={word(texts.join(" "))}
    >
      {texts.map((text, i) => (
        <div className="cah-text" key={i}>
          {texts.length > 1 && <span className="cah-num">{i + 1}</span>}
          {capital(text)}
        </div>
      ))}
    </div>
  );
}
