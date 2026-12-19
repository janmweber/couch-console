// Lampionjagd, Meilenstein 4: gemeinsame Beweismittel für den Zero-Leak-Nachweis (tests/hunt-leak.test.ts) und den
// Socket-Lauf (tests/hunt-socket.test.ts): Schlüssel-Whitelist je Rolle, Wertsuche nach der Läuferposition und die
// Regeln, wer welches Feld sehen darf (Spec 2.6 und Kapitel 4).
import assert from "node:assert/strict";
import type { HuntView } from "../src/shared/hunt.ts";

// Whitelists: Ein neues Feld muss hier bewusst eingetragen werden. Zahl der Ebenen und Namen sind Teil des Beweises.
const base = {
  id: 1, arena: 1, phase: 1, round: 1, rounds: 1, tick: 1, seconds: 1, paused: 1, waited: 1, outcome: 1, caught: 1, next: { round: 1, runner: 1, cast: 1, watchers: 1 }, role: 1,
  members: { seat: 1, name: 1, character: 1, runner: 1, points: 1 },
  star: { state: 1, left: 1 },
};
const open = {
  ...base,
  chasers: { seat: 1, slot: 1, x: 1, z: 1, yaw: 1, speed: 1, pose: 1, zone: 1, online: 1 },
  events: { id: 1, tick: 1, kind: 1, seat: 1, zone: 1 },
  banner: { text: 1, ticks: 1 },
  watchers: 1,
  setup: { runner: 1, random: 1, seconds: 1, manual: 1, rotation: 1, hints: 1 },
  board: { seat: 1, points: 1, round: 1 },
  ready: 1,
  reveal: { x: 1, z: 1 },
};
export const schema = {
  host: {
    ...open,
    runner: { x: 1, z: 1, yaw: 1, speed: 1, pose: 1, by: 1 },
    meters: { seat: 1, m: 1 },
    replay: { runner: 1, chasers: { seat: 1, at: 1 } },
  },
  watch: open,
  runner: { ...open, self: { x: 1, z: 1, yaw: 1 } },
  chaser: {
    ...base,
    self: { seat: 1, slot: 1, zone: 1, pose: 1, left: 1, hereCool: 1, online: 1, meters: 1 },
  },
};
export type Shape = { [key: string]: Shape | number };
export function conforms(value: unknown, shape: Shape | number | undefined, path: string) {
  if (Array.isArray(value)) return value.forEach((v) => conforms(v, shape, path + "[]"));
  if (!value || typeof value !== "object") return assert.equal(shape, 1, path + ": Wert statt Objekt erlaubt?");
  assert(typeof shape === "object", "unerwartetes Objekt " + path);
  for (const [key, child] of Object.entries(value)) {
    assert(key in shape, "Feld nicht erlaubt: " + path + "." + key);
    if (child !== undefined) conforms(child, shape[key], path + "." + key);
  }
}
// Was über das Netz ginge: JSON ohne undefined-Felder.
export const wire = (v: unknown) => JSON.parse(JSON.stringify(v));

// Wertsuche: Pfade aller Objekte und Listen, die direkt eine Zahl nahe `x` und eine nahe `z` enthalten, also eine
// Koordinate, wie immer sie heißt oder verpackt ist. Zahlen werden gesendet mit 3 Nachkommastellen.
export type Spot = { x: number; z: number };
const near = (a: number, b: number) => Math.abs(a - b) < 0.0011;
export function positions(value: unknown, at: Spot, path = "$", out: string[] = []) {
  if (!value || typeof value !== "object") return out;
  const items = Array.isArray(value) ? value : Object.values(value);
  const numbers = items.filter((v): v is number => typeof v === "number");
  if (numbers.some((n) => near(n, at.x)) && numbers.some((n) => near(n, at.z))) out.push(path);
  for (const [key, child] of Object.entries(value)) positions(child, at, path + "." + key, out);
  return out;
}
// Flache Listen mit x, z, yaw je Takt (Zeitlupe, Weg): Auch ein Wert nahe x direkt vor einem Wert nahe z ist ein Treffer.
export function sequences(value: unknown, at: Spot, path = "$", out: string[] = []) {
  if (!value || typeof value !== "object") return out;
  if (Array.isArray(value) && value.every((v) => typeof v === "number"))
    for (let i = 0; i + 1 < value.length; i++) if (near(value[i], at.x) && near(value[i + 1], at.z)) out.push(path + "[" + i + "]");
  for (const [key, child] of Object.entries(value)) sequences(child, at, path + "." + key, out);
  return out;
}
export const whereIs = (value: unknown, at: Spot) => [...positions(value, at), ...sequences(value, at)];

