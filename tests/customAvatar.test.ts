import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import { appearance, faceUnit } from "../src/client/mii/appearance.ts";
import { loadWardrobe } from "../src/client/mii/wardrobe.ts";
import { defaultMii, readMii, resetTuning, sameMii, tuneMii, type MiiConfig } from "../src/shared/mii.ts";
import {
  miiAccessories, miiDefaults, miiFeatures, miiNaturalHair, miiPalettes, miiSchemes, miiSlotIds, miiSlots, miiAnchors, miiTuning,
} from "../src/shared/miiCatalog.ts";
import type { Action, AvatarReply, ClientEvents, Player, ServerEvents, View } from "../src/shared/protocol.ts";

const dressed: MiiConfig = {
  ...defaultMii,
  hairStyle: "mohawk",
  accessories: {
    hat: { id: "crown", color: "gold", secondaryColor: "coral" },
    eyewear: { id: "monocle", color: "gold" },
    neck: "none",
    back: { id: "wings", color: "white", secondaryColor: "sky" },
    faceExtra: "none",
    hand: { id: "wand", color: "violet", secondaryColor: "gold" },
    belt: "none",
  },
};
// Frei veränderbare Kopie für absichtlich falsche Eingaben.
const loose = (change: (mii: Record<string, any>) => void) => {
  const copy = structuredClone(dressed) as unknown as Record<string, any>;
  change(copy);
  return copy;
};

test("Validator behält gültige Figuren und ersetzt unbekannte IDs durch Vorgaben", () => {
  assert.deepEqual(readMii(dressed), dressed);
  const old = readMii(loose((mii) => {
    mii.skin = "teal";
    mii.hairStyle = "removed-style";
    mii.outfit.shoeColor = "#ff0000".slice(1);
    delete mii.outfit.chestPattern;
    mii.accessories.hat = { id: "removed-hat", color: "gold" };
    mii.accessories.eyewear = { id: "monocle", color: "no-color", secondaryColor: "gold" };
  }));
  assert(old);
  assert.equal(old.skin, defaultMii.skin);
  assert.equal(old.hairStyle, defaultMii.hairStyle);
  assert.equal(old.outfit.shoeColor, defaultMii.outfit.shoeColor);
  assert.equal(old.outfit.chestPattern, "plain");
  assert.equal(old.accessories.hat, "none");
  // Unbekannte Farbe fällt zurück, der nicht färbbare Kanal fällt weg.
  assert.deepEqual(old.accessories.eyewear, { id: "monocle", color: "gold" });
  assert.deepEqual(old.accessories.back, dressed.accessories.back);
});

test("Validator weist falsche Versionen, Typen, Zusatzfelder und zu große Nutzdaten ab", () => {
  const broken: unknown[] = [
    undefined, null, 7, "mii", [], [dressed], new Uint8Array(4), {},
    loose((mii) => { mii.v = 2; }),
    loose((mii) => { mii.v = "1"; }),
    loose((mii) => { delete mii.v; }),
    loose((mii) => { mii.blush = "ja"; }),
    loose((mii) => { mii.extra = 1; }),
    loose((mii) => { mii.skin = "#ff8800"; }),
    loose((mii) => { mii.skin = "a".repeat(100_000); }),
    loose((mii) => { mii.outfit.url = "https://example.org"; }),
    loose((mii) => { mii.accessories.pet = "none"; }),
    loose((mii) => { mii.accessories.hat = { color: "gold" }; }),
    loose((mii) => { mii.accessories.hat = { id: "cap", color: 5 }; }),
    loose((mii) => { delete mii.accessories.hat; }),
    loose((mii) => { mii.toJSON = () => dressed; }),
    Object.create(dressed),
  ];
  for (const input of broken) assert.equal(readMii(input), undefined);
});

