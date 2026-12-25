// Prüft Mario Chase in Chrome headless über die echte Oberfläche (Spec Kapitel 4, M4): ein TV (1280 × 720), sechs Handys
// quer (844 × 390) und ein spät beitretendes Handy hochkant (390 × 844), alle in getrennten Profilen.
//
// Gespielt wird: Kartenwahl über alle drei Arenen, Vorsprung, Jagd, „HIER!“, Hechtsprung, Stern (der Läufer läuft per
// Touch-Stick zur Mitte), Fang mit Zeitlupe, Rotation mit Zuschauern und spätem Beitritt, Ausfälle (Fänger, Läufer mit
// „Weiter warten“, alle Fänger, der Fernseher selbst) samt Rückkehr, Abbruch, ein Raum ohne WebGL (2D-Fallback) und die
// Rückkehr in die Lobby. Geprüft werden dabei
//   · alle mitgeschnittenen Socket.IO-Frames gegen Whitelist und Wertsuche (tests/hunt-proof.ts, Zero-Leak),
//   · die Pixel-Verdeckung (Läufer samt Lampion, Stern und Funken hinter Mauerwerk = Bild ohne Läufer),
//   · keine Konsolenfehler,
//   · die Speicherfreigabe (window.__couch3d: 0 Geometrien / 0 Texturen, kein offener WebGL-Kontext, Audio geschlossen).
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/hunt-browser.mjs [Ausgabeordner] [1|2]
// Teil 1 ist die große Serie im Hafen, Teil 2 der Rest (Moor, Garten, zwei Fänger, Raum ohne WebGL). Ohne Angabe laufen
// beide nacheinander. Sie brauchen einander nicht und dürfen gleichzeitig laufen, dann mit eigenem Ausgabeordner
// und am besten mit ANGLE=d3d11.
// Die Rotation hat keinen Knopf mehr am Fernseher; das Skript schaltet sie über dessen Verbindung ein.
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary),
// ANGLE (Standard swiftshader = Software; mit Grafikkarte unter Windows d3d11, das entlastet die CPU deutlich),
// DEBUG_PORT (nur nötig, wenn derselbe Teil mehrfach gleichzeitig läuft).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [, , outDir = path.join(os.tmpdir(), "couch-hunt-browser"), part] = process.argv;
if (part && part !== "1" && part !== "2") throw Error("Teil 1 oder 2, nicht „" + part + "“");
const runs = (n) => !part || part === String(n);
const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const chromePath =
  process.env.CHROME ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "google-chrome";
const debugPort = Number(process.env.DEBUG_PORT ?? 9335 + Number(part ?? 0));
const angle = process.env.ANGLE ?? "swiftshader";
fs.mkdirSync(outDir, { recursive: true });
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + outDir + "/profile",
    "--no-first-run",
    "--use-angle=" + angle,
    ...(angle === "swiftshader" ? ["--enable-unsafe-swiftshader"] : []),
    "--autoplay-policy=no-user-gesture-required",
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
  } else if (m.method === "Runtime.exceptionThrown" || (m.method === "Runtime.consoleAPICalled" && m.params.type === "error")) {
    // Der Raum ohne WebGL meldet den fehlenden Kontext absichtlich; das ist hier kein Fehler.
    if (names.get(m.sessionId) === "tv-ohne-webgl" && /Error creating WebGL context/.test(JSON.stringify(m.params))) return;
    logs.push(names.get(m.sessionId) + ": " + JSON.stringify(m.params).slice(0, 400));
  }
};
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++next;
    pending.set(id, (m) => (m.error ? rej(Error(method + ": " + m.error.message)) : res(m.result)));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
// Zählt alle WebGL-Kontexte des TVs (erzeugt, noch lebendig) und alle AudioContexts, damit ein Leck beim Karten-, Runden- und
// Seitenwechsel auffällt.
const glHook = `window.__gl = []; const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { const c = orig.call(this, type, ...a); if (c && /webgl/.test(String(type))) window.__gl.push(c); return c; };
  window.__ac = []; const A = window.AudioContext; if (A) window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ac.push(this); } };`;
