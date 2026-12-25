import { looks, type BlastView } from "../../shared/blast.ts";

export const seatOf = (game: BlastView, seat?: number) => game.seats.find((s) => s.seat === seat);
export const lookOf = (game: BlastView, plunger?: number) => {
  const found = plunger === undefined ? undefined : game.plungers[plunger];
  return found && looks[found.look];
};

export function Mark({ look }: { look: number }) {
  return (
    <svg className="bb-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path d={looks[look].path} />
    </svg>
  );
}

// Namen mit Bindestrich brechen in Überschriften sonst mitten im Namen um.
export const solid = (text = "") => text.replaceAll("-", "-\u2060");

// Ruß und zerzauste Haare für alle, die es erwischt hat. Liegt über dem Avatar.
export function Soot() {
  return (
    <svg className="bb-soot" viewBox="0 0 100 96" aria-hidden="true">
      <path d="M22 34l-6-20 15 10 3-20 12 17 8-19 8 19 13-15 0 20 16-8-8 18z" />
      <ellipse cx="29" cy="70" rx="15" ry="9" transform="rotate(-18 29 70)" />
      <ellipse cx="73" cy="66" rx="13" ry="10" transform="rotate(24 73 66)" />
      <circle cx="52" cy="84" r="6" />
      <circle cx="60" cy="44" r="5" />
    </svg>
  );
}

export function Crown() {
  return (
    <svg className="bb-crown" viewBox="0 0 60 40" aria-hidden="true">
      <path d="M6 36L2 10l14 11L30 3l14 18 14-11-4 26z" />
    </svg>
  );
}

// Platz in der laufenden Runde für jemanden, den es schon erwischt hat.
export const placeOf = (game: BlastView, seat: number) => game.seats.length - game.out.indexOf(seat);
// Platz im Endstand nach Punkten, bei Gleichstand geteilt.
export const rankOf = (game: BlastView, points: number) => 1 + game.seats.filter((s) => s.points > points).length;