test("Hand-Slot wird bereinigt, alte Stände und Mund-Stücke bleiben gültig", () => {
  assert.equal(readMii(loose((mii) => { delete mii.accessories.hand; }))?.accessories.hand, "none");
  assert.equal(readMii(loose((mii) => { mii.accessories.hand = { id: "removed-item" }; }))?.accessories.hand, "none");
  assert.equal(readMii(loose((mii) => { mii.accessories.hand = 5; })), undefined);
  assert.equal(readMii(loose((mii) => { mii.outfit.outfitStyle = "ribbedTank"; }))?.outfit.outfitStyle, "ribbedTank");
  assert.equal(readMii(loose((mii) => { mii.outfit.outfitStyle = "unknownTank"; })), undefined);
  assert.deepEqual(miiAccessories.faceExtra.filter((item) => "coversMouth" in item).map((item) => item.id), ["lollipop", "ballGag"]);
  const sucking = { ...dressed, accessories: { ...dressed.accessories, faceExtra: { id: "lollipop" } } } as MiiConfig;
  assert.equal(appearance(sucking).mouthCovered, true);
  assert.equal(appearance(dressed).mouthCovered, false);
});

test("Gürtel fehlen in alten Ständen und übernehmen nur zulässige Farben", () => {
  const belt = (value: unknown) => readMii(loose((mii) => { mii.accessories.belt = value; }))?.accessories.belt;
  assert.equal(readMii(loose((mii) => { delete mii.accessories.belt; }))?.accessories.belt, "none");
  assert.equal(belt({ id: "removed-belt" }), "none");
  assert.equal(belt(true), undefined);
  assert.deepEqual(belt({ id: "classicBelt", color: "unknown" }), { id: "classicBelt", color: "brown" });
  assert.deepEqual(belt({ id: "lvBelt", color: "red", secondaryColor: "gold" }), { id: "lvBelt" });
});

test("Iced-Out Chain beginnt in Platin und bleibt färbbar", () => {
  const neck = (value: unknown) => readMii(loose((mii) => { mii.accessories.neck = value; }))?.accessories.neck;
  assert.deepEqual(neck({ id: "icedDollarChain" }), { id: "icedDollarChain", color: "platinum" });
  assert.deepEqual(neck({ id: "icedDollarChain", color: "gold", secondaryColor: "navy" }), { id: "icedDollarChain", color: "gold" });
  assert.equal(miiPalettes.fabric.find((color) => color.id === "platinum")?.hex, "#e6ebf2");
});

test("Neue Stücke behalten Kategorie, ID und Anzeigenamen", () => {
  const label = (items: readonly { id: string; label: string }[], id: string) => items.find(i => i.id === id)?.label;
  assert.equal(label(miiAccessories.belt, "classicBelt"), "Ledergürtel");
  assert.equal(label(miiAccessories.belt, "lvBelt"), "LV Gürtel");
  assert.equal(label(miiFeatures.outfitStyle, "ribbedTank"), "Wife Beater");
  assert.equal(label(miiAccessories.hat, "durag"), "Durag");
  assert.equal(label(miiFeatures.hairStyle, "braids"), "Zöpfe");
  assert.equal(label(miiFeatures.hairStyle, "cornrows"), "Braids");
  assert.equal(label(miiFeatures.hairStyle, "waves"), "Wellen");
  assert.equal(label(miiFeatures.hairStyle, "long-curls"), "Lange Locken");
  assert.equal(label(miiAccessories.neck, "dogCollar"), "Hundechoker");
  assert.equal(label(miiAccessories.neck, "icedDollarChain"), "Iced-Out Chain");
  assert.equal(label(miiAccessories.hand, "hennessy"), "Hennessy");
});

test("Ball-Gag und Handstück behalten Farbe und Sichtbarkeit je Slot", () => {
  const mii = readMii(loose((value) => {
    value.accessories.faceExtra = { id: "ballGag", color: "coral" };
    value.accessories.hand = { id: "blackDildo" };
  }));
  assert(mii);
  assert.deepEqual(mii.accessories.faceExtra, { id: "ballGag", color: "coral" });
  assert.deepEqual(mii.accessories.hand, { id: "blackDildo" });
  assert.equal(appearance(mii).mouthCovered, true);
  // Auch mit belegten Händen bleibt beides sichtbar.
  const busy = appearance(mii, { taken: ["rightHand", "leftHand"] });
  assert.equal(busy.mouthCovered, true);
  assert.deepEqual(busy.accessories, mii.accessories);
  assert.equal(busy.places.hand, "hip");
});