export type Seen = { wire: number; hidden: number; shown: number; payloads: number };
export const tally = (): Seen => ({ wire: 0, hidden: 0, shown: 0, payloads: 0 });

// Prüft eine Ansicht gegen alle Regeln. `truth` ist die wahre Läuferposition dieses Takts (aus der Läufer-Ansicht), sofern
// bekannt. `where` benennt den Empfänger in Fehlermeldungen.
export function audit(raw: unknown, truth: Spot | undefined, where: string, seen?: Seen) {
  const v = wire(raw) as HuntView;
  const role = v.role;
  assert(role in schema, where + ": unbekannte Rolle " + role);
  conforms(v, schema[role], where + ":" + role);
  if (seen) seen.payloads++;
  const live = v.phase === "brief" || v.phase === "chase";
  // Weg und Zeitlupe gibt es erst ab der Auflösung, und die Fänger-Handys nie.
  if (live || v.phase === "setup") assert(!("reveal" in v) && !("replay" in v), where + ": Auflösung zu früh");
  if (role === "chaser") {
    assert(!("reveal" in v) && !("replay" in v) && !("runner" in v) && !("chasers" in v) && !("events" in v) && !("banner" in v), where);
    assert(!("x" in v.self) && !("z" in v.self), where + ": Fänger-Handy ohne Koordinaten");
  }
  if (role === "watch") assert(!("runner" in v) && !("meters" in v) && !("self" in v) && !("replay" in v), where + ": Zuschauer sehen den Läufer nie");
  if (role === "host") {
    if (v.phase !== "chase") assert(!("meters" in v), where + ": Meter nur in der Jagd");
    if (v.phase === "brief") assert(!("runner" in v), where + ": Vorsprung ohne Läufer");
    if ("runner" in v) {
      assert(v.phase === "chase" && v.runner!.by.length > 0, where + ": Läufer ohne Sichtlinie");
      assert.deepEqual(v.runner!.by, [...v.runner!.by].sort((a, b) => a - b));
    }
    for (const m of v.meters ?? []) assert(Number.isInteger(m.m) && m.m >= 1, where + ": Meter ganzzahlig");
  }
  if (role === "chaser" && v.self.meters !== undefined) assert(Number.isInteger(v.self.meters) && v.self.meters >= 1, where);
  // Ereignisse nennen nie den Läufer und tragen nur Zone und Fängersitz.
  if (role !== "chaser") {
    const runner = v.members.find((m) => m.runner)?.seat;
    for (const e of v.events) {
      assert(e.seat === undefined || e.seat !== runner, where + ": Ereignis nennt den Läufer");
      assert(e.kind === "zone" ? e.seat === undefined : true, where);
    }
  }
  if (!truth || !live || role === "runner") return v;
  const hits = whereIs(v, truth);
  if (role === "host" && v.runner) {
    assert.deepEqual(hits.sort(), ["$.runner"].sort(), where + ": Läuferkoordinate an unerwarteter Stelle: " + hits);
    assert.deepEqual([v.runner.x, v.runner.z], [truth.x, truth.z], where);
    if (seen) seen.shown++;
  } else {
    assert.deepEqual(hits, [], where + ": Läuferkoordinate in " + hits);
    if (seen) seen.hidden++;
  }
  return v;
}
