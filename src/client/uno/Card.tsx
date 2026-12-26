// UNO: eine Karte als Canvas, für HUD, 2D-Tisch und Handy gleich gezeichnet wie am 3D-Tisch.
import { useLayoutEffect, useRef } from "react";
import type { ColorId, PublicEdition } from "../../shared/uno.ts";
import { cardImage, filesOf, paintBack, paintFace, useCardImages } from "./cardImages.ts";
import { useCardArt } from "./themes/cards.ts";

export function cardName(edition: PublicEdition, card: string, color?: ColorId) {
  const { name } = edition.cards[card];
  return color ? `${edition.colors[color].name} ${name}` : name;
}

type Sharp = { sharp?: number }; // Auflösung, 1 = 200 × 300 Pixel
const pixels = (sharp: number) => ({ width: Math.round(200 * sharp), height: Math.round(300 * sharp) });

export function UnoCard({ edition, card, color, sharp = 1 }: { edition: PublicEdition; card: string; color?: ColorId } & Sharp) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = useCardArt(edition.theme.plugin);
  const face = { id: card, color, def: edition.cards[card] };
  const files = useCardImages((all) => Object.values(filesOf(all, face)));
  const { full, motif } = filesOf(files, face);
  useLayoutEffect(() => {
    if (canvas.current) paintFace(art, canvas.current, face, edition, files);
  }, [art, card, color, edition.rev, sharp, cardImage(full), cardImage(motif)]);
  return <canvas ref={canvas} className="un-face" {...pixels(sharp)} role="img" aria-label={cardName(edition, card, color)} />;
}

export function UnoBack({ edition, sharp = 1 }: { edition: PublicEdition } & Sharp) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = useCardArt(edition.theme.plugin);
  const files = useCardImages(({ back }) => [back]);
  useLayoutEffect(() => {
    if (canvas.current) paintBack(art, canvas.current, edition, files);
  }, [art, edition.rev, sharp, cardImage(files.back)]);
  return <canvas ref={canvas} className="un-face" {...pixels(sharp)} aria-hidden="true" />;
}
