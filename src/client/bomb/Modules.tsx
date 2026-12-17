import { useEffect, useRef, useState, type CSSProperties } from "react";
import { symbols, tones, type BombMove, type Module } from "../../shared/bomb.ts";
import { Glyph, toneStyle } from "./Badge.tsx";

type Props<K extends Module["kind"]> = {
  module: Extract<Module, { kind: K }>;
  locked: boolean;
  commit: (move: BombMove) => void;
};

// Einstellen ist frei, nur das Bestätigen zählt. Das verzeiht Fehlgriffe.
export function Wires({ module, locked, commit }: Props<"wires">) {
  const [pick, setPick] = useState<number>();
  const chosen = pick === undefined ? undefined : module.wires[pick];
  return (
    <div className="module">
      <div className="wire-list">
        {module.wires.map((w, i) => (
          <button
            key={i}
            className={"wire" + (pick === i ? " picked" : "") + (w.cut ? " cut" : "")}
            style={toneStyle(w.tone)}
            disabled={locked || w.cut}
            aria-pressed={pick === i}
            aria-label={"Kabel " + tones[w.tone] + " Nummer " + w.tag}
            onClick={() => setPick(i)}
          >
            <b>{w.tag}</b>
            <span className="strand" aria-hidden="true">
              <span />
              <span />
            </span>
            <span>{w.cut ? "durch" : tones[w.tone]}</span>
          </button>
        ))}
      </div>
      <button
        className="confirm"
        disabled={locked || !chosen || chosen.cut}
        onClick={() => pick !== undefined && commit({ kind: "cut", wire: pick })}
      >
        ✂ Schneiden
      </button>
    </div>
  );
}

export function Switches({ module, locked, commit }: Props<"switches">) {
  const [up, setUp] = useState(() => module.switches.map((s) => s.up));
  return (
    <div className="module">
      <div
        className="switch-row"
        style={{ "--n": module.switches.length } as CSSProperties}
      >
        {module.switches.map((s, i) => (
          <button
            key={i}
            className={"toggle" + (up[i] ? " up" : "")}
            style={toneStyle(s.tone)}
            disabled={locked}
            aria-pressed={up[i]}
            aria-label={symbols[s.symbol] + ", Kappe " + tones[s.tone]}
            onClick={() => setUp(up.map((u, j) => (j === i ? !u : u)))}
          >
            <Glyph id={s.symbol} />
            <strong>{symbols[s.symbol]}</strong>
            <span className="lever" aria-hidden="true">
              <span />
            </span>
            <small>{up[i] ? "oben" : "unten"}</small>
          </button>
        ))}
      </div>
      <button
        className="confirm"
        disabled={locked}
        onClick={() => commit({ kind: "switches", up })}
      >
        Einrasten
      </button>
    </div>
  );
}

export function Code({ module, locked, commit }: Props<"code">) {
  const [digits, setDigits] = useState(module.digits);
  const turn = (i: number, step: number) =>
    setDigits(digits.map((d, j) => (j === i ? ((d - 1 + step + 9) % 9) + 1 : d)));
  return (
    <div className="module">
      <div className="wheels">
        {digits.map((d, i) => (
          <div className="wheel-col" key={i}>
            <button
              aria-label={"Ziffer " + (i + 1) + " erhöhen"}
              disabled={locked}
              onClick={() => turn(i, 1)}
            >
              ▲
            </button>
            <output aria-live="polite">{d}</output>
            <button
              aria-label={"Ziffer " + (i + 1) + " verringern"}
              disabled={locked}
              onClick={() => turn(i, -1)}
            >
              ▼
            </button>
          </div>
        ))}
      </div>
      <button
        className="confirm"
        disabled={locked}
        onClick={() => commit({ kind: "code", digits })}
      >
        Öffnen
      </button>
    </div>
  );
}

// Lage der vier Tasten (2 × 2), für Lösungstexte am TV.
export const keyPlaces = ["oben links", "oben rechts", "unten links", "unten rechts"];

// Antippen hängt die Taste an die Folge an, nochmals Antippen nimmt sie heraus.
export function Keypad({ module, locked, commit }: Props<"keypad">) {
  const [order, setOrder] = useState<number[]>([]);
  return (
    <div className="module">
      <div className="keypad">
        {module.keys.map((symbol, i) => {
          const at = order.indexOf(i);
          return (
            <button
              key={i}
              className={"key" + (at >= 0 ? " on" : "")}
              disabled={locked}
              aria-pressed={at >= 0}
              aria-label={symbols[symbol] + (at >= 0 ? ", Platz " + (at + 1) : "")}
              onClick={() =>
                setOrder(at >= 0 ? order.filter((k) => k !== i) : [...order, i])
              }
            >
              <Glyph id={symbol} />
              <strong>{symbols[symbol]}</strong>
              {at >= 0 && (
                <span className="key-at" aria-hidden="true">
                  {at + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="key-line" aria-live="polite">
        {order.length
          ? order.map((k) => symbols[module.keys[k]]).join(" → ")
          : "Tippe die Symbole in der richtigen Reihenfolge."}
      </p>
      <div className="key-actions">
        <button
          className="reset"
          disabled={locked || !order.length}
          onClick={() => setOrder([])}
        >
          Löschen
        </button>
        <button
          className="confirm"
          disabled={locked || !order.length}
          onClick={() => commit({ kind: "keys", order })}
        >
          Eingeben
        </button>
      </div>
    </div>
  );
}

export function Hold({
  holding,
  locked,
  hold,
}: {
  holding: boolean;
  locked: boolean;
  hold: (down: boolean) => void;
}) {
  const down = useRef(false);
  const send = useRef(hold);
  send.current = hold;
  function press() {
    if (down.current || locked) return;
    down.current = true;
    send.current(true);
  }
  function release() {
    if (!down.current) return;
    down.current = false;
    send.current(false);
  }
  useEffect(() => {
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("blur", release);
      release();
    };
  }, []);
  return (
    <button
      className={"hold" + (holding ? " on" : "")}
      disabled={locked}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) press();
      }}
      onKeyUp={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {holding ? "Halten …" : "Daumen drauf!"}
    </button>
  );
}
