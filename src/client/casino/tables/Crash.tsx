import { countdownMs, multiplierAt, timesText, type CrashView } from "../../../shared/casino/crash.ts";
import { payoutOf, type TableView } from "../../../shared/casino/types.ts";
import { hue, money, nameOf, seatColor, signed, useElapsed, viewOf } from "../util.ts";
import type { HudProps, PadProps, PlayProps } from "./index.ts";
import { SingleField } from "./SingleField.tsx";

// Laufender Multiplikator in Hundertsteln, nach dem Flug der erreichte Wert.
function useMultiplier(round: number, view?: CrashView) {
  const flying = view?.beat?.name === "flight" ? view.beat : undefined;
  const ms = useElapsed(String(round), flying);
  return view?.end ? view.end.reached100 : flying ? multiplierAt(ms) : 100;
}

function endText({ how, crash100 }: NonNullable<CrashView["end"]>) {
  if (how === "boom") return `Abgestürzt bei ${timesText(crash100)}`;
  if (how === "moon") return "Mond erreicht: 50×";
  return `Alle gelandet, wäre bis ${timesText(crash100)} geflogen`;
}
const stakeOf = (table: HudProps["table"], seat: number) =>
  table.stakes?.find((s) => s.seat === seat)?.slip.reduce((sum, bet) => sum + bet.amount, 0) ?? 0;
export function crashOutcome(game: TableView) {
  const end = viewOf(game, "crash")?.end;
  return end && endText(end);
}

function History({ last }: { last: number[] }) {
  if (!last.length) return null;
  return (
    <ol className="cs-last cs-times" data-solid aria-label="Letzte Absturzwerte, neueste zuerst">
      {last.map((m, i) => (
        <li key={i} data-color={m < 200 ? "red" : "green"}>
          {timesText(m)}
        </li>
      ))}
    </ol>
  );
}

export function CrashInfo({ table }: HudProps) {
  const view = viewOf(table.game, "crash");
  const m = useMultiplier(table.round, view);
  if (!view) return null;
  return (
    <>
      <History last={view.last} />
      {(view.beat || view.end) && (
        <div className="cs-mult" data-solid data-end={view.end?.how}>
          {timesText(m)}
        </div>
      )}
    </>
  );
}

// Schild am Fallschirm.
export function CrashLabels({ game, table }: HudProps) {
  const view = viewOf(table.game, "crash");
  return view?.outs.map((out) => (
    <div key={out.seat} className="cs-label" style={hue(out.seat)} data-anchor={"out:" + out.seat}>
      <span className="cs-name">{nameOf(game, out.seat)}</span>
      <strong>{timesText(out.at100)}</strong>
      <span data-trend="up">{signed(out.payout - stakeOf(table, out.seat))}</span>
    </div>
  ));
}

// Flache Bühne: dieselbe Kurve wie die Flugbahn in 3D, das Bild wächst mit dem Multiplikator.
const sky = { w: 1248, h: 398 };
const marks = [150, 200, 300, 500, 1000, 2000, 5000];
const level = (m100: number) => Math.log2(Math.max(100, m100) / 100);

