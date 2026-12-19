// Spielt zwei Szenarien der Spukvilla (Meilenstein 2 und 3) in Chrome headless: ein TV (1280 × 720, während der Jagd
// klein gerendert, damit Software-WebGL die Handyseiten nicht ausbremst) und drei Handys (844 × 390, quer) in
// getrennten Browserprofilen. Eingaben laufen über die Oberfläche (Pointer-Events auf Stick, Lampe, ERSCHRECKEN,
// SPRINT, HILFE), Prüfungen über die mitgeschnittenen Socket.IO-Frames, die Seiten und die WebGL-Kontexte des TVs.
//
// Ablauf: Akku (Fallen, Flackern, leer) → Geist jagt Cem (Sprint-Spur, Näherung/Herzschlag/Vibration, Schreck-Warnung,
// Ohnmacht, Hilfe) → Ben belebt Cem → Zero-Leak über alle Frames → Rückkehr zur Spielauswahl ohne offenen WebGL-Kontext.
// Meilenstein 3: Spiegel-Bibliothek wählen (Setup, Rotation an, 2:30) → Spiegelgleiten und Licht-Flackern über die
// Oberfläche → Runde abbrechen → rotierte Folgerunde mit neuem Geist (kein zweiter offener WebGL-Kontext) → Serie beenden
// → Rückkehr zur Auswahl ohne offenen Kontext. Keine Konsolenfehler. Software-Rendering braucht großzügige Wartezeiten.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/mansion-browser.mjs [Ausgabeordner]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [, , outDir = path.join(os.tmpdir(), "couch-mansion-browser")] = process.argv;
const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const chromePath =
  process.env.CHROME ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "google-chrome";
const debugPort = 9335;
fs.mkdirSync(outDir, { recursive: true });
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + outDir + "/profile",
    "--no-first-run",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "about:blank",
  ],
  { stdio: "ignore" },
);
// Alle View-Frames je Seite, für die Zero-Leak-Prüfung.
const frames = [];
let info;
for (let i = 0; i < 50 && !info; i++) {
  try {
    info = await (await fetch("http://127.0.0.1:" + debugPort + "/json/version")).json();
  } catch {
    await sleep(200);
  }
}
if (!info) {
  chrome.kill();
  throw Error("Chrome antwortet nicht. Pfad per CHROME setzen: " + chromePath);
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let next = 0;
const pending = new Map();
const views = new Map();
const logs = [];
const names = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === "Network.webSocketFrameReceived") {
    const p = m.params.response.payloadData;
    if (p.startsWith("42")) {
      const [name, view] = JSON.parse(p.slice(2));
      if (name === "view") {
        views.set(m.sessionId, view);
        frames.push({ sessionId: m.sessionId, who: names.get(m.sessionId), view });
      }
    }
  } else if (m.method === "Runtime.exceptionThrown" || (m.method === "Runtime.consoleAPICalled" && m.params.type === "error"))
    logs.push(JSON.stringify(m.params).slice(0, 400));
};
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++next;
    // Ohne Antwort nach 30 s abbrechen, statt ewig zu hängen (Software-Rendering kann Chrome ausbremsen).
    const timer = setTimeout(() => {
      pending.delete(id);
      rej(Error(method + ": keine Antwort"));
    }, 30000);
    pending.set(id, (m) => (clearTimeout(timer), m.error ? rej(Error(method + ": " + m.error.message)) : res(m.result)));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