test("Blonde Strähnen sind optional und fehlen ohne Haken im Stand", () => {
  const read = (streaks: unknown) => readMii(loose((mii) => { (mii as Record<string, unknown>).streaks = streaks; }));
  assert.equal(read(true)?.streaks, true);
  for (const off of [false, undefined]) assert.equal(Object.hasOwn(read(off)!, "streaks"), false);
  assert.equal(read("ja"), undefined);
  assert.equal(sameMii(defaultMii, { ...defaultMii, streaks: false }), true);
  assert.equal(sameMii(defaultMii, { ...defaultMii, streaks: true }), false);
});

test("Katalog hat eindeutige, stabile IDs und gültige Verweise", () => {
  const lists: (readonly { id: string; label: string }[])[] = [
    ...Object.values(miiPalettes), ...Object.values(miiFeatures), ...Object.values(miiAccessories),
  ];
  for (const items of lists) {
    assert.equal(new Set(items.map((item) => item.id)).size, items.length);
    for (const item of items) {
      assert.match(item.id, /^(?:[a-z0-9]+(?:-[a-z0-9]+)*|ballGag|blackDildo|ribbedTank|dogCollar|classicBelt|lvBelt|icedDollarChain)$/);
      assert(item.id.length <= 24 && item.label);
    }
  }
  for (const colors of Object.values(miiPalettes))
    for (const color of colors) assert.match(color.hex, /^#[0-9a-f]{6}$/);

  const fabric = new Set<string>(miiPalettes.fabric.map((color) => color.id));
  assert.deepEqual(Object.keys(miiAccessories), miiSlotIds);
  assert.deepEqual(Object.keys(miiDefaults.accessories), miiSlotIds);
  for (const slot of miiSlotIds) {
    assert(miiSlots[slot].anchor in miiAnchors);
    for (const item of miiAccessories[slot] as readonly Record<string, any>[]) {
      assert(item.id !== "none");
      for (const color of [item.color, item.secondaryColor]) if (color) assert(fabric.has(color), item.id);
      if (item.anchor) assert(item.anchor in miiAnchors);
      // Jedes Stück übersteht den Validator mit seinen Standardfarben.
      const worn = {
        id: item.id,
        ...(item.color && { color: item.color }),
        ...(item.secondaryColor && { secondaryColor: item.secondaryColor }),
      };
      const read = readMii(loose((mii) => { mii.accessories[slot] = worn; }));
      assert.deepEqual(read?.accessories[slot], worn);
    }
  }
  assert.deepEqual(readMii(defaultMii), defaultMii);
  for (const scheme of miiSchemes) for (const color of Object.values(scheme)) assert(fabric.has(color));
  for (const id of miiNaturalHair) assert(miiPalettes.hair.some((color) => color.id === id));
});

test("Belegte Plätze verschieben Accessoires, statt sie auszublenden", () => {
  const before = structuredClone(dressed);
  const chair = [0.7, 1.1, -0.1] as const;
  const cases: [Parameters<typeof appearance>[1], Partial<ReturnType<typeof appearance>["places"]>][] = [
    [{}, { hat: "head", back: "back", hand: "right", faceExtra: "face" }],
    [{ taken: ["rightHand"] }, { hand: "left", back: "back" }],
    [{ taken: ["leftHand"] }, { hand: "right" }],
    [{ taken: ["rightHand", "leftHand"] }, { hand: "hip" }],
    [{ taken: ["head", "back"], role: "crown" }, { hat: "belt", back: "hip", hand: "right" }],
    [{ taken: ["waist"] }, { hat: "head", back: "high" }],
    [{ chair }, { back: "chair" }],
    [{ taken: ["back"], chair }, { back: "chair" }],
  ];
  for (const [options, places] of cases) {
    const plan = appearance(dressed, options);
    assert.deepEqual({ ...plan.places, ...places }, plan.places, JSON.stringify(options));
    assert.deepEqual(plan.accessories, dressed.accessories);
  }
  assert.deepEqual(dressed, before);

  // Ein Hut am Gürtel drückt keine Haare platt, ein Rückenteil am Stuhl verdeckt keine Kapuze.
  const capped = readMii(loose((mii) => { mii.accessories.hat = { id: "cap" }; }))!;
  assert.equal(appearance(capped).flattenHair, true);
  assert.equal(appearance(capped, { taken: ["head"] }).flattenHair, false);
  assert.equal(appearance(dressed).backTaken, true);
  assert.equal(appearance(dressed, { chair }).backTaken, false);

  // Sticker weichen Brille und Maske, Ohrringe dem Kopfhörer.
  const wear = (hat: unknown, eyewear: unknown, faceExtra: unknown) =>
    readMii(loose((mii) => Object.assign(mii.accessories, { hat, eyewear, faceExtra })))!;
  const sticker = { id: "star-sticker" }, rings = { id: "earrings" }, phones = { id: "headphones" };
  assert.equal(appearance(wear("none", { id: "monocle" }, sticker)).places.faceExtra, "low");
  assert.equal(appearance(wear("none", "none", sticker)).places.faceExtra, "face");
  assert.equal(appearance(wear("none", "none", sticker), { role: "mask" }).places.faceExtra, "low");
  assert.equal(appearance(wear(phones, "none", rings)).places.faceExtra, "low");
  assert.equal(appearance(wear(phones, "none", rings), { taken: ["head"] }).places.faceExtra, "face");
});

test("Feintuning wird geprüft, begrenzt und bleibt optional", () => {
  const read = (tuning: unknown) => readMii(loose((mii) => { mii.tuning = tuning; }));
  // Ältere Figuren haben kein Feld und bekommen auch keines.
  assert(!("tuning" in readMii(dressed)!));
  for (const empty of [undefined, {}, { eyes: {} }, { eyes: { y: 0, scale: 0.4 }, nose: { y: -0.2 } }])
    assert.deepEqual(read(empty), dressed);

  assert.deepEqual(read({ eyes: { y: 99, spacing: -99, scale: 1.6 }, mouth: { y: 2 } })?.tuning, {
    eyes: { y: miiTuning.eyes.steps.y[1], spacing: miiTuning.eyes.steps.spacing[0], scale: 2 },
    mouth: { y: 2 },
  });
  for (const bad of [
    null, 5, "x", [], { ears: { y: 1 } }, { eyes: 3 }, { eyes: null }, { eyes: { y: "1" } }, { eyes: { y: null } },
    { eyes: { y: NaN } }, { eyes: { y: Infinity } }, { eyes: { turn: 1 } }, { nose: { spacing: 1 } },
  ]) assert.equal(read(bad), undefined, JSON.stringify(bad));

  // Schritte am Handy enden an derselben Grenze wie am Server.
  let mii = dressed;
  for (let i = 0; i < 20; i++) mii = tuneMii(mii, "nose", "scale", 1);
  assert.deepEqual(mii.tuning, { nose: { scale: miiTuning.nose.steps.scale[1] } });
  assert.deepEqual(readMii(mii), mii);
  assert(!sameMii(mii, dressed));
  mii = tuneMii(mii, "eyes", "y", -1);
  assert.deepEqual(resetTuning(mii, "nose").tuning, { eyes: { y: -1 } });
  assert.deepEqual(tuneMii(resetTuning(mii, "nose"), "eyes", "y", 1), dressed);
  assert(!("tuning" in dressed));
});

test("Feintuning wirkt im gemeinsamen Plan für 2D und 3D", () => {
  const plain = appearance(dressed).layout;
  assert.deepEqual(plain.eyes, { x: 16, y: 0, scale: 1 });
  assert(Math.abs(plain.eyes.x * faceUnit - 0.26) < 1e-9);
  const tuned = readMii(loose((mii) => {
    mii.accessories.faceExtra = { id: "lollipop" };
    mii.tuning = { eyes: { y: 2, spacing: 1, scale: 5 }, brows: { y: 1 }, mouth: { y: -1 }, eyewear: { y: -1 } };
  }))!;
  const { eyes, brows, eyewear, mouth, faceExtra, nose } = appearance(tuned).layout;
  assert.deepEqual([eyes.x, eyes.y], [17, 2]);
  assert(eyes.scale > 1);
  // Brauen und Brille folgen den Augen, der Lutscher dem Mund.
  assert.deepEqual([brows.y, eyewear.y, mouth.y, faceExtra.y], [3, 1, -1, -1]);
  assert.deepEqual(nose, plain.nose);
});

test("3-Tage-Bart behält seine gespeicherte ID", () => {
  const beard = miiFeatures.facialHair.find((item) => item.id === "stubble");
  assert.equal(beard?.label, "3-Tage-Bart");
  assert.equal(readMii(loose((mii) => { mii.facialHair = "stubble"; }))?.facialHair, "stubble");
});

test("Gerätespeicher fällt bei defekten Daten sauber zurück", () => {
  let stored: string | null = null;
  let locked = false;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => {
        if (locked) throw Error("gesperrt");
        return stored;
      },
    },
  });
  const load = (value: unknown) => {
    stored = typeof value === "string" || value === null ? value : JSON.stringify(value);
    return loadWardrobe();
  };
  const envelope = (slots: unknown, extra = {}) => ({ v: 1, mode: "mii", active: 0, slots, ...extra });

  for (const junk of [null, "", "{kaputt", "null", "[]", "42", "{}", { v: "2" }, "x".repeat(9000), "ä".repeat(5000)]) {
    const { value, restricted } = load(junk);
    assert.deepEqual([value.mode, value.slots, restricted], ["animal", [], false]);
  }
  // Eine fremde Version bleibt liegen und wird nicht überschrieben.
  assert.equal(load({ v: 2, slots: [dressed] }).restricted, true);
  locked = true;
  assert.equal(load(envelope([dressed])).restricted, true);
  locked = false;

  // Stand aus M1: ein Platz ohne Brustmotiv.
  const first = load(envelope([loose((mii) => { delete mii.outfit.chestPattern; })], { animal: 3 })).value;
  assert.deepEqual([first.mode, first.animal, first.slots], ["mii", 3, [dressed]]);

  const gaps = load(envelope([loose((mii) => {
    delete mii.hairStyle;
    delete mii.blush;
    delete mii.eyes.color;
    delete mii.accessories.back;
    delete mii.accessories.hand;
    mii.accessories.hat = { color: "gold" };
    mii.accessories.eyewear = { id: "removed-glasses" };
  })])).value.slots[0];
  assert(gaps);
  assert.deepEqual([gaps.hairStyle, gaps.blush, gaps.eyes.color], ["short", false, "brown"]);
  assert.deepEqual(gaps.accessories, { ...defaultMii.accessories });

  // Feintuning übersteht den Gerätespeicher, ein defektes Feld kostet nicht die Figur.
  const tuned = { ...dressed, tuning: { mouth: { y: 1 } } };
  assert.deepEqual(load(envelope([tuned])).value.slots, [tuned]);
  assert.deepEqual(load(envelope([{ ...dressed, tuning: 7 }])).value.slots, [dressed]);

  // Defekte Plätze fallen einzeln heraus, der gewählte Platz bleibt gewählt.
  const rest = load(envelope(
    [{ v: 1 }, loose((mii) => { mii.v = 9; }), { ...dressed, skin: "sand" }],
    { active: 2, animal: 99 },
  )).value;
  assert.deepEqual([rest.slots.length, rest.active, rest.slots[0].skin, rest.animal], [1, 0, "sand", undefined]);
  for (const active of [-1, 1.5, "0", 50]) assert.equal(load(envelope([dressed], { active })).value.active, 0);
  assert.equal(load(envelope([dressed, dressed, dressed, dressed])).value.slots.length, 3);
  assert.equal(load(envelope("kein Feld")).value.mode, "animal");
});

