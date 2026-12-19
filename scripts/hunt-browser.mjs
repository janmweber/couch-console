// Prüft die Lampionjagd in Chrome headless: ein TV (1280 × 720) und sechs Handys (844 × 390) in getrennten Profilen,
// Bedienung über die Oberfläche. Durchläuft alle drei Arenen (Karten- und Rundenwechsel mit Rotation), misst die
// 4er-Split-Renderzeit, vergleicht pixelgenau die Verdeckung des Läufers (Kachel mit vollständig verdecktem Läufer samt
// Funken gegen Kachel ohne Läufer), liest nach der Rückkehr in die Lobby `window.__couch3d.releases` (0 Geometrien,
// 0 Texturen) und sammelt Konsolenfehler.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/hunt-browser.mjs [Ausgabeordner]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [, , outDir = path.join(os.tmpdir(), "couch-hunt-browser")] = process.argv;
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
    pending.set(id, (m) => (m.error ? rej(Error(method + ": " + m.error.message)) : res(m.result)));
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
    reopen: open,
    view: () => views.get(sessionId),
    go: (url) => send("Page.navigate", { url }, sessionId),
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
    overflow: () => ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || [...document.querySelectorAll(".hunt, .hu-card")].some(e => e.scrollHeight > e.clientHeight + 1)`),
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
const check = (label, ok) => {
  console.log((ok ? "ok    " : "FEHLER") + " " + label);
  if (!ok) process.exitCode = 1;
  return ok;
};

import { grid, inView, opaque, view } from "../src/shared/hunt.ts";
import { clearLine } from "../src/shared/heist.ts";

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

try {
  // __probeEnabled schaltet den Prüfhaken in scene.ts frei, der Kacheln mit und ohne Läufer rendert und Pixel-Hashes liefert.
  const host = await page("tv", 1280, 720, false, glHook + " window.__probeEnabled = true;");
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const players = [];
  for (const name of ["Ada", "Ben", "Cem", "Dia", "Eli", "Fay"]) {
    const p = await page(name, 844, 390, true);
    await p.go(base + "/join/" + code);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    for (let i = 0; i < 100 && !p.view()?.player; i++) await sleep(50);
    players.push(p);
  }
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
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Lampionjagd starten") && !b.disabled)`);
  await host.click("Lampionjagd starten");
  await host.until(`!!document.querySelector(".hu-setup")`);
  check("Setup: sechs Spieler, fünf spielen, einer schaut zu, Rotation ist Standard", hunt().members.length === 5 && hunt().watchers.length === 1 && hunt().setup.rotation === true);
  await host.shot("00-tv-setup");
  await bySeat.get(hunt().watchers[0]).shot("00b-zuschauer-setup");
  const gl = () => host.ev(`({ created: window.__gl.length, live: window.__gl.filter((g) => !g.isContextLost()).length })`);
  check("Kein WebGL im Setup", (await gl()).live === 0);

  const stats = [];
  // Eine Serie auf einer Arena: `rounds` Runden mit Rotation; jede Runde endet über Läufer-Trennung und „Runde abbrechen“.
  async function series(key, name, rounds) {
    await host.click(name);
    await until("Arena " + key, () => hunt().arena === key, 5000);
    await host.shot(`${key}-0-setup`);
    check(`${key}: Arena im Setup gewählt, Vorschau zeigt ${grid(key).def.name}`, hunt().arena === key && (await host.ev(`document.querySelector(".hu-arenas [aria-pressed=true]").textContent.includes(${JSON.stringify(name)})`)));
    await host.click("Jagd beginnen");
    const seenRunners = [];
    for (let r = 1; r <= rounds; r++) {
      await until("Vorphase Runde " + r, () => hunt().phase === "brief" && hunt().round === r);
      const f = hunt().chasers.length;
      await host.until(`!!document.querySelector("canvas.hu-canvas")`, 15000);
      await sleep(1200);
      await host.shot(`${key}-${r}-1-brief`);
      await until("Jagd", () => hunt().phase === "chase", 20000);
      await sleep(4500);
      const runnerSeat = hunt().members.find((m) => m.runner).seat;
      seenRunners.push(runnerSeat);
      await host.shot(`${key}-${r}-2-chase`);
      await bySeat.get(runnerSeat).shot(`${key}-${r}-3-laeufer`);
      await bySeat.get(hunt().chasers[0].seat).shot(`${key}-${r}-4-faenger`);
      check(`${key} R${r}: WebGL-Canvas statt Fallback, ${f} Fänger`, (await host.ev(`!!document.querySelector("canvas.hu-canvas") && !document.querySelector(".hu-radar")`)) && f >= 1);
      const meta = await host.ev(`({ ...document.querySelector("canvas.hu-canvas").dataset })`);
      // Verdeckung und Bildzeit (nur in der letzten Runde je Arena, danach friert die Probe die Schleife ein).
      if (r === rounds) {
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
          console.log(`      ${key} f=${f}: ${none.ms.toFixed(1)} ms für ${f} Kacheln, ${none.calls} Draw-Calls, ${none.triangles} Dreiecke (Swiftshader)`);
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
      // Runde beenden: Läufer-Tab schließen → Pause → „Runde abbrechen“.
      const runnerPage = bySeat.get(runnerSeat);
      await runnerPage.close();
      await until("Läufer getrennt", () => !!hunt().paused, 10000);
      await host.click("Runde abbrechen");
      await until("Ergebnis bereit", () => hunt().phase === "result" && hunt().ready, 25000);
      await runnerPage.reopen();
      await runnerPage.go(base + "/join/" + code);
      await runnerPage.until(`!!document.querySelector(".hunt, .hu-pad, .hu-message")`, 10000).catch(() => {});
      await until("Läufer wieder da", () => host.view().players.find((p) => p.seat === runnerSeat)?.online, 10000);
      await host.shot(`${key}-${r}-5-ergebnis`);
      if (r < rounds) {
        check(`${key} R${r}: Vorschau der nächsten Runde (andere Person läuft)`, !!hunt().next && hunt().next.runner !== runnerSeat && hunt().next.round === r + 1);
        await host.click("Nächste Runde");
      }
    }
    check(`${key}: Rotation wechselt den Läufer`, new Set(seenRunners).size === seenRunners.length);
    await host.click("Serie beenden");
    await until("Serie beendet", () => hunt().phase === "finished", 8000);
    await host.shot(`${key}-6-serie`);
  }
  await series("hafen", "Winter-Hafen", 2);
  await host.click("Neue Serie");
  await host.until(`!!document.querySelector(".hu-setup")`);
  await series("moor", "Moor- & Brückenpark", 1);
  await host.click("Neue Serie");
  await host.until(`!!document.querySelector(".hu-setup")`);
  await series("garten", "Lampion-Garten", 1);
  // Zwei Fänger (tall-Kacheln): zwei Spieler auf die Bank.
  await host.click("Neue Serie");
  await host.until(`!!document.querySelector(".hu-setup")`);
  for (let i = 0; i < 2; i++)
    await host.ev(`(() => { const b = [...document.querySelectorAll(".bench button")].find(b => !b.disabled && b.textContent.includes("spielt mit")); if (!b) throw Error("keine Bank"); b.click(); return true; })()`).then(() => sleep(300));
  await until("drei Spieler", () => hunt().members.length === 3, 5000);
  await series("hafen", "Winter-Hafen", 1);

  await host.click("Zur Spielauswahl");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Lampionjagd starten"))`);
  await sleep(500);
  const { live } = await gl();
  check("Zurück in der Lobby: kein WebGL-Kontext offen", live === 0);
  const mem = JSON.parse(await host.ev(`JSON.stringify(window.__couch3d ?? null)`));
  const leaks = mem?.releases.filter((r) => r.geometries || r.textures) ?? [];
  console.log("3D-Szenen aufgebaut:", mem?.mounts, "· abgebaut:", mem?.releases.length, "· Reste:", leaks.length ? leaks : "0 Geometrien / 0 Texturen");
  check("Speicherfreigabe: jede Szene vollständig abgebaut", !!mem && mem.mounts >= 5 && mem.releases.length === mem.mounts && leaks.length === 0);
  console.table(stats);
  // Zero-Leak der aufgezeichneten Frames: Fänger und Zuschauer erhalten nie eine Läuferposition (`runner` als Objekt), keine
  // Aufzeichnung und vor der Auflösung keine Route. (`self` gehört bei Fängern zur eigenen Figur.)
  let checked = 0;
  for (const fr of frames) {
    const h = fr.view.hunt;
    if (!h || h.role === "host" || h.role === "runner") continue;
    checked++;
    const json = JSON.stringify(h);
    if (json.includes('"runner":{') || json.includes('"replay"') || (h.role === "watch" && json.includes('"self"')) || (h.phase !== "result" && h.phase !== "finished" && json.includes('"reveal"'))) {
      console.log("LECK", fr.who, h.phase);
      process.exitCode = 1;
    }
  }
  check("Zero-Leak: " + checked + " Frames an Fänger und Zuschauer", checked > 200);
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
