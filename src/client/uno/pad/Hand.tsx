// UNO: die eigenen Karten. Finger auflegen hebt eine Karte hervor, wischen wechselt sie, loslassen legt sie, wegziehen
// bricht ab. So sind auch viele überlappende Karten sicher zu treffen. Tastatur: Pfeile und Enter.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { HandCard, PublicEdition } from "../../../shared/uno.ts";
import { cardName, UnoCard } from "../Card.tsx";
import { cardLift, layoutHand, manyCards } from "./layout.ts";

const stickPx = 7; // so weit darf der Finger über den Rand der gehaltenen Karte rutschen, ohne dass sie wechselt

export function Hand({
  edition,
  hand,
  playable,
  jumpable,
  choosing,
  disabled,
  play,
}: {
  edition: PublicEdition;
  hand: HandCard[];
  playable: number[];
  jumpable: number[]; // zum Dazwischenwerfen, außer der Reihe
  choosing: boolean; // eigener Zug: Karten, die nicht passen, werden dunkel
  disabled: boolean;
  play: (card: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [held, setHeld] = useState<number>();
  const [touching, setTouching] = useState<"left" | "right">(); // auf welcher Hälfte der Finger liegt
  const finger = useRef<number>(undefined);
  useEffect(() => {
    const el = box.current!;
    const watch = new ResizeObserver(() => setArea({ width: el.clientWidth, height: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const { size, spots } = useMemo(() => layoutHand(hand, area.width, area.height), [hand, area]);
  const fits = (card: number) => playable.includes(card) || jumpable.includes(card);

  // Gerechnet wird mit der ruhenden Lage: Die hervorgehobene Karte verdeckt ihre Nachbarn sonst beim Wischen.
  function cardAt(px: number, py: number): number | undefined {
    const hits = spots.filter(({ card, x, y }) => {
      const raised = fits(card.id) ? cardLift : 0;
      return px >= x && px <= x + size && py >= y - raised && py <= y + size * 1.5;
    });
    return hits.at(-1)?.card.id; // spätere Karten liegen oben
  }
  // Von eng liegenden Karten sind nur schmale Streifen zu sehen. Beim Abheben rollt der Finger ein Stück, deshalb bleibt
  // die gehaltene Karte noch ein paar Pixel neben ihrem Streifen gewählt.
  const heldNow = useRef<number>(undefined);
  function under({ clientX, clientY }: PointerEvent): number | undefined {
    const { left, top } = box.current!.getBoundingClientRect();
    const [px, py] = [clientX - left, clientY - top];
    const found = cardAt(px, py);
    const kept = heldNow.current;
    const near = [[stickPx, 0], [-stickPx, 0], [0, stickPx], [0, -stickPx]];
    return kept !== undefined && found !== kept && near.some(([dx, dy]) => cardAt(px + dx, py + dy) === kept) ? kept : found;
  }
  function hold(card?: number) {
    heldNow.current = card;
    setHeld(card);
  }
  function release(e: PointerEvent, commit: boolean) {
    if (finger.current !== e.pointerId) return;
    finger.current = undefined;
    const card = commit ? under(e) : undefined;
    hold();
    setTouching(undefined);
    if (card !== undefined && fits(card)) play(card);
  }
  function onKeyDown(e: KeyboardEvent) {
    const at = spots.findIndex(({ card }) => card.id === held);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (step && spots.length) hold(spots[at < 0 ? 0 : (at + step + spots.length) % spots.length].card.id);
    else if (e.key === "Enter" && held !== undefined && fits(held)) play(held);
    else return;
    e.preventDefault();
  }
  const current = spots.find(({ card }) => card.id === held)?.card;
  function follow(e: PointerEvent) {
    const { left, width } = box.current!.getBoundingClientRect();
    hold(under(e));
    setTouching(e.clientX - left < width / 2 ? "left" : "right");
  }
  return (
    <div
      ref={box}
      className="un-hand"
      role="group"
      aria-label="Deine Karten"
      tabIndex={0}
      data-choosing={choosing || undefined}
      style={{ "--w": size + "px" } as CSSProperties}
      onKeyDown={disabled ? undefined : onKeyDown}
      onBlur={() => finger.current === undefined && hold()}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0 || finger.current !== undefined) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        hold();
        follow(e);
      }}
      onPointerMove={(e) => finger.current === e.pointerId && follow(e)}
      onPointerUp={(e) => release(e, !disabled)}
      onPointerCancel={(e) => release(e, false)}
    >
      {spots.map(({ card, x, y }) => (
        <div
          key={card.id}
          className="un-card"
          data-on={playable.includes(card.id) || undefined}
          data-jump={jumpable.includes(card.id) || undefined}
          data-held={card.id === held || undefined}
          style={{ left: x, top: y }}
        >
          <UnoCard edition={edition} card={card.card} color={card.color} />
        </div>
      ))}
      {/* Bei vielen Karten verdeckt der Finger die gewählte. Sie steht dann groß auf der anderen Seite. */}
      {touching && current && hand.length > manyCards && (
        <div className="un-peek" data-side={touching === "left" ? "right" : "left"} data-fits={fits(current.id) || undefined} aria-hidden="true">
          <UnoCard edition={edition} card={current.card} color={current.color} />
          <span>{fits(current.id) ? "Loslassen legt" : "Passt nicht"}</span>
        </div>
      )}
      <span className="un-sr" aria-live="polite">
        {current && cardName(edition, current.card, current.color) + (fits(current.id) ? "" : ", passt gerade nicht")}
      </span>
    </div>
  );
}
