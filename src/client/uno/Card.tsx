// UNO: eine Karte als Canvas, für HUD und Handy gleich gezeichnet wie am 3D-Tisch.
import { useLayoutEffect, useRef } from "react";
import type { ColorId, PublicEdition } from "../../shared/uno.ts";
import { useCardArt } from "./themes/cards.ts";

export function cardName(edition: PublicEdition, card: string, color?: ColorId) {
  const { name } = edition.cards[card];
  return color ? `${edition.colors[color].name} ${name}` : name;
}

export function UnoCard({ edition, card, color, sharp = 1 }: { edition: PublicEdition; card: string; color?: ColorId; sharp?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = useCardArt(edition.theme.plugin);
  useLayoutEffect(() => {
    if (canvas.current) art.renderCardFace(canvas.current, { id: card, color, def: edition.cards[card] }, edition);
  }, [art, card, color, edition.rev, sharp]);
  return (
    <canvas
      ref={canvas}
      className="un-face"
      width={Math.round(200 * sharp)}
      height={Math.round(300 * sharp)}
      role="img"
      aria-label={cardName(edition, card, color)}
    />
  );
}