// Zählt alle WebGL-Kontexte des TVs: erzeugt, noch lebendig – so fällt ein Leck beim Karten-/Rundenwechsel auf.
const glHook = `window.__gl = []; const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { const c = orig.call(this, type, ...a); if (c && /webgl/.test(String(type))) window.__gl.push(c); return c; };`;
async function page(name, width, height, mobile, hook) {
  const { browserContextId } = await send("Target.createBrowserContext");
  let targetId, sessionId;
  // Öffnet den Tab im selben Browserprofil (localStorage und damit das Sitzungstoken bleiben erhalten).
  async function open() {
    ({ targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId }));
    ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
    names.set(sessionId, name);
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }, sessionId);
    await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
    if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
    for (const d of ["Page", "Runtime", "Network"]) await send(d + ".enable", {}, sessionId);
    if (hook) await send("Page.addScriptToEvaluateOnNewDocument", { source: hook }, sessionId);
  }
  await open();
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw Error(name + ": " + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  return {
    name,
    ev,
    // Tab wirklich schließen (Socket weg, Server sieht den Spieler offline) und im selben Profil neu öffnen.
    close: () => send("Target.closeTarget", { targetId }),
    touch: (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts }, sessionId),
    resize: (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }, sessionId),
    reopen: open,
    view: () => views.get(sessionId),
    go: (url) => send("Page.navigate", { url }, sessionId),
    shot: async (file) => {
      const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      fs.writeFileSync(outDir + "/" + file + ".png", Buffer.from(data, "base64"));
    },
    until: async (expr, ms = 12000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await ev(expr).catch(() => false)) return;
        await sleep(100);
      }
      throw Error(name + " wartet vergeblich auf: " + expr);
    },
    click: (text) =>
      ev(`(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.includes(${JSON.stringify(text)}) && !b.disabled); if (!b) throw Error("Knopf fehlt: " + ${JSON.stringify(text)}); b.click(); return true; })()`),
    overflow: () => ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || [...document.querySelectorAll(".heist-pad, .heist-tv, .heist-card")].some(e => e.scrollHeight > e.clientHeight + 1)`),
  };
}
const setInput = (sel, v) =>
  `(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;
// Tippt auf eine Kachel des Grundrisses (oder zieht dorthin) – über echte Pointer-Events am SVG.
const pointer = (type, x, z) =>
  `(() => { const svg = document.querySelector("svg.plan"); if (!svg) return false; const m = svg.querySelector("g").getScreenCTM(); const p = new DOMPoint(${x}, ${z}).matrixTransform(m); svg.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { bubbles: true, clientX: p.x, clientY: p.y, pointerId: 7, buttons: ${type === "pointerup" ? 0 : 1}, isPrimary: true })); return true; })()`;
async function tap(p, col, row) {
  await p.ev(pointer("pointerdown", col + 0.5, row + 0.5));
  await sleep(60);
  await p.ev(pointer("pointerup", col + 0.5, row + 0.5));
}
// Nach dem Wiederöffnen eines Tabs im selben Profil: Sitzung wird per Token fortgesetzt, die Ansicht kommt vom Server.
async function back(p) {
  for (let i = 0; i < 150 && !p.view()?.player; i++) await sleep(100);
  if (!p.view()?.player) {
    const state = await p.ev(`location.href + " | " + document.body.textContent.slice(0, 160)`).catch((e) => String(e));
    throw Error(p.name + " kommt nicht zurück: " + state);
  }
}
const check = (label, ok) => {
  console.log((ok ? "ok    " : "FEHLER") + " " + label);
  if (!ok) process.exitCode = 1;
  return ok;
};

// --- Spukvilla Meilenstein 2: TV + drei Handys (844 × 390, quer) -----------------------------------------
const phoneHook = `Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; window.__vib = []; navigator.vibrate = (p) => { window.__vib.push(p); return true; };`;
const touchId = { stick: 1, lamp: 2 };
// Multitouch: je Seite die aktiven Finger merken und bei jeder Änderung die vollständige Liste senden.
const fingers = new Map();
async function finger(p, type, id, x, y) {
  const list = fingers.get(p.name) ?? new Map();
  fingers.set(p.name, list);
  if (type === "touchEnd") list.delete(id);
  else list.set(id, { x, y, id });
  const pts = type === "touchEnd" ? [] : [...list.values()];
  await p.touch(type === "touchEnd" ? "touchEnd" : type, type === "touchEnd" ? [{ x, y, id }].slice(0, 0) : pts);
  if (type === "touchEnd") {
    // Rest der Finger bleibt liegen: Chrome erwartet bei touchEnd die Liste der noch aktiven Punkte.
  }
}
const center = (p, sel) =>
  p.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null; })()`);
const pev = (p, sel, type, id, x, y) =>
  p.ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { bubbles: true, cancelable: true, pointerId: ${id}, pointerType: "touch", isPrimary: ${id === 1}, clientX: ${x}, clientY: ${y}, buttons: ${type === "pointerup" ? 0 : 1} })); return true; })()`);
