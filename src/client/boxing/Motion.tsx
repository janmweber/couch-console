import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { punchNames, type BoxMove, type FighterView, type Hand, type Phase } from "../../shared/boxing.ts";
import { calibrate, calibrationMs, createClassifier, type Calibration, type Sample, type Sensitivity } from "./gesture.ts";
import { listenSensors, motionReason, noData, requestSensors, type Orientation } from "./sensors.ts";
import { TouchPad } from "./Touch.tsx";
import { download, type Recording } from "./recording.ts";

type Props = {
  me: FighterView;
  foe: FighterView;
  phase: Phase;
  round: number;
  available: boolean;
  wake: { request: () => Promise<void>; supported: boolean };
  send: (move: BoxMove) => void;
};
type Mode = "touch" | "offer" | "asking" | "motion";
const query = new URLSearchParams(location.search);
const debug = query.get("motion") === "debug" || query.get("motionDebug") === "1";
const safety = "Kurze Handgelenk-Bewegungen reichen – nicht loslassen, Abstand zu anderen halten.";

function rotated() {
  return (screen.orientation?.angle ?? window.orientation ?? 0) !== 0;
}

export function BoxingControls({ me, foe, phase, round, available, wake, send }: Props) {
  const brief = phase === "brief", fight = phase === "fight";
  const [reason, setReason] = useState(() => motionReason(window));
  const [mode, setMode] = useState<Mode>(brief && !reason && !me.ready ? "offer" : "touch");
  const [sensitivity, setSensitivity] = useState<Sensitivity>("normal");
  const [manual, setManual] = useState(false);
  const [calibration, setCalibration] = useState<Calibration>();
  const [progress, setProgress] = useState(0);
  const [trial, setTrial] = useState({ count: 0, label: "" });
  const [landscape, setLandscape] = useState(rotated);
  const [hidden, setHidden] = useState(document.hidden);
  const [settings, setSettings] = useState(false);
  const [recording, setRecording] = useState<Recording>();
  const chart = useRef<Sample[]>([]);
  const samples = useRef<Sample[]>([]);
  const classifier = useRef<ReturnType<typeof createClassifier> | undefined>(undefined);
  const hands = useRef(new Map<number, Hand>());
  const guards = useRef(new Set<number>());
  const request = useRef(0);
  const active = available && !hidden && !landscape;
  const motion = mode === "motion";
  const practice = motion && !!calibration && trial.count < 3;
  const setup = mode === "asking" || (motion && (!calibration || practice));
  const live = active && fight && !setup;
  const sent = useRef({ guard: false, lean: 0 });

  function act(move: BoxMove) {
    if (!live) return;
    if (move.t === "guard") {
      if (sent.current.guard === move.on) return;
      sent.current.guard = move.on;
      recording?.events.push({ t: performance.now(), move });
    }
    if (move.t === "lean") {
      if (sent.current.lean === move.dir) return;
      sent.current.lean = move.dir;
    }
    send(move);
  }
  function release() {
    guards.current.clear();
    hands.current.clear();
    if (sent.current.guard) act({ t: "guard", on: false });
    if (sent.current.lean) act({ t: "lean", dir: 0 });
  }
  function touch(message?: string) {
    request.current++;
    release();
    setMode("touch");
    if (message) setReason(message);
  }
  function reset() {
    setCalibration(undefined);
    setProgress(0);
    setTrial({ count: 0, label: "" });
    samples.current = [];
  }
  function toggleRecording() {
    if (recording) {
      release();
      if (query.get("motion") === "debug" && navigator.clipboard)
        void navigator.clipboard.writeText(JSON.stringify(recording)).catch(() => download(recording));
      else download(recording);
      setRecording(undefined);
    } else if (calibration && motion && live) {
      release();
      setRecording({
        version: 1, platform: navigator.platform, browser: navigator.userAgent,
        calibration, sensitivity, motion: [], orientation: [], events: [],
      });
    }
  }
  async function activate() {
    release();
    if (calibration) {
      setMode("motion");
      return;
    }
    const id = ++request.current;
    setMode("asking");
    const error = await requestSensors(window);
    if (id !== request.current) return;
    if (error) return touch(error);
    reset();
    setMode("motion");
  }
  function ready() {
    void wake.request();
    if (mode === "offer") void activate();
    else send({ t: "ready" });
  }

  const releaseAll = useEffectEvent(release);
  const saveOnExit = useEffectEvent(() => {
    if (recording) download(recording);
  });
  useEffect(() => {
    const rotate = () => setLandscape(rotated());
    const visibility = () => setHidden(document.hidden);
    window.addEventListener("resize", rotate);
    window.addEventListener("orientationchange", rotate);
    screen.orientation?.addEventListener("change", rotate);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", releaseAll);
    return () => {
      request.current++;
      saveOnExit();
      window.removeEventListener("resize", rotate);
      window.removeEventListener("orientationchange", rotate);
      screen.orientation?.removeEventListener("change", rotate);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", releaseAll);
    };
  }, []);
  // Nach Pause oder Rundenwechsel können auf dem Server noch Haltezustände stehen.
  const resume = useEffectEvent(() => {
    hands.current.clear();
    guards.current.clear();
    sent.current = { guard: me.guard, lean: me.lean };
    if (live) release();
  });
  useEffect(() => { resume(); }, [live]);
  useEffect(() => {
    if (!brief && mode === "offer") setMode("touch");
    if (fight) setSettings(false);
  }, [brief, fight, mode]);

  const fallback = useEffectEvent(() => touch(noData));
  // Ein eigener, definierter Filterstart macht jede Aufnahme exakt abspielbar.
  const classify = active && motion && (practice || live);
  useLayoutEffect(() => {
    classifier.current = calibration && createClassifier({ calibration, sensitivity });
    if (!calibration) {
      samples.current = [];
      setProgress(0);
    }
  }, [calibration, sensitivity, manual, classify, recording, active]);
  const onSample = useEffectEvent((sample: Sample) => {
    if (!active || !motion) return;
    if (manual) sample.hand = [...hands.current.values()].at(-1);
    if (debug) {
      chart.current.push(sample);
      if (chart.current.length > 120) chart.current.shift();
      recording?.motion.push(sample);
    }
    if (!classifier.current) {
      const buffer = samples.current;
      buffer.push(sample);
      const elapsed = sample.t - buffer[0].t;
      if (elapsed < calibrationMs) {
        setProgress(Math.floor(elapsed / calibrationMs * 20) * 5);
        return;
      }
      const result = calibrate(buffer);
      samples.current = [];
      if (result) setCalibration(result);
      else setProgress(-1);
      return;
    }
    if (!classify) return;
    for (const move of classifier.current.push(sample)) {
      recording?.events.push({ t: sample.t, move });
      if (practice && move.t === "punch") {
        const label = [punchNames[move.kind], move.hand === "left" ? "links" : "rechts", move.zone === "body" ? "Körper" : "Kopf"];
        setTrial(previous => ({ count: Math.min(3, previous.count + 1), label: label.join(" · ") }));
      } else if (live) act(move);
    }
  });
  const onAngle = useEffectEvent((angle: Orientation) => recording?.orientation.push(angle));
  useEffect(() => {
    if (!motion || !active) return;
    return listenSensors(window, onSample, fallback, debug ? onAngle : undefined);
  }, [motion, active]);
  useEffect(() => {
    if (recording && (!motion || !live)) {
      download(recording);
      setRecording(undefined);
    }
  }, [recording, motion, live]);

  function hold(e: PointerEvent<HTMLButtonElement>, hand?: Hand) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (hand) hands.current.set(e.pointerId, hand);
    else {
      guards.current.add(e.pointerId);
      act({ t: "guard", on: true });
    }
  }
  function lift(e: PointerEvent<HTMLButtonElement>) {
    hands.current.delete(e.pointerId);
    if (guards.current.delete(e.pointerId) && !guards.current.size) act({ t: "guard", on: false });
  }
  const up = { onPointerUp: lift, onPointerCancel: lift, onLostPointerCapture: lift };
  const handButton = (hand: Hand) => (
    <button className="box-hand" disabled={!active} onPointerDown={e => hold(e, hand)} {...up}>
      {hand === "left" ? "Links" : "Rechts"}
    </button>
  );
  const options = (
    <div className="box-options">
      <label>Empfindlichkeit
        <select value={sensitivity} disabled={!active} onChange={e => setSensitivity(e.target.value as Sensitivity)}>
          <option value="light">Leicht</option><option value="normal">Normal</option><option value="strong">Kräftig</option>
        </select>
      </label>
      <label>Handwahl
        <select value={manual ? "hold" : "auto"} disabled={!active} onChange={e => setManual(e.target.value === "hold")}>
          <option value="auto">Abwechselnd</option><option value="hold">Rand halten</option>
        </select>
      </label>
      {calibration && <button disabled={!active} onClick={reset}>Neu kalibrieren</button>}
    </div>
  );
  const showNote = !fight || setup;
  return (
    <div className="box-controls">
      <div className="box-modes">
        <button disabled={!active || !!reason} aria-pressed={mode !== "touch"}
          onClick={() => {
            if (mode !== "touch") return;
            if (brief && !me.ready && !calibration) setMode("offer");
            else void activate();
          }}>Bewegung</button>
        <button disabled={!active} aria-pressed={mode === "touch"} onClick={() => touch()}>Touch</button>
        {motion && !fight && (
          <button aria-label="Einstellungen" aria-expanded={settings} disabled={!active}
            onClick={() => setSettings(!settings)}>⚙</button>
        )}
      </div>
      {reason && <div role="status" className="box-reason">{reason}</div>}
      {showNote ? (
        <div className="box-note box-setup">
          <div role="status">
            {brief && <h2>{me.ready ? "Warte auf den Gegner …" : "Bereit machen"}</h2>}
            {phase === "intro" && <h2>Runde {round} – gleich geht’s los!</h2>}
            {phase === "roundEnd" && <>
              <h2>Rundenpause</h2>
              <p>Treffer {me.stats.landed} · Schaden {me.stats.damage} · Runden {me.rounds}:{foe.rounds}</p>
            </>}
            {mode === "offer" && <p>Mit „Bereit!“ gibst du die Sensoren frei. Danach übst du drei Schläge.</p>}
            {mode === "asking" && <p>Warte auf die Freigabe …</p>}
            {motion && !calibration && <>
              <p>Handy locker vor der Brust halten, Display zu dir. 1,5 Sekunden ruhig halten.</p>
              <progress max={100} value={Math.max(0, progress)} aria-label="Kalibrierung" />
              {progress < 0 && <p>Bitte ruhig und aufrecht halten. Neuer Versuch …</p>}
            </>}
            {motion && calibration && <>
              <strong>Probeschläge {trial.count}/3 · nur auf dem Handy</strong>
              <p>{trial.label || "Probiere eine kurze Gerade."}</p>
            </>}
          </div>
          {mode === "touch" ? <ul className="box-help">
            <li><strong>Oben tippen</strong> – Gerade links oder rechts</li>
            <li><strong>Seitlich wischen</strong> – Haken · <strong>nach oben</strong> – Uppercut</li>
            <li><strong>Oberes Band</strong> Kopf, <strong>unteres Band</strong> Körper</li>
            <li><strong>Unten halten</strong> – Deckung, links/rechts ausweichen</li>
          </ul> : <>
            <p>Vorwärts für eine Gerade, seitlich für einen Haken, nach oben für einen Uppercut. Für Körpertreffer nach vorn kippen.</p>
            <small className="box-hint">{safety}</small>
            {!fight && (settings || mode === "offer" || practice) && options}
            {manual && practice && <div className="box-practice">{handButton("left")}{handButton("right")}</div>}
          </>}
          {brief && !me.ready && !setup && (
            <button className="box-ready" disabled={!active} onClick={ready}>
              {mode === "offer" ? "Bereit! · Bewegung aktivieren" : "Bereit!"}
            </button>
          )}
          {!wake.supported && <small className="box-hint">Tipp: Bildschirmsperre ggf. verlängern.</small>}
        </div>
      ) : motion ? (
        <div className="box-motion">
          <div className="box-steer">
            {manual && handButton("left")}
            <div>
              <strong>{me.lean === -1 ? "◀ Links" : me.lean === 1 ? "Rechts ▶" : "Zum Ausweichen seitlich neigen"}</strong>
              <p>{manual ? "Für die Handwahl den Rand halten." : "Gerade und Uppercut wechseln die Hand."}</p>
              <p>Für Körpertreffer nach vorn kippen.</p>
            </div>
            {manual && handButton("right")}
          </div>
          <button className={"box-hold guard" + (me.guard && !me.lean ? " active" : "")}
            disabled={!live} aria-pressed={me.guard} onPointerDown={e => hold(e)} {...up}
            onClick={e => { if (!e.detail) act({ t: "guard", on: !me.guard }); }}>
            <span className="arrow">🛡</span>Deckung halten
          </button>
        </div>
      ) : <TouchPad send={act} enabled={live} guard={me.guard} lean={me.lean} />}
      {debug && motion && (
        <DebugRecording samples={chart.current} disabled={!live} recording={!!recording} toggle={toggleRecording} />
      )}
      {landscape && <div className="box-rotate rotated">Bitte Handy hochkant halten</div>}
    </div>
  );
}

function DebugRecording({ samples, disabled, recording, toggle }: {
  samples: Sample[];
  disabled: boolean;
  recording: boolean;
  toggle: () => void;
}) {
  const [points, setPoints] = useState<string[]>([]);
  useEffect(() => {
    const timer = setInterval(() => {
      setPoints([0, 1, 2].map(axis => samples.map((s, i) => i + "," + (40 - (s.acceleration ?? s.raw)[axis])).join(" ")));
    }, 100);
    return () => clearInterval(timer);
  }, [samples]);
  return <div className="box-debug">
    <svg viewBox="0 0 120 80" aria-label="Beschleunigung X, Y, Z" preserveAspectRatio="none">
      {points.map((p, i) => <polyline key={i} points={p} stroke={["#ff8b9b", "#72ecc2", "#ffd36b"][i]} fill="none" />)}
    </svg>
    <button disabled={disabled} onClick={toggle}>{recording ? "Aufnahme stoppen" : "Aufnahme starten"}</button>
  </div>;
}
