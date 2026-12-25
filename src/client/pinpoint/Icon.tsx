// Punktlandung: ein Zeichen je Disziplin, gleich am Fernseher und am Handy. Reine Zierde, der Name steht immer daneben.
import type { PinDiscipline } from "../../shared/pinpoint.ts";

const ink = "#1d1633";

const shapes = {
  cliff: (
    <>
      <path d="M42 56q4-5 8 0t8 0" fill="none" stroke="#5fc3f5" strokeWidth="4" />
      <path d="M3 44h40l-4 6 4 5-5 6H3z" fill="#a2613f" stroke={ink} strokeWidth="3" />
      <path d="M3 40h41v6H3z" fill="#8cc458" stroke={ink} strokeWidth="3" />
      <path d="M34 19 28 6" stroke={ink} strokeWidth="7" />
      <path d="M34 19 28 6" stroke="#d9f1ff" strokeWidth="3" />
      <path d="M7 34Q5 19 13 18h23q15 1 16 13v3z" fill="#ff5a4f" stroke={ink} strokeWidth="3" />
      <path d="M14 23h19" stroke="#ffffffa0" strokeWidth="3" />
      <circle cx="18" cy="34" r="6.5" fill="#f5f3ff" stroke={ink} strokeWidth="4" />
      <circle cx="40" cy="34" r="6.5" fill="#f5f3ff" stroke={ink} strokeWidth="4" />
    </>
  ),
  glass: (
    <>
      <path d="M25 5h14v7h-4v7h-6v-7h-4z" fill="#d7dce6" stroke={ink} strokeWidth="3" />
      <path d="M32 20v14" stroke="#5fc3f5" strokeWidth="5" />
      <path d="M15 26h34l-3 31q0 3-3 3H21q-3 0-3-3z" fill="#ffffff66" stroke={ink} strokeWidth="3" />
      <path d="M17.5 33h29l-2.3 23q0 2-2 2H22q-2 0-2.2-2z" fill="#5fc3f5" />
      <path d="M17.5 33q14.5 5 29 0" fill="none" stroke="#d9f3ff" strokeWidth="3" />
      <path d="M24 41l1 11" stroke="#ffffffb0" strokeWidth="3" />
    </>
  ),
  parachute: (
    <>
      <path d="M7 28 30 48M57 28 34 48M23 28l8 20M41 28l-8 20" stroke={ink} strokeWidth="2" />
      <path d="M5 28Q8 5 32 5t27 23q-7-5-14 0-6-5-13 0-7-5-13 0-7-5-14 0z" fill="#ff5a4f" stroke={ink} strokeWidth="3" />
      <path d="M19 28Q21 9 32 6q11 3 13 22-6-5-13 0-7-5-13 0z" fill="#fffaf0" />
      <circle cx="32" cy="47" r="6" fill="#ffe0c4" stroke={ink} strokeWidth="3" />
      <path d="M26 54h12v7H26z" fill="#ffd23f" stroke={ink} strokeWidth="3" />
    </>
  ),
  bowling: (
    <>
      <path d="M4 47h56l-6 12H10z" fill="#e9b97a" stroke={ink} strokeWidth="3" />
      <path d="M43 47h8l-2 12h-8z" fill="#ff5a4f" />
      <circle cx="26" cy="29" r="20" fill="#9d6bff" stroke={ink} strokeWidth="3" />
      <path d="M13 24q4-9 13-10" fill="none" stroke="#ffffffa0" strokeWidth="4" />
      <circle cx="29" cy="25" r="2.5" fill={ink} />
      <circle cx="36" cy="27" r="2.5" fill={ink} />
      <circle cx="31" cy="33" r="2.5" fill={ink} />
    </>
  ),
  catapult: (
    <>
      <circle cx="32" cy="32" r="27" fill="#fffaf0" stroke={ink} strokeWidth="3" />
      <circle cx="32" cy="32" r="19" fill="#ff5a4f" />
      <circle cx="32" cy="32" r="12" fill="#fffaf0" />
      <circle cx="32" cy="32" r="5.5" fill="#ffd23f" stroke={ink} strokeWidth="2" />
      <path d="M33 31 54 10" stroke={ink} strokeWidth="7" />
      <path d="M33 31 54 10" stroke="#c98a52" strokeWidth="3" />
      <path d="M50 14V4l6 2 2 6 3 1-6 6z" fill="#7dffb0" stroke={ink} strokeWidth="2.5" />
    </>
  ),
} satisfies Record<PinDiscipline, unknown>;

export function Icon({ kind }: { kind: PinDiscipline }) {
  return (
    <svg className="pp-icon" viewBox="0 0 64 64" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {shapes[kind]}
    </svg>
  );
}