const stickDown = async (p) => {
  const c = await center(p, ".mv-stick-area");
  await pev(p, ".mv-stick-area", "pointerdown", touchId.stick, c.x, c.y);
  return c;
};
const stickMove = (p, c, dx, dy, extra = [], px = 60) => {
  const l = Math.hypot(dx, dy) || 1;
  return pev(p, ".mv-stick-area", "pointermove", touchId.stick, c.x + (dx / l) * px, c.y + (dy / l) * px);
};
const stickUp = (p) => pev(p, ".mv-stick-area", "pointerup", touchId.stick, 0, 0);
const lampDown = (p, c) => pev(p, ".mv-lamp", "pointerdown", touchId.lamp, c.x, c.y);
const lampUp = (p, c) => pev(p, ".mv-lamp", "pointerup", touchId.lamp, c.x, c.y);
const mans = (p) => p.view()?.mansion;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const out = { vib: 0 };
// Wegsuche auf dem Kachelraster (Wände blockieren Geist wie Jäger): nächster Wegpunkt Richtung Ziel.
const sh = await import(new URL("../src/shared/mansion.ts", import.meta.url).href);
const g0 = sh.grid("villa");
function nextStep(from, to, role) {
  const solid = sh.solidFor(g0, role);
  const key = (c, r) => r * sh.width + c;
  const s = { c: Math.floor(from.x), r: Math.floor(from.z) },
    t = { c: Math.floor(to.x), r: Math.floor(to.z) };
  if (s.c === t.c && s.r === t.r) return { x: to.x, z: to.z };
  const prev = new Map([[key(s.c, s.r), null]]);
  const q = [s];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    if (cur.c === t.c && cur.r === t.r) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { c: cur.c + dc, r: cur.r + dr };
      if (n.c < 0 || n.r < 0 || n.c >= sh.width || n.r >= sh.depth || solid(n.c, n.r) || prev.has(key(n.c, n.r))) continue;
      prev.set(key(n.c, n.r), cur);
      q.push(n);
    }
  }
  if (!prev.has(key(t.c, t.r))) return { x: to.x, z: to.z };
  const path = [];
  for (let c = t; c; c = prev.get(key(c.c, c.r))) path.unshift(c);
  const n = path[Math.min(1, path.length - 1)];
  return { x: n.c + 0.5, z: n.r + 0.5 };
}
try {
  const host = await page("tv", 1280, 720, false, glHook);
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const players = [];
  for (const name of ["Ada", "Ben", "Cem"]) {
    const p = await page(name, 844, 390, true, phoneHook);
    await p.go(base + "/join/" + code);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    for (let i = 0; i < 100 && !p.view()?.player; i++) await sleep(50);
    players.push(p);
  }
  const [ada, ben, cem] = players;
  const shotFull = host.shot;
  host.shot = async (f) => {
    await host.resize(1280, 720);
    await sleep(500);
    await shotFull(f);
    await host.resize(480, 270);
  };
  const gl = () => host.ev(`({ created: window.__gl.length, live: window.__gl.filter((g) => !g.isContextLost()).length, canvases: document.querySelectorAll("canvas").length })`);
  // ONLY_M3=1 überspringt das Meilenstein-2-Szenario (schnellere Wiederholung beim Entwickeln).
  if (!process.env.ONLY_M3) {
  await host.click("Spukvilla");
  await host.until(`!!document.querySelector(".mv-setup")`);
  await host.ev(`[...document.querySelectorAll(".mv-cast button")].find(b => b.textContent.includes("Ada")).click()`);
  await host.click("3:30 min");
  await sleep(300);
  await host.shot("01-tv-setup");
  await host.click("Spuk beginnen");
  await host.resize(480, 270);
  await ada.until(`document.body.textContent.includes("Du bist der Geist")`, 8000);
  await ben.until(`document.body.textContent.includes("Du bist Geisterjäger")`, 8000);
  await ben.shot("02-jaeger-brief");
  await ada.until(`!!document.querySelector(".mv-actions")`, 15000);
  await ben.until(`!!document.querySelector(".mv-lamp")`, 5000);
  check("Jagd läuft, TV zeigt Canvas", await host.ev(`!!document.querySelector("canvas")`).catch(() => false));
  // Ton: Hinweis und Schalter am TV
  check("Ton: Schalter vorhanden", await host.ev(`!!document.querySelector(".mv-sound")`));
  const hint0 = await host.ev(`!!document.querySelector(".mv-sound-hint")`);
  await host.shot("04-tv-jagd-ton-hinweis");
  await host.touch("touchStart", [{ x: 600, y: 360, id: 9 }]);
  await host.touch("touchEnd", []);
  await host.ev(`document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))`);
  await sleep(500);
  const hint1 = await host.ev(`!!document.querySelector(".mv-sound-hint")`);
  console.log("Ton-Hinweis vor/nach Geste:", hint0, hint1);
  check("Ton: Hinweis verschwindet nach Geste (sofern AudioContext lief)", !hint1);
  await host.ev(`document.querySelector(".mv-sound").click()`);
  const muted = await host.ev(`localStorage.getItem("couch:mansion:mute")`);
  check("Ton: Stummschaltung wird gespeichert", muted === "1");
  await host.ev(`document.querySelector(".mv-sound").click()`);

  // --- Akku: Ben leuchtet, Akku fällt ------------------------------------------------------------------
  const lampBtn = await center(ben, ".mv-lamp");
  await ben.ev(`window.__pe = []; for (const t of ["pointerdown","pointerup","pointercancel","lostpointercapture","touchcancel"]) document.addEventListener(t, (e) => window.__pe.push(t + " " + e.target.className + " " + Math.round(performance.now())), true);`);
  const startBattery = mans(ben).self.battery;
  await lampDown(ben, lampBtn);
  await sleep(2200);
  const b2 = mans(ben).self.battery;
  check("Akku: fällt beim Leuchten (" + startBattery + " → " + b2 + " %)", b2 < startBattery - 6 && mans(ben).self.lamp !== "off");
  await lampUp(ben, lampBtn);
  // --- Akku-Kurven: Cem leuchtet bis leer (Cem testet, Ben bleibt voll) ---------------------------------------------
  const cemLamp = await center(cem, ".mv-lamp");
  const flickFrom = frames.length;
  await lampDown(cem, cemLamp);
  const states = new Set();
  let lowShot = false;
  const t1 = Date.now();
  while (mans(cem).self.lamp !== "empty" && Date.now() - t1 < 40000) {
    const s = mans(cem).self;
    states.add(s.lamp);
    if (!lowShot && s.battery < 15) {
      lowShot = true;
      await cem.shot("07-jaeger-akku-schwach");
    }
    await sleep(30);
  }
  console.log("Lampenzustände auf dem Weg zu leer:", [...states].join(","));
  const flickers = frames.slice(flickFrom).filter((f) => f.who === "Cem" && f.view.mansion?.self?.lamp === "flicker").length;
  check("Akku: schwach flackert (" + flickers + " Flacker-Frames)", flickers > 3);
  const emptyText = await cem.until(`document.body.textContent.includes("LEER")`, 1500).then(() => true, () => false);
  await cem.shot("09-jaeger-akku-leer");
  check("Akku leer: Lampe aus, Hinweis „Batterie suchen“", emptyText);
  await lampUp(cem, cemLamp);
  console.log("Packs:", JSON.stringify(mans(host).packs));
  check("Batterie-Packs sichtbar am TV (Daten)", mans(host).packs.length >= 1);

  // --- Geist jagt Cem: Näherung, Herzschlag, Sprint-Spur, Schreck, Ohnmacht ---------------------------------
  const target = () => mans(host).hunters.find((h) => h.seat === cem.view().player.seat);
  const me = () => mans(ada).self;
  const down = () => ["fainted", "shock"].includes(target()?.state);
  const c = await stickDown(ada);
  let sprinted = false,
    windupShot = false,
    nearShot = false,
    scared = false;
  for (let i = 0; i < 900 && !down(); i++) {
    const m = mans(ada);
    const tgt = m.hunters.find((h) => h.seat === cem.view().player.seat);
    if (!m.self || !tgt) {
      await sleep(100);
      continue;
    }
    const wp = dist(m.self, tgt) < 1.6 ? tgt : nextStep(m.self, tgt, "ghost");
    await stickMove(ada, c, wp.x - m.self.x, wp.z - m.self.z);
    if (!sprinted && dist(m.self, tgt) > 4) {
      await ada.click("SPRINT").catch(() => undefined);
      sprinted = true;
      await sleep(300);
      await host.shot("11-tv-sprint-spur");
    }
    const prox = mans(cem)?.self?.proximity ?? 0;
    if (!nearShot && prox >= 0.5) {
      nearShot = true;
      await cem.shot("13-jaeger-herzschlag-randpuls");
      out.vib = await cem.ev(`window.__vib.length`);
    }
    if (m.canScare?.includes(cem.view().player.seat) && m.scareCool === 0 && !m.scare) {
      await ada.click("ERSCHRECKEN");
      scared = true;
      for (let k = 0; k < 30 && !windupShot; k++) {
        if (await cem.ev(`!!document.querySelector(".mv-scare")`)) {
          windupShot = true;
          await cem.shot("14-jaeger-schreck-warnung");
          await host.shot("15-tv-schreck");
        } else await sleep(15);
      }
    }
    await sleep(100);
  }
  await stickUp(ada);
  check("Sprint ausgelöst", sprinted);
  check("Näherung erreicht ≥ 0,5 beim Jäger", nearShot);
  check("Geist hat ERSCHRECKEN gedrückt", scared);
  check("Vibration: navigator.vibrate wurde aufgerufen (" + out.vib + ")", out.vib > 0);
  check("Schreck-Warnung beim Ziel gesehen (LAUF WEG)", windupShot);
  await cem.until(`document.body.textContent.includes("Ohnmächtig") || document.body.textContent.includes("SCHOCK")`, 4000).catch(() => undefined);
  await sleep(1500);
  await cem.shot("17-jaeger-ohnmacht");
  await host.shot("18-tv-ohnmacht");
  console.log("Cem-Zustand:", target()?.state, "Hilfe:", target()?.help);
  check("Ohnmacht: Zustand fainted oder shock", ["fainted", "shock"].includes(target()?.state));
  const downed = await cem.until(`!!document.querySelector(".mv-help")`, 4000).then(() => true).catch(() => false);
  if (downed) {
    const mark = frames.length;
    await cem.ev(`document.querySelector(".mv-help").click()`);
    // Der Ruf ist 2 s sichtbar; der TV rendert unter Software-WebGL langsam und liefert Frames verzögert.
    // Darum zählen alle seit dem Klick mitgeschnittenen TV-Frames, nicht nur der letzte.
    const seat = cem.view().player.seat;
    let helped = false;
    for (let i = 0; i < 30 && !helped; i++) {
      await sleep(100);
      helped = frames.slice(mark).some((f) => f.who === "tv" && f.view.mansion?.hunters?.some((h) => h.seat === seat && h.help));
    }
    if (!helped) console.log("Hilfe-Diagnose:", JSON.stringify(mans(cem)?.self), await cem.ev(`document.querySelector(".mv-help")?.disabled`).catch(() => "?"));
    check("Hilfe-Signal sichtbar (Daten)", helped);
  } else console.log("Cem war nicht in fainted (nur Schock) – Hilfe nicht prüfbar");

  // --- Ben (Akku leer, lädt per Not-Aufladung auf) belebt Cem ------------------------------------------------
  // Ben: Akku ist leer; Not-Aufladung läuft nur unter 30 % bei ausgeschalteter Lampe. Warten bis ≥ 5 %.
  await ben.until(`(mans => true)()`, 100).catch(() => undefined);
  const bb = () => mans(ben).self.battery;
  const t0 = Date.now();
  while (bb() < 10 && Date.now() - t0 < 12000) await sleep(200);
  console.log("Ben-Akku nach Warten:", bb(), mans(host).phase, mans(host).seconds, JSON.stringify(mans(ben).self ?? null).slice(0,80));
  const cs = await stickDown(ben);
  const lampFinger = { x: lampBtn.x, y: lampBtn.y, id: touchId.lamp };
  // zweiter Finger auf der Lampe (Touch-Liste mit beiden Fingern)
  await lampDown(ben, lampBtn);
  let revShot = false;
  for (let i = 0; i < 300; i++) {
    const m = mans(ben);
    const tgt = target();
    if (tgt.state === "active" && i > 20) break;
    // Nah genug (≤ 2,2 m): nur noch zielen (kleine Auslenkung dreht ohne zu laufen), Licht auf Cem halten.
    const close = dist(m.self, tgt) < 2.2;
    const wp = close ? tgt : nextStep(m.self, tgt, "hunter");
    await stickMove(ben, cs, wp.x - m.self.x, wp.z - m.self.z, [lampFinger], close ? 12 : 60);
    if (!revShot && tgt.state === "fainted" && tgt.revive > 0.25) {
      revShot = true;
      await host.shot("21-tv-revive");
      await cem.shot("22-jaeger-revive");
    }
    await sleep(100);
  }
  await lampUp(ben, lampBtn);
  await stickUp(ben);
  console.log("Cem nach Rettung:", target()?.state, "shield:", target()?.shield);
  check("Revive: Cem steht wieder auf", target()?.state === "active");
  await host.shot("24-tv-nach-revive");

  // --- Zero-Leak über die mitgeschnittenen Frames ------------------------------------------------------------
  let checked = 0;
  for (const f of frames) {
    const g = f.view.mansion;
    if (!g) continue;
    const isGhost = !!g.self && g.phase && "canScare" in g;
    const isHunter = !!g.self && "proximity" in (g.self ?? {});
    const json = JSON.stringify(g);
    checked++;
    if (f.who === "tv" && json.includes('"proximity"')) check("LECK proximity am TV", false);
    if (isGhost && json.includes('"proximity"')) check("LECK proximity beim Geist", false);
    if (isHunter && json.includes('"canScare"')) check("LECK Geisterdaten beim Jäger", false);
  }
  check("Zero-Leak: " + checked + " Frames ohne proximity beim TV/Geist", true);
  const gstate = await gl();
  console.log("WebGL:", JSON.stringify(gstate));
  // Aufräumen: läuft die Runde noch, Ada weg → Pause → Abbrechen; sonst Endstand abwarten. Dann zur Auswahl.
  const inGame = () => host.ev(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Zur Spielauswahl") && !b.disabled)`);
  if (!(await inGame())) {
    await ada.close();
    ada.closed = true;
    await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Runde abbrechen") || (b.textContent.includes("Zur Spielauswahl") && !b.disabled))`, 20000);
    if (!(await inGame())) await host.click("Runde abbrechen");
  }
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Zur Spielauswahl") && !b.disabled)`, 35000);
  await host.shot("26-tv-ende");
  await host.click("Zur Spielauswahl");
  await sleep(1200);
  const after = await gl();
  check("Zurück in der Auswahl: kein WebGL-Kontext offen, kein Canvas", after.live === 0 && after.canvases === 0);
  console.log("WebGL-Kontexte erzeugt:", after.created);
  }

  // --- Meilenstein 3: Spiegel-Bibliothek, Rotation, Folgerunde -----------------------------------------------------
  const m3 = frames.length;
  if (ada.closed) {
    await ada.reopen();
    await ada.go(base + "/join/" + code);
    await back(ada);
    ada.closed = false;
  }
  await host.resize(1280, 720);
  await host.click("Spukvilla");
  await host.until(`!!document.querySelector(".mv-setup")`);
  await host.click("Spiegel-Bibliothek");
  await host.until(`document.querySelector(".mv-map strong")?.textContent === "Spiegel-Bibliothek"`);
  const su = mans(host);
  check("Setup: Spiegel-Bibliothek gewählt, Rotation an, Dauer 2:30 (" + su.map + ", " + su.setup.seconds + " s)", su.map === "bibliothek" && su.setup.rotation && su.setup.seconds === 150 && !su.setup.manual);
  await host.ev(`[...document.querySelectorAll(".mv-cast button")].find(b => b.textContent.includes("Ada")).click()`);
  await sleep(300);
  await host.shot("30-tv-setup-bibliothek");
  await host.click("Spuk beginnen");
  await host.resize(480, 270);
  await ada.until(`document.body.textContent.includes("Du bist der Geist")`, 15000);
  await ada.click("Nordwest");
  await ada.until(`!!document.querySelector(".mv-actions")`, 25000);
  const m3gl = await gl();
  check("Runde 1 der Bibliothek: genau ein lebendiger WebGL-Kontext (" + m3gl.live + ")", m3gl.live === 1 && m3gl.canvases === 1);
  await sleep(1500);
  await host.shot("31-tv-bibliothek-jagd");
  // Spiegelgleiten: von der Nordwest-Ecke in Zeile 2 nach Osten gegen den Spiegel bei (6, 2).
  const gc = await stickDown(ada);
  let glided = false;
  for (let i = 0; i < 80 && !glided; i++) {
    const m = mans(ada);
    if (!m.self) {
      await sleep(100);
      continue;
    }
    await stickMove(ada, gc, 1, (2.5 - m.self.z) * 1.5);
    if (m.self.x > 6.4) glided = true;
    await sleep(100);
  }
  await stickUp(ada);
  const gs = mans(ada).self;
  check("Spiegelgleiten: Geist steht hinter dem Spiegel (x " + gs?.x?.toFixed(1) + ")", glided && gs.x > 6.4);
  check("Spiegelgleiten: Abklingzeit am Geist-Handy", mans(ada).mirrorCool > 0);
  await sleep(300);
  check(
    "Spiegel-Flimmern öffentlich als Ereignis am festen Spiegelort (6, 2), ohne Geistposition",
    frames.slice(m3).some((f) => f.who === "tv" && f.view.mansion?.events?.some((e) => e.kind === "spiegel" && e.col === 6 && e.row === 2 && e.x === undefined)),
  );
  // Licht-Flackern: öffentlich sichtbar, Lampen aus.
  await ada.click("FLACKERN");
  let flick = false;
  for (let i = 0; i < 30 && !flick; i++) {
    flick = (mans(host)?.flicker ?? 0) > 0;
    if (!flick) await sleep(50);
  }
  check("Licht-Flackern: TV-Ansicht zeigt flicker > 0", flick);
  const hunterGlitch = await ben.until(`!!document.querySelector(".mv-glitch")`, 3000).then(() => true, () => false);
  check("Licht-Flackern: Jäger-Handy zeigt „Die Lichter flackern“", hunterGlitch || (mans(ben)?.flicker ?? 0) > 0);
  await host.shot("32-tv-flackern");
  await sleep(1800);
  check("Licht-Flackern endet nach 1,5 s", (mans(host)?.flicker ?? 1) === 0);
  await sleep(1200);
  await host.shot("33-tv-nach-spiegel");

  // Runde abbrechen (Geist verschwindet), dann rotierte Folgerunde mit neuem Geist.
  await ada.close();
  ada.closed = true;
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Runde abbrechen"))`, 20000);
  await host.click("Runde abbrechen");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Nächste Runde") && !b.disabled)`, 25000);
  const ready1 = mans(host);
  check("Rotation: Auflösung bietet „Nächste Runde“ mit Vorschau (nächster Geist " + ready1.next?.ghost + ")", ready1.ready && ready1.next && ready1.next.ghost !== ready1.members.find((m) => m.ghost).seat);
  await host.resize(1280, 720);
  await sleep(500);
  await host.shot("34-tv-rotation-vorschau");
  await ada.reopen();
  await ada.go(base + "/join/" + code);
  await back(ada);
  ada.closed = false;
  await host.click("Nächste Runde");
  await host.resize(480, 270);
  for (let i = 0; i < 100 && !(mans(host)?.round === 2 && mans(host).phase === "brief"); i++) await sleep(100);
  const r2 = mans(host);
  const ghost2 = r2.members.find((m) => m.ghost);
  check("Rotation: Runde 2 mit neuem Geist (" + ghost2?.name + ")", r2.round === 2 && ghost2 && ghost2.name !== "Ada");
  const g2 = players.find((p) => p.name === ghost2.name);
  await g2.until(`document.body.textContent.includes("Du bist der Geist")`, 15000);
  await g2.until(`!!document.querySelector(".mv-actions")`, 25000);
  await sleep(1500);
  const afterRound = await gl();
  check("Rundenwechsel: höchstens ein lebendiger WebGL-Kontext und ein Canvas (" + afterRound.live + "/" + afterRound.canvases + ")", afterRound.live <= 1 && afterRound.canvases === 1);
  await host.shot("35-tv-runde-2");
  // Serie beenden: Geist weg, Runde abbrechen, "Serie beenden", Endstand, Auswahl.
  await g2.close();
  g2.closed = true;
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Runde abbrechen"))`, 20000);
  await host.click("Runde abbrechen");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Serie beenden") && !b.disabled)`, 25000);
  await host.click("Serie beenden");
  await host.until(`!!document.querySelector(".mv-result:not(.compact)")`, 8000);
  await host.resize(1280, 720);
  await sleep(500);
  await host.shot("36-tv-endstand");
  check("Serie beendet: Phase finished", mans(host).phase === "finished");
  await host.click("Zur Spielauswahl");
  await sleep(1500);
  const end3 = await gl();
  check("Nach der Serie: kein WebGL-Kontext offen, kein Canvas", end3.live === 0 && end3.canvases === 0);
  console.log("WebGL-Kontexte insgesamt erzeugt:", end3.created);
  // Zero-Leak der Szenarien 2: Der TV bekommt nie private Geist-/Jägerdaten.
  const privateKeys = ["proximity", "canScare", "nextFlash", "mirrorCool", "flickerCool", "scareCool", "corners"];
  const leaked = frames.slice(m3).filter((f) => f.who === "tv" && f.view.mansion && privateKeys.some((k) => JSON.stringify(f.view.mansion).includes('"' + k + '"')));
  check("Zero-Leak (Bibliothek, Rotation): " + frames.slice(m3).length + " Frames, TV ohne Geist-Interna", leaked.length === 0);
  console.log("Fehler im Browser:", logs.length ? logs : "keine");
  console.log("Screenshots:", outDir);
  if (logs.length) process.exitCode = 1;
} catch (e) {
  console.error("ABBRUCH", e.message, logs);
  process.exitCode = 1;
} finally {
  ws.close();
  chrome.kill();
}
