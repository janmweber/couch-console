import type { LookDir } from "../../shared/lookaway.ts";

const turns: Record<LookDir, number> = { up: 0, right: 90, down: 180, left: 270 };

// Ein Pfeil für alles: Bühne, Boxen und Steuerkreuz. Die Farbe kommt aus `color`.
export function Arrow({ dir }: { dir: LookDir }) {
  return (
    <svg className="la-arrow" viewBox="0 0 100 100" aria-hidden="true">
      <path
        transform={`rotate(${turns[dir]} 50 50)`}
        d="M50 8 92 52H68V92H32V52H8Z"
        fill="currentColor"
        stroke="#170b2e"
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