// Merkt sich die Verbindung des Fernsehers für Befehle, die der Server kennt, die aber keinen Knopf mehr haben.
const wsHook = `window.__ws = []; const W = window.WebSocket; window.WebSocket = class extends W { constructor(...a) { super(...a); window.__ws.push(this); } };`;
// Ein Raum ohne WebGL: Der Renderer scheitert, der Fernseher fällt auf das 2D-Radar zurück.
const noGlHook = `window.__gl = 0; const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { if (/webgl/.test(String(type))) { window.__gl++; return null; } return orig.call(this, type, ...a); };`;
async function page(name, width, height, mobile, hook) {
  const { browserContextId } = await send("Target.createBrowserContext");
  let targetId, sessionId;
  let size = { width, height };
  // Öffnet den Tab im selben Browserprofil (localStorage und damit das Sitzungstoken bleiben erhalten).
  async function open() {
    ({ targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId }));
    ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
    names.set(sessionId, name);
    await send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile }, sessionId);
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
    reopen: open,
    view: () => views.get(sessionId),
    go: (url) => send("Page.navigate", { url }, sessionId),
    tap: async (x, y) => {
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }, sessionId);
    },
    resize: (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }, sessionId).then(() => (size = { width: w, height: h })),
    touch: (type, points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p, id) => ({ ...p, id })) }, sessionId),
    shot: async (file) => {
      const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      fs.writeFileSync(outDir + "/" + file + ".png", Buffer.from(data, "base64"));
    },
    until: async (expr, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await ev(expr).catch(() => false)) return;
        await sleep(100);
      }
      throw Error(name + " wartet vergeblich auf: " + expr);
    },
    click: (text) =>
      ev(`(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.includes(${JSON.stringify(text)}) && !b.disabled); if (!b) throw Error("Knopf fehlt: " + ${JSON.stringify(text)}); b.click(); return true; })()`),
    overflow: () => ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || document.scrollingElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll(".hunt, .hu-card")].some(e => e.scrollHeight > e.clientHeight + 1)`),
  };
}
const setInput = (sel, v) =>
  `(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;
const check = (label, ok) => {
  console.log((ok ? "ok    " : "FEHLER") + " " + label);
  if (!ok) process.exitCode = 1;
  return ok;
};

import { grid, inView, opaque, solidFor, view } from "../src/shared/hunt.ts";
import { clearLine } from "../src/shared/heist.ts";
import { audit, tally } from "../tests/hunt-proof.ts";

// Mittelpunkt und zwölf Punkte auf dem 0,8-m-Kreis um die Läuferfigur.
const ring = (p) => [p, ...Array.from({ length: view.samples }, (_, i) => ({ x: p.x + Math.cos((i * 2 * Math.PI) / view.samples) * view.ring, z: p.z + Math.sin((i * 2 * Math.PI) / view.samples) * view.ring }))];
// Läufer-Standort im Bild einer Fängerfigur: `hidden` = vollständig hinter Mauerwerk, sonst frei einsehbar.
function spot(arena, chaser, f, hidden) {
  const solid = opaque(grid(arena), true);
  const eye = { x: chaser.x, z: chaser.z, yaw: chaser.yaw };
  let best;
  for (let row = 1; row < 21; row++)
    for (let col = 1; col < 31; col++) {
      if (solid(col, row)) continue;
      const p = { x: col + 0.5, z: row + 0.5 };
      const d = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (d < 3 || d > 9 || !inView(eye, p, f)) continue;
      const open = ring(p).map((q) => clearLine(eye.x, eye.z, q.x, q.z, solid));
      if (hidden ? open.some(Boolean) : !open.every(Boolean)) continue;
      const score = Math.abs(d - (hidden ? 5 : 4));
      if (!best || score < best.score) best = { ...p, score };
    }
  return best;
}
// Weg über das Raster (ohne Rutschen): Mittelpunkte der Kacheln von `from` bis `to`.
// `avoid`: Positionen (Fänger), um die der Weg einen Bogen von gut zwei Metern macht, sonst würde der Läufer sich selbst fangen.
function route(arena, from, to, avoid = []) {
  const base = solidFor(grid(arena), true);
  const solid = (c, r) => base(c, r) || avoid.some((a) => Math.hypot(a.x - (c + 0.5), a.z - (r + 0.5)) < 2.2 && Math.hypot(from.x - (c + 0.5), from.z - (r + 0.5)) > 1.2);
  const key = (c, r) => r * 32 + c;
  const goal = [Math.floor(to.x), Math.floor(to.z)];
  const prev = new Map([[key(...goal), null]]);
  for (const queue = [goal]; queue.length; ) {
    const [c, r] = queue.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c + dc, r + dr];
      if (n[0] < 0 || n[1] < 0 || n[0] > 31 || n[1] > 21 || solid(n[0], n[1]) || prev.has(key(...n))) continue;
      prev.set(key(...n), [c, r]);
      queue.push(n);
    }
  }
  const out = [];
  let at = [Math.floor(from.x), Math.floor(from.z)];
  while (prev.has(key(...at)) && prev.get(key(...at))) {
    at = prev.get(key(...at));
    out.push({ x: at[0] + 0.5, z: at[1] + 0.5 });
  }
  return out;
}