test("Lobby: Mii ändern, wiederverbinden und zum Tier zurückkehren", { timeout: 10000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "http://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
    await lobby.close();
  });

  const url = "http://127.0.0.1:" + address.port;
  function client() {
    const socket: Socket<ServerEvents, ClientEvents> = io(url, {
      forceNew: true,
      reconnection: false,
    });
    const seen: { view?: View } = {};
    socket.on("view", (view) => (seen.view = view));
    sockets.push(socket);
    return { socket, seen };
  }
  async function enter(action: Action) {
    const link = client();
    const result = await link.socket.timeout(3000).emitWithAck("enter", action);
    if ("error" in result) throw Error(result.error);
    link.seen.view = result.view;
    return { ...link, ...result };
  }
  // Die Drossel ist gewollt: nach der gemeldeten Wartezeit erneut senden.
  async function change(socket: Socket<ServerEvents, ClientEvents>, event: "mii" | "character", value: unknown): Promise<AvatarReply> {
    const result: AvatarReply = await socket.timeout(3000).emitWithAck(event, value as never);
    if (!("error" in result) || result.retryAfterMs === undefined) return result;
    await sleep(result.retryAfterMs + 5);
    return change(socket, event, value);
  }
  const host = await enter({ type: "create" });
  assert(host.view.role === "host");
  const code = host.view.code;
  const players = (): Player[] => {
    assert(host.seen.view?.role === "host");
    return host.seen.view.players;
  };
  const own = (seen: { view?: View }) => {
    assert(seen.view?.role === "player");
    return seen.view.player;
  };

  await assert.rejects(enter({ type: "join", code, name: "Kaputt", mii: { v: 2 } as never }), /ungültig/);
  const ada = await enter({ type: "join", code, name: "Ada", character: 5, mii: dressed });
  const ben = await enter({ type: "join", code, name: "Ben", character: 2 });
  assert.deepEqual(own(ada.seen).mii, dressed);
  assert(!("mii" in own(ben.seen)));
  host.socket.emit("bot", { type: "add" });
  await t.waitFor(() => assert.equal(players().length, 3));
  assert.deepEqual(players().map((p) => [p.name, !!p.bot, "mii" in p]).slice(0, 2), [["Ada", false, true], ["Ben", false, false]]);
  assert(players()[2].bot && !("mii" in players()[2]));

  const next: MiiConfig = { ...dressed, skin: "sand", tuning: { eyes: { spacing: 2 } } };
  assert.deepEqual(await change(ada.socket, "mii", next), { ok: true });
  // Abgelehnte Änderungen lassen die bestätigte Figur stehen.
  assert("error" in (await change(ada.socket, "mii", { v: 2 })));
  assert("error" in (await change(ada.socket, "character", 99)));
  assert("error" in (await change(host.socket, "mii", next)));
  await t.waitFor(() => assert.deepEqual(players()[0].mii, next));

  ada.socket.disconnect();
  await t.waitFor(() => assert.equal(players()[0].online, false));
  assert.deepEqual(players()[0].mii, next);
  const back = await enter({ type: "resume", token: ada.token });
  assert.deepEqual(own(back.seen).mii, next);

  // Eine zweite Verbindung derselben Sitzung verdrängt die erste, ohne sie offline zu melden.
  const dropped = once(back.socket as never, "disconnect");
  const tab = await enter({ type: "resume", token: ada.token });
  await dropped;
  assert.deepEqual(own(tab.seen).mii, next);
  await t.waitFor(() => assert.equal(players()[0].online, true));

  // Während einer Partie ist die Figur gesperrt, danach unverändert.
  host.socket.emit("start", null, "duel");
  await t.waitFor(() => assert(host.seen.view?.duel));
  const game = host.seen.view!.duel!.id;
  assert("error" in (await change(tab.socket, "character", 1)));
  host.socket.emit("leave", game);
  await t.waitFor(() => assert(!host.seen.view?.duel));
  assert.deepEqual(players()[0].mii, next);

  // Auch das Reservetier löscht den Mii.
  assert.deepEqual(await change(tab.socket, "character", 5), { ok: true });
  await t.waitFor(() => assert(!("mii" in players()[0])));
  assert.equal(players()[0].character, 5);
  const animal = await enter({ type: "resume", token: ada.token });
  assert(!("mii" in own(animal.seen)));
  assert.equal(players()[1].character, 2);
});