export function CrashFlat({ game, table }: HudProps) {
  const view = viewOf(table.game, "crash");
  const m = useMultiplier(table.round, view);
  if (!view) return null;
  const flying = view.beat?.name === "flight" || !!view.end;
  const now = flying ? level(m) : 0;
  const span = Math.max(1.3, now);
  const at = (s: number) => [30 + (s / span) * sky.w * 0.8, sky.h - 14 - (s / span) ** 1.3 * sky.h * 0.8] as const;
  const path = Array.from({ length: 41 }, (_, i) => at((now * i) / 40).join(" ")).join("L");
  const [x, y] = at(now);
  const [px, py] = at(Math.max(0, now - 0.03));
  const angle = now > 0.03 ? (Math.atan2(y - py, x - px) * 180) / Math.PI + 90 : 0;
  return (
    <>
      <CrashInfo game={game} table={table} />
      <svg className="cs-felt cs-curve" viewBox={`0 0 ${sky.w} ${sky.h}`} aria-hidden="true">
        {marks.map((mark) => {
          const line = at(level(mark))[1];
          return line < 16 ? null : (
            <g key={mark}>
              <path d={`M30 ${line}H1150`} stroke="#d9b25f" strokeOpacity="0.4" strokeDasharray="4 10" strokeWidth="2" />
              <text x="1160" y={line} fontSize="24">
                {(mark / 100).toLocaleString("de-DE")}×
              </text>
            </g>
          );
        })}
        <path d={`M30 ${sky.h - 14}H1150`} stroke="#d9b25f" strokeWidth="4" />
        {now > 0 && <path d={"M" + path} fill="none" stroke="#ffd27a" strokeWidth="8" strokeLinecap="round" />}
        {view.outs.map((out) => {
          const [cx, cy] = at(level(out.at100));
          return <circle key={out.seat} cx={cx} cy={cy} r="11" fill={seatColor(out.seat)} stroke="#f7efdc" strokeWidth="4" />;
        })}
        {view.end?.how === "boom" ? (
          <path
            transform={`translate(${x} ${y})`}
            d="M0-44 10-16 38-26 22 0 44 16 14 16 6 42-8 18-36 30-22 4-44-10-14-14Z"
            fill="#ff7a3a"
            stroke="#fff0b0"
            strokeWidth="5"
          />
        ) : (
          <g transform={`translate(${x} ${y}) rotate(${angle})`}>
            {view.beat?.name === "flight" && <path d="M-9 24 0 54 9 24Z" fill="#ff8a2a" />}
            <path d="M-13 24V-10C-13-30-5-42 0-48 5-42 13-30 13-10V24Z" fill="#f7efdc" stroke="#15110f" strokeWidth="2" />
            <path d="M-11-18C-9-32-4-42 0-48 4-42 9-32 11-18ZM-13 4-25 28-13 22ZM13 4 25 28 13 22Z" fill="#c0272d" />
            <circle cy="-4" r="6" fill="#8fd6ff" stroke="#15110f" strokeWidth="2" />
          </g>
        )}
      </svg>
      {view.outs.length > 0 && (
        <ul className="cs-panel cs-outs">
          {view.outs.map((out) => (
            <li key={out.seat} style={hue(out.seat)}>
              <span className="cs-name">{nameOf(game, out.seat)}</span>
              <strong>{timesText(out.at100)}</strong>
              <span data-trend="up">{signed(out.payout - stakeOf(table, out.seat))}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function CrashHeadline({ table }: HudProps) {
  const view = viewOf(table.game, "crash");
  const countdown = view?.beat?.name === "countdown" ? view.beat : undefined;
  const ms = useElapsed(String(table.round), countdown);
  if (!view) return null;
  if (view.end?.how === "safe")
    return (
      <>
        <strong>Alle gelandet!</strong>
        <span>Die Rakete wäre bis {timesText(view.end.crash100)} geflogen</span>
      </>
    );
  if (view.end) return <strong>{endText(view.end)}</strong>;
  if (countdown) return <strong>Start in {Math.max(1, Math.ceil((countdownMs - ms) / 1000))}</strong>;
  const all = table.stakes?.length ?? 0;
  return (
    <>
      <strong>Wer steigt aus?</strong>
      <span>
        {all - view.outs.length} von {all} noch an Bord
      </span>
    </>
  );
}

export function CrashPad(props: PadProps) {
  const last = viewOf(props.table.game, "crash")?.last ?? [];
  return (
    <SingleField {...props} spot="rocket" name="Raketenticket">
      {last.length ? "Zuletzt: " + last.slice(0, 4).map(timesText).join(" · ") : "Steig aus, bevor die Rakete abstürzt!"}
    </SingleField>
  );
}

export function CrashPlay({ table, account, online, move }: PlayProps) {
  const view = viewOf(table.game, "crash");
  const m = useMultiplier(table.round, view);
  if (!view) return null;
  const out = view.outs.find((o) => o.seat === account.seat);
  const flying = view.beat?.name === "flight" && !out;
  const live = flying && online;
  // Sofort beim Berühren, die Tastatur kommt als Klick mit detail 0.
  const cashOut = () => live && move({ type: "cashout" });
  return (
    <div className="cs-betting cs-split cs-crash">
      <div className="cs-main">
        <strong className="cs-mult" data-end={view.end?.how}>
          {timesText(out && !view.end ? out.at100 : m)}
        </strong>
        <p className="cs-placed" role="status">
          {out
            ? `Ausgestiegen bei ${timesText(out.at100)}: ${signed(out.payout - account.inPlay)}`
            : view.end
              ? endText(view.end)
              : flying
                ? `Dein Einsatz: ${money(account.inPlay)}`
                : "Gleich geht es los!"}
        </p>
      </div>
      <button
        className="cs-cashout"
        disabled={!live}
        onPointerDown={(e) => e.button === 0 && cashOut()}
        onClick={(e) => e.detail === 0 && cashOut()}
      >
        {out ? "Gelandet!" : view.end ? "Vorbei" : "AUSZAHLEN!"}
        <span>{money(out ? out.payout : view.end ? 0 : payoutOf(account.inPlay, m))}</span>
      </button>
    </div>
  );
}