// Nächste begehbare Kachel zu (x, z), damit Ziele nicht in einer Mauer liegen.
function openNear(arena, x, z) {
  const solid = solidFor(grid(arena), true);
  let best;
  for (let r = 0; r < 22; r++)
    for (let c = 0; c < 32; c++)
      if (!solid(c, r) && (!best || Math.hypot(c + 0.5 - x, r + 0.5 - z) < best.d)) best = { x: c + 0.5, z: r + 0.5, d: Math.hypot(c + 0.5 - x, r + 0.5 - z) };
  return best;
}
const stickBox = (p) =>
  p.ev(`(() => { const r = document.querySelector(".mv-stick-area")?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
// Läufer-Handy: legt den Daumen auf den Stick und lenkt per Touch-Bewegung auf `target`, bis `done()` gilt.
async function driveRunner(p, arena, target, done, ms = 45000, avoid = () => [], where = () => p.view()?.hunt?.self, facing = false) {
  const box = await stickBox(p);
  if (!box) throw Error("Kein Stick auf dem Läufer-Handy");
  const end = Date.now() + ms;
  let down = false;
  try {
    while (Date.now() < end && !done()) {
      const me = where();
      const goal = typeof target === "function" ? target() : target;
      if (me && goal) {
        const near = Math.hypot(goal.x - me.x, goal.z - me.z) < 2.2;
        const path = near ? [] : route(arena, me, goal, avoid());
        // Versperrt ein stehender Fänger den einzigen Weg, geht es notfalls knapp an ihm vorbei.
        const way = near ? goal : ((path.length ? path : route(arena, me, goal)).find((c) => Math.hypot(c.x - me.x, c.z - me.z) > 0.5) ?? goal);
        const d = Math.hypot(way.x - me.x, way.z - me.z) || 1;
        if (!down) {
          await p.touch("touchStart", [{ x: box.x, y: box.y }]);
          down = true;
        }
        // Läufer: Stick zeigt Himmelsrichtungen. Fänger: Stick ist auf ihre Blickrichtung bezogen (hoch = vor, Seite = lenken).
        let vx = (way.x - me.x) / d,
          vz = (way.z - me.z) / d;
        if (facing) {
          // Gedämpft (höchstens 126°, also nie „umdrehen“), sonst pendelt die Figur, sobald die Ansichten nachhinken.
          const turn = Math.atan2(way.z - me.z, way.x - me.x) - me.yaw;
          const rel = 0.7 * Math.atan2(Math.sin(turn), Math.cos(turn));
          vx = Math.sin(rel);
          vz = -Math.cos(rel);
        }
        await p.touch("touchMove", [{ x: box.x + 66 * vx, y: box.y + 66 * vz }]);
      }
      await sleep(70);
    }
  } finally {
    if (down) await p.touch("touchEnd", []);
  }
  return done();
}

try {
  // __probeEnabled schaltet den Prüfhaken in scene.ts frei, der Kacheln mit und ohne Läufer rendert und Pixel-Hashes liefert.
  let host = await page("tv", 1280, 720, false, glHook + wsHook + " window.__probeEnabled = true;");
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const joinAs = async (name, width = 844, height = 390, room = code) => {
    const p = await page(name, width, height, true);
    await p.go(base + "/join/" + room);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    // Mitten in einer Partie zeigt das Handy gleich die Spielansicht, nicht „Hi, …“.
    for (let i = 0; i < 200 && !p.view()?.player; i++) await sleep(50);
    if (!p.view()?.player) throw Error(name + " kam nicht in den Raum");
    return p;
  };
  const players = [];
  for (const name of ["Ada", "Ben", "Cem", "Dia", "Eli", "Fay"]) players.push(await joinAs(name));
  const bySeat = new Map(players.map((p) => [p.view().player.seat, p]));
  const hunt = () => host.view().hunt;
  const until = async (label, test, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (test()) return;
      await sleep(100);
    }
    throw Error("Wartet vergeblich auf: " + label + " (Phase " + hunt()?.phase + ")");
  };
  const reconnect = async (p, room = code) => {
    await p.reopen();
    await p.go(base + "/join/" + room);
    await p.until(`!!document.querySelector(".hunt, .hu-pad, .hu-message, .hu-card")`, 10000).catch(() => {});
    // Erst weitermachen, wenn die neue Verbindung ihre erste Ansicht erhalten hat.
    for (let i = 0; i < 200 && !p.view()?.hunt; i++) await sleep(50);
  };
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Mario Chase") && !b.disabled)`);
  await host.click("Mario Chase");
  await host.until(`!!document.querySelector(".hu-setup")`);
  check("Setup: sechs Spieler, fünf spielen, einer schaut zu, eine Runde ist Standard", hunt().members.length === 5 && hunt().watchers.length === 1 && hunt().setup.rotation === false);
  await host.shot("00-tv-setup");
  await bySeat.get(hunt().watchers[0]).shot("00b-zuschauer-setup");
  const gl = () => host.ev(`({ created: window.__gl.length, live: window.__gl.filter((g) => !g.isContextLost()).length })`);
  check("Kein WebGL im Setup", (await gl()).live === 0);

  const sounds = () => host.ev(`window.__ac.filter((c) => c.state !== "closed").length`);
  let sounding = 0;
  const stats = [];
  const seenRunners = new Map();
  // Eine Serie auf einer Arena: `rounds` Runden mit Rotation. Eine Runde endet über `scenario[r]` (liefert true, wenn sie schon
  // aufgelöst ist) oder über Läufer-Trennung und „Runde abbrechen“.
  async function series(key, name, rounds, scenario = {}) {
    await host.click(name);
    await until("Arena " + key, () => hunt().arena === key, 5000);
    await host.ev(`window.__ws.findLast((w) => w.readyState === 1).send("42" + JSON.stringify(["hunt", ${JSON.stringify(hunt().id)}, ${hunt().round}, { type: "rotation", on: true }]))`);
    await until("Rotation", () => hunt().setup.rotation === true, 5000);
    await host.shot(`${key}-0-setup`);
    check(`${key}: Arena im Setup gewählt, Vorschau zeigt ${grid(key).def.name}`, hunt().arena === key && (await host.ev(`document.querySelector(".hu-arenas [aria-pressed=true]").textContent.includes(${JSON.stringify(name)})`)));
    await host.click("Jagd beginnen");
    const runners = [];
    for (let r = 1; r <= rounds; r++) {
      await until("Vorphase Runde " + r, () => hunt().phase === "brief" && hunt().round === r);
      const f = hunt().chasers.length;
      await host.until(`!!document.querySelector("canvas.hu-canvas")`, 15000);
      await sleep(1200);
      // Ein echter Klick schaltet den Ton des Spiels frei.
      await host.tap(640, 300);
      sounding = await sounds();
      await host.shot(`${key}-${r}-1-brief`);
      await until("Jagd", () => hunt().phase === "chase", 20000);
      await sleep(4500);
      const runnerSeat = hunt().members.find((m) => m.runner).seat;
      runners.push(runnerSeat);
      await host.shot(`${key}-${r}-2-chase`);
      await bySeat.get(runnerSeat).shot(`${key}-${r}-3-laeufer`);
      await bySeat.get(hunt().chasers[0].seat).shot(`${key}-${r}-4-faenger`);
      check(`${key} R${r}: WebGL-Canvas statt Fallback, ${f} Fänger`, (await host.ev(`!!document.querySelector("canvas.hu-canvas") && !document.querySelector(".hu-radar")`)) && f >= 1);
      const meta = await host.ev(`({ ...document.querySelector("canvas.hu-canvas").dataset })`);
      // Verdeckung und Bildzeit (nur in der letzten Runde je Arena, danach friert die Probe die Schleife ein).
      if (r === rounds && !scenario.noProbe) {
        const c = hunt().chasers[0];
        const hid = spot(key, c, f, true),
          vis = spot(key, c, f, false);
        const probe = (at, put) => host.ev(`window.__huntProbe(${c.seat}, ${JSON.stringify(at)}, ${JSON.stringify(put)})`);
        if (hid && vis) {
          const none = await probe(null),
            covered = await probe({ x: hid.x, z: hid.z }),
            seen = await probe({ x: vis.x, z: vis.z });
          check(`${key}: Läufer hinter Mauerwerk (samt Lampion, Stern, Funken) – Kachel pixelgleich wie ohne Läufer`, none.hash === covered.hash);
          check(`${key}: Kontrolle – frei stehender Läufer verändert das Bild`, none.hash !== seen.hash);
          stats.push({ key, f, ms: none.ms.toFixed(1), calls: none.calls, triangles: none.triangles, fps: meta.fps, level: meta.level });
          console.log(`      ${key} f=${f}: ${none.ms.toFixed(1)} ms für ${f} Kacheln, ${none.calls} Draw-Calls, ${none.triangles} Dreiecke (${angle})`);
        } else check(`${key}: Standorte für die Verdeckungsprobe gefunden`, false);
        // Standbilder vor und in jeder Rutsche (Torbogen, Bodenbelag, Rutsch-Pose), solange die Schleife noch läuft.
        for (const [i, s] of grid(key).slides.entries()) {
          const yaw = Math.atan2(s.dr, s.dc),
            at = (cell, back) => ({ x: cell.col + 0.5 - s.dc * back, z: cell.row + 0.5 - s.dr * back, yaw });
          const before = await probe(null, { ...at(s.cells[0], 2.5), pose: "run" });
          fs.writeFileSync(`${outDir}/${key}-slide${i}-a-vor.png`, Buffer.from(before.image.split(",")[1], "base64"));
          const inside = await probe(null, { ...at(s.cells[1], 0), pose: "slide" });
          fs.writeFileSync(`${outDir}/${key}-slide${i}-b-in.png`, Buffer.from(inside.image.split(",")[1], "base64"));
        }
      }
      const resolved = await scenario[r]?.(runnerSeat);
      if (!resolved) {
        // Runde beenden: Läufer-Tab schließen → Pause → „Runde abbrechen“.
        const runnerPage = bySeat.get(runnerSeat);
        await runnerPage.close();
        await until("Läufer getrennt", () => hunt().paused === "laeufer", 10000);
        await host.click("Runde abbrechen");
        await until("Ergebnis bereit", () => hunt().phase === "result" && hunt().ready, 25000);
        await reconnect(runnerPage);
        await until("Läufer wieder da", () => host.view().players.find((p) => p.seat === runnerSeat)?.online, 10000);
      }
      await until("Ergebnis bereit", () => (hunt().phase === "result" && hunt().ready) || hunt().phase === "finished", 25000);
      await host.shot(`${key}-${r}-5-ergebnis`);
      if (r < rounds) {
        check(`${key} R${r}: Vorschau der nächsten Runde (andere Person läuft)`, !!hunt().next && hunt().next.runner !== runnerSeat && hunt().next.round === r + 1);
        await host.click("Nächste Runde");
      }
    }
    check(`${key}: Rotation wechselt den Läufer`, new Set(runners).size === runners.length);
    seenRunners.set(key, runners);
    await host.click("Serie beenden");
    await until("Serie beendet", () => hunt().phase === "finished", 8000);
    await host.shot(`${key}-6-serie`);
  }

  // --- Serie 1 (Hafen): das volle Programm. ----------------------------------------------------------------------------
  let gus;
  const scenarios = {
    // Runde 1: Ruf, Sprung, Fänger- und Läuferausfall, später Beitritt, Stern, Fang mit Zeitlupe.
    1: async (runnerSeat) => {
      const runner = bySeat.get(runnerSeat);
      const [c1, c2, c3] = hunt().chasers;
      await bySeat.get(c1.seat).click("HIER!");
      await until("Ruf erscheint am Fernseher", () => hunt().events.some((e) => e.kind === "hier" && e.seat === c1.seat), 3000);
      check("„HIER!“: Ereignis mit Zone des Rufers, Schild am Fernseher", hunt().events.find((e) => e.kind === "hier" && e.seat === c1.seat).zone === hunt().chasers.find((c) => c.seat === c1.seat).zone && (await host.ev(`!!document.querySelector(".hu-call")`)));
      await host.shot("hafen-1-6-hier");
      await bySeat.get(c2.seat).click("HECHTSPRUNG");
      await until("Hechtsprung", () => hunt().chasers.find((c) => c.seat === c2.seat).pose !== "run", 3000);
      check("Hechtsprung vom Handy: Pose am Fernseher " + hunt().chasers.find((c) => c.seat === c2.seat).pose, true);

      // Ein Fänger fällt aus: seine Kachel zeigt „getrennt“, die Runde läuft weiter, nach der Rückkehr ist er wieder da.
      await bySeat.get(c3.seat).close();
      await until("Fänger getrennt", () => hunt().chasers.find((c) => c.seat === c3.seat).online === false, 15000);
      const t0 = hunt().tick;
      const tw = Date.now();
      for (let i = 0; i < 60 && hunt().tick <= t0 + 5; i++) await sleep(100);
      const waited = Date.now() - tw;
      const gone = await host.ev(`!!document.querySelector(".hu-tile.off .hu-gone")`);
      check("Fänger getrennt: Kachel „getrennt“, Jagd läuft weiter" + ` (Phase ${hunt().phase}, Pause ${hunt().paused}, Takte ${hunt().tick - t0} nach ${waited} ms, Kachel ${gone})`, !hunt().paused && hunt().tick > t0 + 5 && gone);
      await host.shot("hafen-1-7-faenger-getrennt");
      await reconnect(bySeat.get(c3.seat));
      await until("Fänger wieder da", () => hunt().chasers.find((c) => c.seat === c3.seat).online === true, 8000);
      check("Fänger zurück: Handy zeigt wieder den Fänger-Bildschirm", await bySeat.get(c3.seat).ev(`!!document.querySelector(".hu-pad.chaser")`));

      // Später Beitritt: hochkant, als Zuschauer, ohne Läuferwissen.
      gus = await joinAs("Gus", 390, 844);
      bySeat.set(gus.view().player.seat, gus);
      await until("Zuschauer", () => hunt().watchers.includes(gus.view().player.seat), 5000);
      await gus.until(`!!document.querySelector(".hu-pad, .hu-message")`, 5000);
      check("Später Beitritt (390 × 844): Zuschauer-Ansicht ohne Läufer und Meter, nichts läuft über", gus.view().hunt.role === "watch" && !JSON.stringify(gus.view().hunt).includes('"runner":{') && !(await gus.overflow()));
      await gus.shot("hafen-1-8-spaeter-zuschauer");

      // Läufer fällt aus: Pause, Warteanzeige, „Weiter warten“, Rückkehr nach 2 s an derselben Stelle.
      const before = runner.view().hunt.self;
      await runner.close();
      await until("Läufer-Pause", () => hunt().paused === "laeufer", 15000);
      await until("Wartezähler", () => hunt().waited >= 2, 6000);
      check("Läufer-Pause: Fernseher zeigt Warteanzeige, Weiter warten und Abbrechen", await host.ev(`(() => { const t = document.querySelector(".hu-pause")?.innerText ?? ""; return t.includes("getrennt") && t.includes("90 s") && t.includes("Weiter warten") && t.includes("Runde abbrechen"); })()`));
      check("Läufer-Pause: Fänger-Handys melden die Pause", (await bySeat.get(c1.seat).ev(`document.querySelector(".hu-status")?.innerText ?? ""`)).includes("Läufer ist getrennt"));
      await host.shot("hafen-1-9-laeufer-pause");
      await host.click("Weiter warten");
      await until("Zähler startet neu", () => hunt().waited <= 1, 3000);
      check("„Weiter warten“ setzt die Frist zurück", true);
      await reconnect(runner);
      await until("Pause vorbei", () => !hunt().paused, 8000);
      const after = runner.view().hunt.self;
      check("Läufer zurück: Runde läuft an derselben Stelle weiter", Math.hypot(after.x - before.x, after.z - before.z) < 3 && hunt().phase === "chase");

      // Die Fänger warten in der Mitte, wo auch der Stern liegt. Jeder läuft per Stick bis in eine Ecke, damit er dem Läufer
      // nicht im Weg steht. Gelenkt wird nach der Ansicht des Läufer-Handys: Der Fernseher rechnet 3D und hinkt unter Last nach.
      const live = () => runner.view().hunt;
      // In Software kostet das große 3D-Bild so viel Rechenzeit, dass auch die Handys stocken. Beim Fahren genügt ein kleines.
      const small = async (on) => {
        if (angle !== "swiftshader") return;
        await host.resize(...(on ? [320, 180] : [1280, 720]));
        await sleep(500);
      };
      await small(true);
      const mine = runner.view().hunt.self;
      const corners = [[6, 5], [26, 5], [6, 17], [26, 17]].map(([x, z]) => openNear("hafen", x, z)).filter((q) => Math.hypot(q.x - mine.x, q.z - mine.z) > 10);
      await Promise.all(
        hunt().chasers.map((c, i) =>
          driveRunner(
            bySeat.get(c.seat), "hafen", corners[i % corners.length],
            () => {
              const me = live().chasers.find((q) => q.seat === c.seat),
                to = corners[i % corners.length];
              return Math.hypot(me.x - to.x, me.z - to.z) < 2.5 || live().phase !== "chase";
            },
            30000, () => [live().self],
            () => live().chasers.find((q) => q.seat === c.seat),
            true,
          ),
        ),
      );
      const away = live().chasers.filter((c) => Math.hypot(c.x - 16, c.z - 11) > 6).length;
      check(`Fänger gehen per Stick auseinander (${away} von ${live().chasers.length} haben die Mitte verlassen)`, live().phase === "chase" && away === live().chasers.length);
      await small(false);
      await host.shot("hafen-1-9b-faenger-verteilt");

      // Stern: Der Läufer läuft per Stick zur Mitte, sobald er erscheint.
      await until("Stern erscheint", () => hunt().star.state === "on", 80000);
      await host.shot("hafen-1-10-stern-da");
      await small(true);
      const got = await driveRunner(runner, "hafen", { x: 16, z: 11 }, () => live().star.state === "held" || live().phase !== "chase", 40000, () => live().chasers);
      await small(false);
      await until("Stern am Fernseher", () => hunt().star.state === "held" || hunt().phase !== "chase", 20000);
      const banner = await host.ev(`document.querySelector(".hu-banner")?.innerText ?? ""`);
      check("Stern: Läufer nimmt ihn per Stick auf, Ansage am Fernseher" + ` (Stern ${hunt().star.state}, Phase ${hunt().phase}, Ausgang ${hunt().outcome}, Banner „${banner}“, Läufer ${JSON.stringify(runner.view().hunt.self)}, Fänger ${JSON.stringify(hunt().chasers.map((c) => [c.seat, c.x, c.z, c.speed]))}, gefangen von ${hunt().caught})`, got && hunt().star.state === "held" && banner.includes("STERN"));
      await host.shot("hafen-1-11-stern-boost");
      await runner.shot("hafen-1-12-stern-laeufer");
      await bySeat.get(c1.seat).shot("hafen-1-13-stern-faenger");
      await until("Stern vorbei", () => hunt().star.state === "gone", 25000);

      // Fang: Der Läufer läuft in einen Fänger. Zeitlupe „GEFANGEN!“, dann Ergebnis.
      await small(true);
      const caught = await driveRunner(runner, "hafen", () => live().chasers.find((c) => c.seat === c1.seat), () => !!live().outcome, 40000);
      await small(false);
      await until("Ausgang am Fernseher", () => !!hunt().outcome, 20000);
      check(`Fang: Runde endet mit „gefangen“ und Punkten (${hunt().outcome}, Rest ${hunt().seconds} s)`, caught && hunt().outcome === "gefangen" && hunt().members.some((m) => m.points > 0));
      let slow = false;
      for (let i = 0; i < 40 && !slow; i++) {
        slow = await host.ev(`document.body.innerText.includes("GEFANGEN!")`);
        await sleep(100);
      }
      check("Fang: Zeitlupe mit „GEFANGEN!“ am Fernseher", slow);
      await host.shot("hafen-1-14-zeitlupe");
      await until("Ergebnis", () => hunt().phase === "result" && hunt().ready, 25000);
      check("Ergebnis: Handys melden den Ausgang, Fänger sehen keinen Weg", (await bySeat.get(c1.seat).ev(`document.body.innerText.includes("Gefangen")`)) && !("reveal" in bySeat.get(c1.seat).view().hunt));
      return true;
    },
    // Runde 2: Alle Fänger weg → Team-Pause, Abbruch durch den Host; ein Fänger-Handy kurz hochkant.
    2: async () => {
      const seats = hunt().chasers.map((c) => c.seat);
      const first = bySeat.get(seats[0]);
      await first.resize(390, 844);
      await sleep(400);
      check("Fänger-Handy hochkant: Hinweis „quer halten“, voll bedienbar, nichts läuft über", (await first.ev(`getComputedStyle(document.querySelector(".hu-portrait")).display !== "none"`)) && !(await first.overflow()) && (await first.ev(`!!document.querySelector(".hu-jump") && !!document.querySelector(".hu-shout") && !!document.querySelector(".mv-stick-area")`)));
      await first.shot("hafen-2-6-faenger-hochkant");
      await first.resize(844, 390);
      check("Zuschauer-Handy (390 × 844) bleibt ohne Läuferwissen", gus.view().hunt.role === "watch" && !("runner" in gus.view().hunt));
      for (const seat of seats) await bySeat.get(seat).close();
      await until("Team-Pause", () => hunt().paused === "team", 8000);
      check("Alle Fänger weg: Pause „team“, Fernseher und Läufer-Handy melden sie", (await host.ev(`document.querySelector(".hu-pause")?.innerText.includes("Alle Fänger sind getrennt") ?? false`)) && (await bySeat.get(hunt().members.find((m) => m.runner).seat).ev(`document.body.innerText.includes("alle Fänger sind getrennt")`)));
      await host.shot("hafen-2-7-team-pause");
      const tick = hunt().tick;
      await sleep(800);
      check("Team-Pause: kein Takt läuft", hunt().tick === tick);
      // Ein Fänger kommt zurück: weiter. Danach fallen wieder alle weg und der Host bricht ab.
      await reconnect(bySeat.get(seats[0]));
      await until("Pause vorbei", () => !hunt().paused, 8000);
      await sleep(500);
      await bySeat.get(seats[0]).close();
      await until("Team-Pause", () => hunt().paused === "team", 8000);
      await host.click("Runde abbrechen");
      await until("Abgebrochen", () => hunt().phase === "result" && hunt().outcome === "aborted", 8000);
      check("Abbruch aus der Team-Pause: keine Punkte in dieser Runde", hunt().board.every((b) => b.round === 0));
      for (const seat of seats) await reconnect(bySeat.get(seat));
      await until("Fänger wieder da", () => seats.every((s) => host.view().players.find((p) => p.seat === s)?.online), 12000);
      return true;
    },
  };
  if (runs(1)) {
    await series("hafen", "Winter-Hafen", 3, scenarios);
    check("Rotation: Der spät beigetretene Zuschauer kommt dran und läuft hochkant", seenRunners.get("hafen").includes(gus.view().player.seat));
    const runnerGus = frames.some((f) => f.who === "Gus" && f.view.hunt?.role === "runner");
    check("Läufer-Handy hochkant (390 × 844) gespielt", runnerGus);
  }
  if (runs(1) && runs(2)) {
    await host.click("Neue Serie");
    await host.until(`!!document.querySelector(".hu-setup")`);
  }
  if (runs(2)) {
    await series("moor", "Moor- & Brückenpark", 1);
    await host.click("Neue Serie");
    await host.until(`!!document.querySelector(".hu-setup")`);

    // --- Serie 3 (Garten): der Fernseher selbst fällt aus. ---------------------------------------------------------------
    await series("garten", "Lampion-Garten", 1, {
      noProbe: false,
      1: async () => {
        const watcher = hunt().chasers[0].seat;
        const pad = bySeat.get(watcher);
        const mem = JSON.parse(await host.ev(`JSON.stringify(window.__couch3d ?? null)`));
        const leaks = mem.releases.filter((x) => x.geometries || x.textures);
        check("Vor dem Tab-Wechsel des Fernsehers: " + mem.mounts + " Szenen, alle bis auf die laufende abgebaut, keine Reste", mem.releases.length >= mem.mounts - 1 && leaks.length === 0);
        const tick = hunt().tick;
        await host.close();
        await until("Fernseher-Pause", () => pad.view()?.hunt?.paused === "host", 5000);
        const frozen = pad.view().hunt.tick;
        await sleep(1200);
        check("Fernseher getrennt: Handys melden die Pause, kein Takt läuft", pad.view().hunt.tick === frozen && frozen >= tick && (await pad.ev(`document.querySelector(".hu-status")?.innerText.includes("Fernseher") ?? false`)));
        await host.reopen();
        await host.go(base + "/host/" + code);
        await host.until(`!!document.querySelector("canvas.hu-canvas")`, 20000);
        await until("Weiter", () => host.view()?.hunt && !host.view().hunt.paused && host.view().hunt.tick > frozen + 5, 10000);
        check("Fernseher zurück: Szene neu aufgebaut, Jagd geht an derselben Stelle weiter", hunt().phase === "chase" && hunt().id === pad.view().hunt.id);
        await host.shot("garten-1-6-fernseher-zurueck");
        return false;
      },
    });
    await host.click("Neue Serie");
    await host.until(`!!document.querySelector(".hu-setup")`);
    // Zwei Fänger (tall-Kacheln): zwei Spieler auf die Bank.
    for (let i = 0; i < 2; i++)
      await host.ev(`(() => { const b = [...document.querySelectorAll(".bench button")].find(b => !b.disabled && b.textContent.includes("spielt mit")); if (!b) throw Error("keine Bank"); b.click(); return true; })()`).then(() => sleep(300));
    await until("drei Spieler", () => hunt().members.length === 3, 5000);
    await series("hafen", "Winter-Hafen", 1);
  }

  await host.click("Zur Spielauswahl");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Mario Chase"))`);
  await sleep(500);
  const { live } = await gl();
  check("Zurück in der Lobby: kein WebGL-Kontext offen", live === 0);
  const mem = JSON.parse(await host.ev(`JSON.stringify(window.__couch3d ?? null)`));
  const leaks = mem?.releases.filter((r) => r.geometries || r.textures) ?? [];
  console.log("3D-Szenen aufgebaut:", mem?.mounts, "· abgebaut:", mem?.releases.length, "· Reste:", leaks.length ? leaks : "0 Geometrien / 0 Texturen");
  check("Speicherfreigabe: jede Szene vollständig abgebaut", !!mem && mem.mounts >= 2 && mem.releases.length === mem.mounts && leaks.length === 0);
  // Das Spiel schließt seinen AudioContext; der gemeinsamen Musik (music.ts) gehört ein eigener, der auch in der Lobby bleibt.
  const left = await sounds();
  check(`Audio: Das Spiel schließt seinen AudioContext (offen im Spiel ${sounding}, in der Lobby ${left})`, sounding === 2 && left === 1);
  console.table(stats);

  if (runs(2)) {
    // --- Raum ohne WebGL: 2D-Fallback ------------------------------------------------------------------------------------
    const fbHost = await page("tv-ohne-webgl", 1280, 720, false, noGlHook);
    await fbHost.go(base + "/");
    await fbHost.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
    await fbHost.click("Raum erstellen");
    await fbHost.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
    const fbCode = await fbHost.ev(`document.querySelector(".invite h1").textContent`);
    const fb = [];
    for (const name of ["Uli", "Vera", "Walt"]) fb.push(await joinAs(name, 844, 390, fbCode));
    await fbHost.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Mario Chase") && !b.disabled)`);
    await fbHost.click("Mario Chase");
    await fbHost.until(`!!document.querySelector(".hu-setup")`);
    await fbHost.click("Jagd beginnen");
    const fbHunt = () => fbHost.view().hunt;
    const fbUntil = async (label, test, ms = 25000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (test()) return;
        await sleep(100);
      }
      throw Error("Fallback: wartet vergeblich auf " + label);
    };
    await fbUntil("Jagd", () => fbHunt()?.phase === "chase", 25000);
    await sleep(1500);
    check("Ohne WebGL: 2D-Radar statt 3D-Szene (Zugriff auf WebGL verweigert)", (await fbHost.ev(`!!document.querySelector("svg.hu-radar") && !!document.querySelector(".hu-view.fallback") && !document.querySelector(".hu-view.ready") && window.__gl > 0`)));
    await fbHost.shot("fallback-1-radar");
    let wrong = 0,
      shown = 0,
      samples = 0;
    for (let i = 0; i < 60; i++) {
      const a = fbHunt().runner?.by.length ?? 0;
      const dom = await fbHost.ev(`document.querySelectorAll(".hu-radar-runner").length`);
      const b = fbHunt().runner?.by.length ?? 0;
      samples++;
      if (a === b) {
        if (dom !== a) wrong++;
        if (a > 0) shown++;
      }
      await sleep(120);
    }
    check(`Ohne WebGL: Radar zeichnet den Läufer nur in Kacheln aus „by“ (${samples} Proben, ${shown} mit Sicht, ${wrong} Abweichungen)`, wrong <= 2);
    const fbRunner = fb.find((p) => p.view().hunt?.role === "runner");
    await fbRunner.close();
    await fbUntil("Pause", () => fbHunt().paused === "laeufer", 8000);
    await fbHost.click("Runde abbrechen");
    await fbUntil("Ergebnis", () => fbHunt().phase === "finished" || (fbHunt().phase === "result" && fbHunt().ready), 25000);
    await fbHost.shot("fallback-2-ergebnis");
    await fbHost.click("Zur Spielauswahl");
    await fbHost.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Mario Chase"))`);
    check("Ohne WebGL: Rückkehr zur Spielauswahl", true);
  }

  // --- Zero-Leak aller mitgeschnittenen Frames ------------------------------------------------------------------------
  // Wahrheit je Takt: die eigene Position aus den Frames der Läufer-Handys. Danach prüft `audit` jeden Frame aller Rollen
  // gegen die Whitelist, die Wertsuche (Läuferkoordinate nur im Host-Feld `runner` bei Sicht), Auflösung erst ab `result`.
  const truth = new Map();
  for (const { view } of frames) {
    const h = view.hunt;
    if (h?.role === "runner" && h.self && (h.phase === "brief" || h.phase === "chase")) truth.set(h.id + ":" + h.round + ":" + h.tick, h.self);
  }
  const seen = tally();
  const roles = new Map();
  const bad = [];
  for (const { who, view } of frames) {
    const h = view.hunt;
    if (!h) continue;
    roles.set(h.role, (roles.get(h.role) ?? 0) + 1);
    try {
      audit(h, truth.get(h.id + ":" + h.round + ":" + h.tick), who + " Runde " + h.round + " Takt " + h.tick, seen);
    } catch (e) {
      if (bad.length < 5) bad.push(e.message.split("\n")[0]);
    }
  }
  console.log("Frames je Rolle:", Object.fromEntries(roles), "· Läufer im Host-Frame:", seen.shown, "· verborgen:", seen.hidden);
  for (const b of bad) console.log("LECK", b);
  check(`Zero-Leak: ${seen.payloads} Frames aller Rollen bestehen Whitelist und Wertsuche`, bad.length === 0 && seen.payloads > 3000 && seen.hidden > 500 && roles.has("watch") && roles.has("chaser") && roles.has("runner") && roles.has("host"));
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
