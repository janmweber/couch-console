// Zentrale, prozedurale Hintergrundmusik für den TV (Host). Handys bleiben stets stumm.
// Nutzt einen eigenen AudioContext, damit Spiele, die beim Verlassen ihren SFX-Context schließen,
// die Lobby- und Modusmusik nicht unterbrechen. Alle Zustände werden rein aus der öffentlichen Host-View abgeleitet.
import { useEffect, useRef } from "react";
import { isTight as blastTight } from "../shared/blast.ts";
import { rushMs } from "../shared/draw.ts";
import { rushMs as eyesRushMs } from "../shared/eyes.ts";
import { rushMs as scribbleRush } from "../shared/scribble.ts";
import { core as iceCore } from "../shared/ice.ts";
import { inputOf } from "../shared/pinpoint.ts";
import { rushMs as sliceRush } from "../shared/slice.ts";
import type { View } from "../shared/protocol.ts";
import { miniOf } from "../shared/party.ts";
import {
  getMusicMuted,
  getMusicVolume,
  getMuted,
  getVolume,
  musicOutput,
} from "./settings.ts";

export type MusicTrackId =
  | "lobby"
  | "hunt"
  | "heist"
  | "mansion"
  | "bomb"
  | "tavern"
  | "cah"
  | "draw"
  | "scribble"
  | "ice"
  | "eyes"
  | "potato"
  | "pinpoint"
  | "stopwatch"
  | "blast"
  | "slice"
  | "monopoly"
  | "uno"
  | "flags"
  | "lookaway"
  | "balloon"
  | "party"
  | "casino"
  | "quiz"
  | "estimate"
  | "duel";

export type MusicIntensity = "calm" | "normal" | "rush";

export type MusicState = {
  track: MusicTrackId;
  intensity: MusicIntensity;
  active: boolean;
};

// Bestimmt rein anhand der öffentlichen Host-Ansicht, welcher Track mit welcher Spannung läuft.
// Handys (role !== "host") erhalten immer null.
export function resolveMusic(view?: View): MusicState | null {
  if (!view || view.role !== "host") return null;

  if (view.hunt) {
    const g = view.hunt;
    // Während der laufenden Jagd übernimmt die Lampionjagd-eigene dynamische Musik (inkl. Stern & Nähe-Trommeln).
    if (g.phase === "chase" && !g.paused) {
      return { track: "hunt", intensity: "normal", active: false };
    }
    if (g.paused) return { track: "hunt", intensity: "calm", active: false };
    return {
      track: "hunt",
      intensity: g.phase === "brief" ? "rush" : "calm",
      active: true,
    };
  }

  if (view.heist) {
    const g = view.heist;
    if (g.paused) return { track: "heist", intensity: "calm", active: false };
    if (g.phase === "heist") {
      return {
        track: "heist",
        intensity: g.alarm || g.seconds <= 30 ? "rush" : "normal",
        active: true,
      };
    }
    return { track: "heist", intensity: "calm", active: true };
  }

  if (view.mansion) {
    const g = view.mansion;
    if (g.paused) return { track: "mansion", intensity: "calm", active: false };
    if (g.phase === "hunt") {
      return {
        track: "mansion",
        intensity: g.seconds <= 30 ? "rush" : "normal",
        active: true,
      };
    }
    return { track: "mansion", intensity: "calm", active: true };
  }

  if (view.bomb) {
    const g = view.bomb;
    if (g.paused) return { track: "bomb", intensity: "calm", active: false };
    if (g.phase === "finale") {
      return { track: "bomb", intensity: "rush", active: true };
    }
    if (g.phase === "armed") {
      return {
        track: "bomb",
        intensity: g.seconds <= 10 ? "rush" : "normal",
        active: true,
      };
    }
    return { track: "bomb", intensity: "calm", active: true };
  }

  if (view.tavern) {
    const g = view.tavern;
    if (g.paused) return { track: "tavern", intensity: "calm", active: false };
    if (g.phase === "trigger" || g.phase === "aim") {
      return { track: "tavern", intensity: "rush", active: true };
    }
    if (g.phase === "setup" || g.phase === "finished") {
      return { track: "tavern", intensity: "calm", active: true };
    }
    return { track: "tavern", intensity: "normal", active: true };
  }

  if (view.cah) {
    // „Kein Anstand“: eigener Late-Night-Loop, beim Aufdecken und Küren leise unterlegt.
    const g = view.cah;
    if (g.paused) return { track: "cah", intensity: "calm", active: false };
    if (g.phase === "reveal" || g.phase === "judge")
      return { track: "cah", intensity: "calm", active: true };
    if (g.phase === "select" && g.clock && g.clock.left <= 5)
      return { track: "cah", intensity: "rush", active: true };
    return { track: "cah", intensity: "normal", active: true };
  }

  if (view.draw) {
    // Kritzel-Bluff: Galerie-Jazz, beim Betrachten, Lügen und Enthüllen zurückgenommen.
    const { phase, clock, paused } = view.draw;
    if (paused) return { track: "draw", intensity: "calm", active: false };
    if (clock && clock.left <= rushMs) return { track: "draw", intensity: "rush", active: true };
    const lively = phase === "draw" || phase === "vote";
    return { track: "draw", intensity: lively ? "normal" : "calm", active: true };
  }

  if (view.scribble) {
    // skribbl.io: treibt nur, solange gezeichnet und geraten wird.
    const { phase, clock, paused } = view.scribble;
    if (paused) return { track: "scribble", intensity: "calm", active: false };
    if (phase !== "paint") return { track: "scribble", intensity: "calm", active: true };
    const rush = !!clock && clock.left <= scribbleRush;
    return { track: "scribble", intensity: rush ? "rush" : "normal", active: true };
  }

  if (view.ice && view.ice.role === "tv") {
    // Eisschollen-Arena: treibt an, sobald nur noch die Restscholle steht.
    const { phase, floe, paused } = view.ice;
    if (paused) return { track: "ice", intensity: "calm", active: false };
    if (phase === "play")
      return { track: "ice", intensity: floe && floe.safe <= iceCore ? "rush" : "normal", active: true };
    return { track: "ice", intensity: phase === "roundIntro" ? "normal" : "calm", active: true };
  }

  if (view.potato) {
    // Heiße Kartoffel: zieht mit der Hitzestufe an, sonst mit nichts. Die Zündzeit bleibt geheim.
    const { phase, heat, paused } = view.potato;
    if (paused) return { track: "potato", intensity: "calm", active: false };
    if (phase === "setup" || phase === "boom" || phase === "finished")
      return { track: "potato", intensity: "calm", active: true };
    return { track: "potato", intensity: heat >= 2 ? "rush" : "normal", active: true };
  }

  if (view.eyes) {
    // „Augen auf!“: schleicht beim Hinschauen und Antworten mit, drängt in den letzten fünf Sekunden.
    const { phase, clock, paused } = view.eyes;
    if (paused) return { track: "eyes", intensity: "calm", active: false };
    if (phase === "answer" && clock && clock.left <= eyesRushMs) return { track: "eyes", intensity: "rush", active: true };
    const lively = phase === "watch" || phase === "answer";
    return { track: "eyes", intensity: lively ? "normal" : "calm", active: true };
  }

  if (view.pinpoint) {
    // Punktlandung: treibt beim Bremsen und Springen. Beim Halten schweigt sie, sonst ließe sich die Zeit im Takt abzählen.
    const { phase, discipline, paused } = view.pinpoint;
    const holding = phase === "play" && !!discipline && inputOf[discipline] === "hold";
    if (paused || holding) return { track: "pinpoint", intensity: "calm", active: false };
    if (phase === "play") return { track: "pinpoint", intensity: "rush", active: true };
    return { track: "pinpoint", intensity: phase === "intro" ? "normal" : "calm", active: true };
  }

  if (view.stopwatch) {
    // Blinde Stoppuhr: schweigt vom Countdown bis zum letzten Stopp. Ein gleichmäßiger Loop wäre ein ehrliches Metronom.
    const { phase, paused } = view.stopwatch;
    if (paused || phase === "countdown" || phase === "run") return { track: "stopwatch", intensity: "calm", active: false };
    return { track: "stopwatch", intensity: phase === "roundEnd" ? "normal" : "calm", active: true };
  }

  if (view.blast) {
    // Bowser's Big Blast: Solange der Funke läuft und es knallt, trägt die Stille. Die letzten zwei Zünder treiben an.
    const { phase, paused } = view.blast;
    if (paused) return { track: "blast", intensity: "calm", active: false };
    if (phase === "suspense" || phase === "explode") return { track: "blast", intensity: "rush", active: false };
    if (phase === "pick" || phase === "safe")
      return { track: "blast", intensity: blastTight(view.blast) ? "rush" : "normal", active: true };
    return { track: "blast", intensity: "calm", active: true };
  }

  if (view.slice) {
    // Perfect Slice: zupft beim Schneiden mit, drängt in den letzten drei Sekunden und lässt der Klinge den Vortritt.
    const { phase, clock, paused } = view.slice;
    if (paused) return { track: "slice", intensity: "calm", active: false };
    if (phase === "cut") return { track: "slice", intensity: clock && clock.left <= sliceRush ? "rush" : "normal", active: true };
    return { track: "slice", intensity: "calm", active: true };
  }

  if (view.monopoly) {
    // Monopoly: gemütlich am Brett, drängt nur in Auktion und Schulden.
    const { phase, paused } = view.monopoly;
    if (paused) return { track: "monopoly", intensity: "calm", active: false };
    if (phase === "auction" || phase === "debt") return { track: "monopoly", intensity: "rush", active: true };
    const quiet = phase === "setup" || phase === "trade" || phase === "finished";
    return { track: "monopoly", intensity: quiet ? "calm" : "normal", active: true };
  }

  if (view.uno) {
    // UNO: locker am Kartentisch, drängt, sobald jemand nur noch eine Karte hat.
    const { phase, seats, paused } = view.uno;
    if (paused) return { track: "uno", intensity: "calm", active: false };
    if (phase === "setup" || phase === "finished") return { track: "uno", intensity: "calm", active: true };
    return { track: "uno", intensity: seats.some((s) => s.handCount === 1) ? "rush" : "normal", active: true };
  }

  if (view.flags) {
    // Shy Guy Says: Marsch, der ab Stufe 4 und im Stechen drängt. Den Takt der Kommandos geben die Holz-Ticks vor.
    const { phase, tempo, sudden, paused } = view.flags;
    if (paused) return { track: "flags", intensity: "calm", active: false };
    if (phase === "countdown") return { track: "flags", intensity: "normal", active: true };
    if (phase !== "play") return { track: "flags", intensity: "calm", active: true };
    return { track: "flags", intensity: sudden || tempo >= 4 ? "rush" : "normal", active: true };
  }

  if (view.lookaway) {
    // Look Away: Mit gesperrten Richtungen wird es voller, aber nicht schneller. Das Tempo gehört zum Zähler.
    const { phase, blocked, paused } = view.lookaway;
    if (paused) return { track: "lookaway", intensity: "calm", active: false };
    if (phase !== "choose" && phase !== "reveal") return { track: "lookaway", intensity: "calm", active: true };
    return { track: "lookaway", intensity: blocked.length ? "rush" : "normal", active: true };
  }

  if (view.balloon) {
    // Balloon Burst: drängt beim Pumpen und schweigt in der Auflösung, damit Knarzen und Knall wirken.
    const { phase, paused } = view.balloon;
    if (paused || phase === "reveal") return { track: "balloon", intensity: "calm", active: false };
    if (phase === "pump") return { track: "balloon", intensity: "rush", active: true };
    return { track: "balloon", intensity: phase === "countdown" ? "normal" : "calm", active: true };
  }

  if (view.party) {
    // Ebbe & Flut: ein heiterer Loop, im Endspurt etwas schneller. Vorbereitung und Siegerehrung klingen leiser.
    const { phase, rush, paused, bonus } = view.party;
    if (paused) return { track: "party", intensity: "calm", active: false };
    // Im Minispiel klingt dessen Musik, auch dessen Stille. Auf der Regelseite davor und bei der Abrechnung danach
    // klingt schon bzw. noch dessen Thema.
    const mini = miniOf(view.party);
    if (mini) return resolveMusic({ ...view, party: undefined, [mini.kind]: mini.view });
    if (bonus) return { track: bonus.game.kind, intensity: "calm", active: true };
    if (["setup", "loading", "awards", "finished"].includes(phase))
      return { track: "party", intensity: "calm", active: true };
    return { track: "party", intensity: rush ? "rush" : "normal", active: true };
  }

  if (view.kniffel) {
    // Klau-Kniffel spielt in derselben Spelunke und teilt sich deren Musik.
    const g = view.kniffel;
    if (g.paused) return { track: "tavern", intensity: "calm", active: false };
    if (g.phase === "setup" || g.phase === "finished")
      return { track: "tavern", intensity: "calm", active: true };
    return { track: "tavern", intensity: g.round === g.rounds ? "rush" : "normal", active: true };
  }

  if (view.scale) {
    // „Augenmaß“ nutzt das ruhige Schätz-Thema. Den Countdown sieht der TV nur über die Zusatzansicht bei 5 s.
    const g = view.scale;
    if (g.paused) return { track: "estimate", intensity: "calm", active: false };
    if (g.phase === "guess" && g.clock && g.clock.left <= 5000)
      return { track: "estimate", intensity: "rush", active: true };
    if (g.phase === "intro" || g.phase === "guess") return { track: "estimate", intensity: "normal", active: true };
    return { track: "estimate", intensity: "calm", active: true };
  }

  if (view.casino) {
    // Sofa-Casino: während die Rakete fliegt, trägt der steigende Ton allein.
    const { phase, table, paused } = view.casino;
    if (paused) return { track: "casino", intensity: "calm", active: false };
    if (table?.stage === "play")
      return { track: "casino", intensity: "rush", active: table.game.beat?.name !== "flight" };
    const lively = phase === "lounge" || table?.stage === "bet";
    return { track: "casino", intensity: lively ? "normal" : "calm", active: true };
  }

  if (view.quiz) {
    const g = view.quiz;
    const track: MusicTrackId = g.mode === "estimate" ? "estimate" : "quiz";
    if (g.phase === "question") {
      return {
        track,
        intensity: g.seconds <= 5 ? "rush" : "normal",
        active: true,
      };
    }
    return { track, intensity: "calm", active: true };
  }

  if (view.duel) {
    const g = view.duel;
    if (g.phase === "go") {
      return { track: "duel", intensity: "rush", active: true };
    }
    if (g.phase === "setup" || g.phase === "waiting") {
      return { track: "duel", intensity: "calm", active: true };
    }
    return { track: "duel", intensity: "normal", active: true };
  }

  return { track: "lobby", intensity: "normal", active: true };
}

// MIDI-Nummer (z. B. 60 = C4) in Frequenz umrechnen. 0 = Pause.
function midi(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

export type TrackPattern = {
  bpm: number;
  rushBpm: number;
  calmBpm?: number;
  leadType: OscillatorType;
  bassType: OscillatorType;
  cutoff: number;
  leadGain: number;
  bassGain: number;
  chordGain: number;
  hatGain: number;
  kickGain: number;
  // 32 Achtelnoten = 4 Takte (0 = Pause)
  lead: readonly number[];
  bass: readonly number[];
  // 4 Akkorde (einer pro Takt, als MIDI-Dreiklang)
  chords: readonly (readonly number[])[];
  // Achtel-Positionen im Takt (0..7) für leise Kick/Puls
  kickSteps: readonly number[];
  hatSteps: readonly number[];
};

export const musicTracks: Record<MusicTrackId, TrackPattern> = {
  // Lockeres, warmes Lounge-Theme für die Spielauswahl
  lobby: {
    bpm: 92,
    rushBpm: 98,
    calmBpm: 88,
    leadType: "triangle",
    bassType: "sine",
    cutoff: 1650,
    leadGain: 0.085,
    bassGain: 0.14,
    chordGain: 0.032,
    hatGain: 0.014,
    kickGain: 0.09,
    lead: [
      69, 0, 72, 0, 76, 0, 72, 69,
      65, 0, 69, 0, 72, 0, 0, 69,
      67, 0, 70, 0, 74, 0, 72, 70,
      69, 0, 67, 0, 64, 0, 67, 0,
    ],
    bass: [
      41, 0, 0, 0, 48, 0, 45, 0,
      38, 0, 0, 0, 45, 0, 41, 0,
      46, 0, 0, 0, 41, 0, 46, 0,
      48, 0, 0, 0, 43, 0, 48, 0,
    ],
    chords: [
      [53, 57, 60, 64],
      [50, 53, 57, 60],
      [46, 50, 53, 57],
      [48, 52, 55, 58],
    ],
    kickSteps: [0, 5],
    hatSteps: [2, 6],
  },

  // Verspielter Garten-Groove für Setup/Vorsprung/Ergebnis der Lampionjagd
  hunt: {
    bpm: 108,
    rushBpm: 126,
    calmBpm: 100,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 1900,
    leadGain: 0.095,
    bassGain: 0.13,
    chordGain: 0.026,
    hatGain: 0.018,
    kickGain: 0.1,
    lead: [
      60, 64, 67, 0, 72, 67, 64, 0,
      62, 64, 67, 69, 72, 0, 69, 67,
      64, 0, 67, 69, 72, 74, 72, 69,
      67, 64, 62, 64, 60, 0, 0, 0,
    ],
    bass: [
      48, 0, 0, 48, 55, 0, 48, 0,
      45, 0, 0, 45, 52, 0, 45, 0,
      43, 0, 0, 43, 50, 0, 43, 0,
      45, 0, 43, 0, 48, 0, 0, 0,
    ],
    chords: [
      [60, 64, 67],
      [57, 60, 64],
      [55, 59, 62],
      [57, 60, 67],
    ],
    kickSteps: [0, 3, 6],
    hatSteps: [2, 4, 6],
  },

  // Schleichender Spy-/Heist-Groove für den Museums-Einbruch
  heist: {
    bpm: 100,
    rushBpm: 128,
    calmBpm: 92,
    leadType: "sine",
    bassType: "triangle",
    cutoff: 1350,
    leadGain: 0.085,
    bassGain: 0.15,
    chordGain: 0.022,
    hatGain: 0.018,
    kickGain: 0.11,
    lead: [
      62, 0, 0, 65, 69, 0, 0, 0,
      68, 0, 69, 0, 65, 0, 62, 0,
      62, 0, 0, 65, 70, 0, 69, 0,
      67, 0, 64, 0, 62, 0, 0, 0,
    ],
    bass: [
      38, 0, 41, 0, 45, 0, 46, 0,
      45, 0, 41, 0, 38, 0, 40, 0,
      38, 0, 41, 0, 46, 0, 45, 0,
      43, 0, 40, 0, 38, 0, 45, 0,
    ],
    chords: [
      [50, 53, 57],
      [50, 53, 56],
      [50, 55, 58],
      [49, 52, 57],
    ],
    kickSteps: [0, 4],
    hatSteps: [1, 2, 5, 6],
  },

  // Verspielte Grusel-Orgel im Luigi's-Mansion-Stil für die Spukvilla
  mansion: {
    bpm: 96,
    rushBpm: 122,
    calmBpm: 86,
    leadType: "triangle",
    bassType: "sawtooth",
    cutoff: 1400,
    leadGain: 0.09,
    bassGain: 0.085,
    chordGain: 0.025,
    hatGain: 0.012,
    kickGain: 0.09,
    lead: [
      69, 72, 76, 72, 69, 0, 68, 0,
      69, 72, 77, 76, 72, 0, 69, 0,
      65, 69, 74, 72, 68, 71, 76, 0,
      72, 71, 69, 68, 69, 0, 0, 0,
    ],
    bass: [
      45, 0, 0, 45, 52, 0, 44, 0,
      45, 0, 0, 48, 50, 0, 45, 0,
      41, 0, 0, 41, 40, 0, 44, 0,
      45, 0, 44, 0, 45, 0, 0, 0,
    ],
    chords: [
      [57, 60, 64],
      [57, 62, 65],
      [53, 57, 62],
      [52, 56, 59],
    ],
    kickSteps: [0, 4],
    hatSteps: [3, 7],
  },

  // Pulsierender Bunker-Beat für die Bombenentschärfung
  bomb: {
    bpm: 114,
    rushBpm: 144,
    calmBpm: 98,
    leadType: "sawtooth",
    bassType: "sawtooth",
    cutoff: 1200,
    leadGain: 0.048,
    bassGain: 0.095,
    chordGain: 0.02,
    hatGain: 0.022,
    kickGain: 0.14,
    lead: [
      64, 0, 64, 0, 67, 0, 64, 0,
      62, 0, 64, 0, 67, 69, 67, 0,
      64, 0, 64, 0, 71, 0, 69, 0,
      67, 0, 66, 0, 64, 0, 0, 0,
    ],
    bass: [
      40, 40, 0, 40, 40, 0, 43, 0,
      38, 38, 0, 38, 40, 0, 43, 0,
      36, 36, 0, 36, 38, 0, 40, 0,
      35, 35, 0, 38, 40, 0, 0, 0,
    ],
    chords: [
      [52, 55, 59],
      [50, 55, 59],
      [48, 52, 55],
      [47, 51, 54],
    ],
    kickSteps: [0, 2, 4, 6],
    hatSteps: [1, 3, 5, 7],
  },

  // Schummriger Dark-Jazz-Kontrabass für Zur letzten Kugel
  tavern: {
    bpm: 84,
    rushBpm: 102,
    calmBpm: 76,
    leadType: "sine",
    bassType: "triangle",
    cutoff: 1100,
    leadGain: 0.075,
    bassGain: 0.16,
    chordGain: 0.028,
    hatGain: 0.012,
    kickGain: 0.08,
    lead: [
      60, 0, 0, 63, 0, 67, 0, 0,
      65, 0, 63, 0, 62, 0, 0, 0,
      67, 0, 0, 70, 0, 68, 67, 0,
      65, 0, 62, 0, 60, 0, 0, 0,
    ],
    bass: [
      36, 0, 39, 0, 43, 0, 42, 0,
      41, 0, 44, 0, 43, 0, 38, 0,
      36, 0, 39, 0, 41, 0, 43, 0,
      38, 0, 43, 0, 36, 0, 43, 0,
    ],
    chords: [
      [48, 51, 55, 58],
      [53, 56, 60, 63],
      [50, 53, 56, 60],
      [43, 47, 50, 53],
    ],
    kickSteps: [0, 6],
    hatSteps: [2, 5, 6],
  },

  // Trockener Late-Night-Groove für Kein Anstand: Fender-Rhodes-Anmutung, Walking-Bass, kaum Schlagwerk
  cah: {
    bpm: 80,
    rushBpm: 96,
    calmBpm: 70,
    leadType: "sine",
    bassType: "triangle",
    cutoff: 900,
    leadGain: 0.06,
    bassGain: 0.14,
    chordGain: 0.026,
    hatGain: 0.008,
    kickGain: 0.05,
    lead: [
      69, 0, 0, 72, 0, 71, 0, 0,
      74, 0, 72, 0, 69, 0, 0, 0,
      68, 0, 0, 71, 0, 72, 71, 0,
      69, 0, 0, 0, 64, 0, 0, 0,
    ],
    bass: [
      45, 0, 0, 0, 52, 0, 45, 0,
      38, 0, 0, 0, 45, 0, 38, 0,
      40, 0, 0, 0, 47, 0, 40, 0,
      45, 0, 0, 52, 0, 45, 0, 0,
    ],
    chords: [
      [57, 60, 64, 67],
      [50, 53, 57, 60],
      [52, 56, 59, 62],
      [57, 60, 64, 67],
    ],
    kickSteps: [0],
    hatSteps: [4],
  },

  // Langsamer Galerie-Jazz für Kritzel-Bluff: Vernissage mit Sekt, weiche Septakkorde, sparsames Vibraphon
  draw: {
    bpm: 84,
    rushBpm: 104,
    calmBpm: 76,
    leadType: "sine",
    bassType: "triangle",
    cutoff: 1250,
    leadGain: 0.065,
    bassGain: 0.12,
    chordGain: 0.026,
    hatGain: 0.01,
    kickGain: 0.045,
    lead: [
      76, 0, 0, 79, 0, 0, 74, 0,
      0, 72, 0, 76, 0, 0, 0, 0,
      77, 0, 0, 76, 0, 72, 0, 69,
      0, 0, 71, 0, 74, 0, 0, 0,
    ],
    bass: [
      36, 0, 0, 43, 0, 0, 40, 0,
      45, 0, 0, 40, 0, 0, 43, 0,
      38, 0, 0, 45, 0, 0, 41, 0,
      43, 0, 0, 38, 0, 0, 47, 0,
    ],
    chords: [
      [52, 55, 59, 62],
      [52, 55, 57, 60],
      [53, 57, 60, 64],
      [53, 55, 59, 64],
    ],
    kickSteps: [0],
    hatSteps: [2, 5, 6],
  },

  // Verspielter Hüpfer für skribbl.io: gezupfte Melodie in F-Dur, Bass auf Grundton und Quinte
  scribble: {
    bpm: 112,
    rushBpm: 138,
    calmBpm: 96,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 1500,
    leadGain: 0.055,
    bassGain: 0.11,
    chordGain: 0.02,
    hatGain: 0.012,
    kickGain: 0.05,
    lead: [
      77, 0, 81, 0, 84, 0, 81, 0,
      79, 0, 0, 77, 0, 74, 0, 0,
      74, 0, 77, 0, 82, 0, 81, 0,
      79, 0, 76, 0, 72, 0, 0, 0,
    ],
    bass: [
      41, 0, 0, 0, 48, 0, 0, 0,
      38, 0, 0, 0, 45, 0, 0, 0,
      46, 0, 0, 0, 41, 0, 0, 0,
      36, 0, 0, 0, 43, 0, 40, 0,
    ],
    chords: [
      [53, 57, 60, 64],
      [50, 53, 57, 60],
      [53, 58, 62, 65],
      [52, 55, 58, 60],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 6],
  },

  // Flotter Schlittschuh-Groove für die Eisschollen-Arena: klares G-Dur, glockige Melodie, hüpfender Bass
  ice: {
    bpm: 124,
    rushBpm: 144,
    calmBpm: 104,
    leadType: "sine",
    bassType: "triangle",
    cutoff: 2300,
    leadGain: 0.075,
    bassGain: 0.13,
    chordGain: 0.022,
    hatGain: 0.02,
    kickGain: 0.11,
    lead: [
      79, 0, 83, 86, 0, 83, 79, 0,
      78, 0, 81, 86, 0, 81, 78, 0,
      76, 79, 83, 0, 88, 86, 83, 0,
      84, 0, 83, 79, 0, 81, 83, 0,
    ],
    bass: [
      43, 0, 43, 50, 0, 43, 50, 0,
      38, 0, 38, 45, 0, 38, 45, 0,
      40, 0, 40, 47, 0, 40, 47, 0,
      36, 0, 36, 43, 0, 48, 47, 45,
    ],
    chords: [
      [55, 59, 62],
      [54, 57, 62],
      [55, 59, 64],
      [55, 60, 64],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 3, 6, 7],
  },

  // Quirliger Detektiv-Loop für Augen auf!: a-Moll auf Zehenspitzen, gezupfter Bass, neugierige Halbtonschritte
  eyes: {
    bpm: 112,
    rushBpm: 132,
    calmBpm: 100,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 1700,
    leadGain: 0.08,
    bassGain: 0.15,
    chordGain: 0.018,
    hatGain: 0.016,
    kickGain: 0.07,
    lead: [
      69, 0, 72, 0, 0, 71, 72, 0,
      76, 0, 75, 76, 0, 0, 72, 0,
      74, 0, 77, 0, 0, 76, 74, 0,
      71, 72, 71, 0, 68, 0, 0, 0,
    ],
    bass: [
      45, 0, 52, 0, 45, 0, 51, 52,
      45, 0, 52, 0, 48, 0, 47, 0,
      38, 0, 45, 0, 41, 0, 45, 0,
      40, 0, 47, 0, 44, 0, 40, 43,
    ],
    chords: [
      [57, 60, 64],
      [57, 60, 66],
      [57, 62, 65],
      [56, 59, 62],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 5, 6],
  },

  // Treibende Polka für die Heiße Kartoffel: e-Moll, Wechselbass auf jeder Achtel, Hi-Hat dazwischen
  potato: {
    bpm: 122,
    rushBpm: 146,
    calmBpm: 104,
    leadType: "square",
    bassType: "triangle",
    cutoff: 1800,
    leadGain: 0.042,
    bassGain: 0.15,
    chordGain: 0.018,
    hatGain: 0.02,
    kickGain: 0.12,
    lead: [
      76, 0, 79, 76, 75, 76, 79, 0,
      81, 0, 84, 81, 80, 81, 84, 0,
      83, 81, 78, 75, 78, 81, 83, 0,
      79, 78, 76, 0, 71, 0, 76, 0,
    ],
    bass: [
      40, 0, 47, 0, 40, 0, 47, 47,
      45, 0, 52, 0, 45, 0, 52, 52,
      47, 0, 54, 0, 47, 0, 51, 54,
      40, 0, 47, 0, 40, 43, 46, 47,
    ],
    chords: [
      [52, 55, 59],
      [52, 57, 60],
      [51, 57, 59],
      [52, 55, 59],
    ],
    kickSteps: [0, 2, 4, 6],
    hatSteps: [1, 3, 5, 7],
  },

  // Flotter Spielshow-Loop für Punktlandung: D-Dur mit Offbeat-Bass, kecke Bläserfigur und viel Hi-Hat
  pinpoint: {
    bpm: 126,
    rushBpm: 148,
    calmBpm: 108,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 2100,
    leadGain: 0.075,
    bassGain: 0.14,
    chordGain: 0.022,
    hatGain: 0.02,
    kickGain: 0.11,
    lead: [
      74, 0, 78, 81, 0, 78, 0, 74,
      76, 0, 0, 79, 0, 76, 73, 0,
      74, 0, 78, 81, 0, 83, 0, 81,
      79, 78, 76, 0, 73, 0, 69, 0,
    ],
    bass: [
      38, 0, 45, 0, 38, 0, 45, 42,
      43, 0, 50, 0, 40, 0, 47, 0,
      47, 0, 42, 0, 47, 0, 45, 43,
      45, 0, 40, 0, 45, 0, 49, 0,
    ],
    chords: [
      [57, 62, 66],
      [55, 59, 64],
      [59, 62, 66],
      [57, 61, 64],
    ],
    kickSteps: [0, 4],
    hatSteps: [1, 2, 3, 5, 6, 7],
  },

  // Tickender Spannungs-Loop für die Blinde Stoppuhr: a-Moll, die Melodie pendelt wie ein Uhrwerk über schleichendem Bass
  stopwatch: {
    bpm: 104,
    rushBpm: 126,
    calmBpm: 92,
    leadType: "triangle",
    bassType: "sine",
    cutoff: 1900,
    leadGain: 0.06,
    bassGain: 0.15,
    chordGain: 0.022,
    hatGain: 0.022,
    kickGain: 0.1,
    lead: [
      81, 0, 76, 0, 81, 0, 76, 0,
      81, 0, 77, 0, 81, 0, 77, 76,
      81, 0, 74, 0, 81, 0, 74, 0,
      80, 0, 76, 0, 80, 83, 80, 76,
    ],
    bass: [
      45, 0, 0, 45, 0, 0, 44, 0,
      41, 0, 0, 41, 0, 0, 40, 0,
      38, 0, 0, 38, 0, 0, 39, 0,
      40, 0, 0, 40, 0, 0, 43, 44,
    ],
    chords: [
      [57, 60, 64],
      [57, 60, 65],
      [57, 62, 65],
      [56, 59, 62],
    ],
    kickSteps: [0, 3],
    hatSteps: [0, 2, 4, 6],
  },

  // Schleichender Nerven-Loop für Bowser's Big Blast: d-Moll, gezupfter Bass, viel Luft auf der Zwei
  blast: {
    bpm: 112,
    rushBpm: 138,
    calmBpm: 94,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 1500,
    leadGain: 0.07,
    bassGain: 0.16,
    chordGain: 0.02,
    hatGain: 0.016,
    kickGain: 0.1,
    lead: [
      74, 0, 0, 77, 0, 76, 74, 0,
      73, 0, 0, 76, 0, 74, 73, 0,
      70, 0, 0, 74, 0, 72, 70, 0,
      69, 0, 73, 0, 76, 0, 0, 0,
    ],
    bass: [
      38, 0, 0, 38, 0, 41, 0, 40,
      37, 0, 0, 37, 0, 40, 0, 38,
      34, 0, 0, 34, 0, 38, 0, 36,
      33, 0, 0, 33, 37, 0, 40, 0,
    ],
    chords: [
      [53, 57, 62],
      [52, 57, 61],
      [53, 58, 62],
      [52, 55, 61],
    ],
    kickSteps: [0, 3],
    hatSteps: [2, 5, 7],
  },

  // Quirliger Atelier-Loop für Perfect Slice: G-Dur, hüpfendes Pizzicato mit viel Luft und schreitendem Bass
  slice: {
    bpm: 118,
    rushBpm: 140,
    calmBpm: 104,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 2200,
    leadGain: 0.078,
    bassGain: 0.13,
    chordGain: 0.018,
    hatGain: 0.014,
    kickGain: 0.08,
    lead: [
      79, 0, 74, 0, 71, 74, 79, 0,
      76, 0, 72, 0, 69, 72, 76, 0,
      78, 0, 74, 76, 78, 0, 81, 78,
      79, 0, 83, 79, 74, 0, 67, 0,
    ],
    bass: [
      43, 0, 50, 0, 47, 0, 50, 0,
      45, 0, 52, 0, 48, 0, 52, 0,
      50, 0, 45, 0, 42, 0, 45, 0,
      43, 0, 47, 0, 50, 0, 43, 0,
    ],
    chords: [
      [55, 59, 62],
      [57, 60, 64],
      [54, 57, 60],
      [55, 59, 62],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 6, 7],
  },

  // Gemütlicher Bossa am Spieltisch für Monopoly
  monopoly: {
    bpm: 94,
    rushBpm: 118,
    calmBpm: 84,
    leadType: "triangle",
    bassType: "sine",
    cutoff: 1700,
    leadGain: 0.075,
    bassGain: 0.14,
    chordGain: 0.026,
    hatGain: 0.013,
    kickGain: 0.075,
    lead: [
      71, 0, 74, 0, 0, 76, 74, 0,
      71, 0, 67, 69, 0, 0, 71, 0,
      72, 0, 76, 0, 74, 0, 72, 69,
      0, 66, 69, 0, 74, 0, 0, 0,
    ],
    bass: [
      43, 0, 0, 50, 0, 0, 47, 0,
      40, 0, 0, 47, 0, 0, 43, 0,
      45, 0, 0, 52, 0, 0, 48, 0,
      38, 0, 0, 45, 0, 0, 42, 0,
    ],
    chords: [
      [55, 59, 62, 64],
      [52, 55, 59, 62],
      [57, 60, 64, 67],
      [54, 57, 60, 64],
    ],
    kickSteps: [0, 3],
    hatSteps: [2, 5, 7],
  },

  // Flotter Kartenspiel-Loop für UNO: F-Dur, hüpfender Bass, kurze gezupfte Einwürfe
  uno: {
    bpm: 112,
    rushBpm: 134,
    calmBpm: 96,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 2000,
    leadGain: 0.065,
    bassGain: 0.135,
    chordGain: 0.022,
    hatGain: 0.015,
    kickGain: 0.07,
    lead: [
      77, 0, 72, 74, 0, 77, 0, 81,
      79, 0, 74, 0, 70, 0, 74, 0,
      76, 0, 72, 74, 0, 76, 0, 79,
      77, 0, 81, 0, 84, 0, 0, 72,
    ],
    bass: [
      41, 0, 48, 53, 0, 48, 45, 48,
      46, 0, 53, 58, 0, 53, 50, 53,
      48, 0, 43, 48, 0, 52, 43, 46,
      41, 0, 48, 0, 53, 0, 48, 45,
    ],
    chords: [
      [57, 60, 65],
      [58, 62, 65],
      [55, 58, 64],
      [57, 60, 65],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 3, 6, 7],
  },

  // Treibender Marsch für Shy Guy Says: C-Dur, Bass auf jedem Viertel, kecke Pfeifenmelodie. Das Schlagwerk bleibt leise,
  // damit die Holz-Ticks und Flaggen aus flags/sound.ts durchkommen.
  flags: {
    bpm: 132,
    rushBpm: 156,
    calmBpm: 112,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 1900,
    leadGain: 0.06,
    bassGain: 0.14,
    chordGain: 0.02,
    hatGain: 0.01,
    kickGain: 0.06,
    lead: [
      72, 0, 0, 72, 76, 0, 79, 0,
      77, 0, 76, 0, 74, 0, 0, 0,
      74, 0, 0, 74, 77, 0, 79, 0,
      76, 0, 74, 0, 72, 0, 0, 0,
    ],
    bass: [
      36, 0, 43, 0, 40, 0, 43, 0,
      41, 0, 48, 0, 45, 0, 48, 0,
      43, 0, 50, 0, 47, 0, 50, 0,
      48, 0, 43, 0, 36, 0, 43, 47,
    ],
    chords: [
      [60, 64, 67],
      [57, 60, 65],
      [59, 62, 65],
      [60, 64, 67],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 6, 7],
  },

  // Fröhlicher Jahrmarkt-Loop für Balloon Burst: Drehorgel in C-Dur über C, A7, Dm und G7, Bass im Humtata
  balloon: {
    bpm: 124,
    rushBpm: 144,
    calmBpm: 106,
    leadType: "square",
    bassType: "triangle",
    cutoff: 1900,
    leadGain: 0.04,
    bassGain: 0.14,
    chordGain: 0.02,
    hatGain: 0.018,
    kickGain: 0.1,
    lead: [
      79, 0, 76, 79, 84, 0, 79, 0,
      76, 0, 73, 76, 81, 0, 79, 0,
      77, 0, 74, 77, 81, 80, 81, 77,
      79, 78, 79, 77, 74, 0, 71, 0,
    ],
    bass: [
      36, 0, 43, 0, 40, 0, 43, 0,
      45, 0, 40, 0, 45, 0, 49, 0,
      38, 0, 45, 0, 41, 0, 45, 0,
      43, 0, 50, 0, 47, 0, 43, 0,
    ],
    chords: [
      [55, 60, 64],
      [57, 61, 64, 67],
      [53, 57, 62],
      [55, 59, 62, 65],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 6, 7],
  },

  // Funkiger Loop für Look Away: a-Moll mit synkopiertem Bass. Bei 114 bpm dauern zwei Viertel so lange wie ein Schlag
  // des Zählers, deshalb bleibt das Tempo auch in `rush` gleich.
  lookaway: {
    bpm: 114,
    rushBpm: 114,
    calmBpm: 100,
    leadType: "square",
    bassType: "triangle",
    cutoff: 1700,
    leadGain: 0.038,
    bassGain: 0.16,
    chordGain: 0.022,
    hatGain: 0.02,
    kickGain: 0.12,
    lead: [
      69, 0, 72, 69, 0, 74, 0, 72,
      0, 0, 66, 69, 0, 0, 0, 0,
      69, 0, 72, 69, 0, 76, 0, 74,
      72, 0, 71, 67, 0, 69, 0, 0,
    ],
    bass: [
      45, 0, 45, 0, 0, 43, 45, 0,
      38, 0, 38, 0, 0, 48, 50, 0,
      45, 0, 45, 0, 0, 43, 45, 0,
      43, 0, 43, 0, 47, 0, 43, 44,
    ],
    chords: [
      [57, 60, 64, 67],
      [54, 57, 60, 62],
      [57, 60, 64, 67],
      [55, 59, 62, 65],
    ],
    kickSteps: [0, 3, 4],
    hatSteps: [1, 2, 5, 6, 7],
  },

  // Heiterer Insel-Loop für das Brettspiel: F-Dur mit hüpfendem Bass und pfeifender Melodie, im Endspurt nur etwas flotter
  party: {
    bpm: 112,
    rushBpm: 128,
    calmBpm: 98,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 2000,
    leadGain: 0.08,
    bassGain: 0.135,
    chordGain: 0.024,
    hatGain: 0.016,
    kickGain: 0.1,
    lead: [
      77, 0, 81, 79, 77, 0, 72, 0,
      74, 0, 77, 0, 74, 72, 70, 0,
      72, 0, 74, 76, 79, 0, 76, 0,
      77, 76, 74, 72, 77, 0, 0, 72,
    ],
    bass: [
      41, 0, 48, 0, 45, 0, 48, 0,
      46, 0, 53, 0, 50, 0, 53, 0,
      48, 0, 55, 0, 52, 0, 55, 0,
      41, 0, 48, 0, 53, 0, 48, 43,
    ],
    chords: [
      [57, 60, 65],
      [58, 62, 65],
      [58, 60, 64],
      [57, 60, 65],
    ],
    kickSteps: [0, 3, 4],
    hatSteps: [2, 5, 6],
  },

  // Beschwingtes Gameshow-Theme für Quizduell
  quiz: {
    bpm: 112,
    rushBpm: 136,
    calmBpm: 100,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 2000,
    leadGain: 0.088,
    bassGain: 0.13,
    chordGain: 0.026,
    hatGain: 0.018,
    kickGain: 0.11,
    lead: [
      67, 0, 71, 0, 74, 71, 67, 0,
      69, 0, 72, 0, 76, 74, 72, 0,
      71, 0, 74, 0, 79, 76, 74, 71,
      69, 71, 72, 74, 67, 0, 0, 0,
    ],
    bass: [
      43, 0, 50, 0, 43, 0, 50, 0,
      45, 0, 52, 0, 45, 0, 50, 0,
      47, 0, 54, 0, 48, 0, 52, 0,
      50, 0, 45, 0, 43, 0, 50, 0,
    ],
    chords: [
      [55, 59, 62],
      [57, 60, 64],
      [59, 62, 67],
      [57, 62, 66],
    ],
    kickSteps: [0, 4],
    hatSteps: [1, 3, 5, 7],
  },

  // Neugieriger Grübel-Groove für das Schätzspiel
  estimate: {
    bpm: 104,
    rushBpm: 128,
    calmBpm: 94,
    leadType: "sine",
    bassType: "triangle",
    cutoff: 1750,
    leadGain: 0.09,
    bassGain: 0.13,
    chordGain: 0.025,
    hatGain: 0.016,
    kickGain: 0.1,
    lead: [
      62, 0, 66, 0, 69, 0, 74, 0,
      71, 0, 69, 0, 66, 0, 64, 0,
      67, 0, 71, 0, 74, 0, 73, 0,
      69, 0, 66, 0, 62, 0, 0, 0,
    ],
    bass: [
      38, 0, 45, 0, 38, 0, 45, 0,
      47, 0, 42, 0, 47, 0, 45, 0,
      43, 0, 47, 0, 45, 0, 49, 0,
      45, 0, 43, 0, 38, 0, 45, 0,
    ],
    chords: [
      [50, 54, 57],
      [47, 50, 54],
      [43, 47, 50],
      [45, 49, 52],
    ],
    kickSteps: [0, 3, 4],
    hatSteps: [2, 6],
  },

  // Swingender Casino-Jazz mit laufendem Bass
  casino: {
    bpm: 116,
    rushBpm: 138,
    calmBpm: 98,
    leadType: "triangle",
    bassType: "triangle",
    cutoff: 1900,
    leadGain: 0.08,
    bassGain: 0.13,
    chordGain: 0.026,
    hatGain: 0.02,
    kickGain: 0.08,
    lead: [
      0, 67, 70, 72, 0, 75, 0, 74,
      72, 0, 70, 0, 67, 0, 0, 65,
      0, 68, 72, 75, 0, 77, 0, 75,
      74, 0, 71, 0, 67, 0, 65, 0,
    ],
    bass: [
      36, 0, 39, 0, 43, 0, 45, 0,
      46, 0, 45, 0, 43, 0, 39, 0,
      41, 0, 44, 0, 48, 0, 44, 0,
      43, 0, 47, 0, 50, 0, 47, 0,
    ],
    chords: [
      [48, 51, 55, 57],
      [51, 55, 58, 62],
      [53, 56, 60, 63],
      [55, 59, 62, 65],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 3, 6, 7],
  },

  // Spannungs-Puls für das Reaktionsduell (in `waiting` sehr ruhig, bei `go`/`result` kraftvoll)
  duel: {
    bpm: 108,
    rushBpm: 136,
    calmBpm: 82,
    leadType: "triangle",
    bassType: "sine",
    cutoff: 1500,
    leadGain: 0.08,
    bassGain: 0.15,
    chordGain: 0.022,
    hatGain: 0.016,
    kickGain: 0.12,
    lead: [
      60, 0, 0, 67, 0, 0, 65, 0,
      63, 0, 0, 67, 0, 0, 70, 0,
      72, 0, 70, 0, 67, 0, 65, 0,
      63, 0, 65, 0, 60, 0, 0, 0,
    ],
    bass: [
      36, 0, 0, 36, 43, 0, 0, 0,
      39, 0, 0, 39, 43, 0, 0, 0,
      41, 0, 0, 41, 43, 0, 0, 0,
      43, 0, 39, 0, 36, 0, 0, 0,
    ],
    chords: [
      [48, 51, 55],
      [51, 55, 58],
      [53, 56, 60],
      [55, 58, 62],
    ],
    kickSteps: [0, 4],
    hatSteps: [2, 6],
  },
};

export type MusicEngine = {
  unlock(): void;
  setState(state: MusicState | null): void;
  refresh(): void;
  dispose(): void;
};

let sharedEngine: MusicEngine | undefined;

// Spielt ein Spiel eigene Musik aus einer Datei, schweigt sein prozeduraler Loop. Erst aufrufen, wenn die Datei wirklich
// läuft; `null` holt den Loop zurück, auch nach einem Fehler oder beim Verlassen.
let taken: MusicTrackId | null = null;
export function takeover(track: MusicTrackId | null) {
  if (taken === track) return;
  taken = track;
  sharedEngine?.refresh();
}

export function createMusicEngine(): MusicEngine {
  let ctx: AudioContext | undefined;
  let bus: GainNode | undefined;
  let filter: BiquadFilterNode | undefined;
  let white: AudioBuffer | undefined;
  let timer: number | undefined;
  let state: MusicState | null = null;
  let currentTrack: MusicTrackId | undefined;
  let step = 0;
  let nextTime = 0;
  const live = new Set<AudioScheduledSourceNode>();

  function ensureContext(): AudioContext | undefined {
    if (typeof window === "undefined" || !window.AudioContext) return undefined;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioContext();
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1650;
      filter.Q.value = 0.7;

      bus = ctx.createGain();
      bus.gain.value = 0;
      filter.connect(bus);
      bus.connect(musicOutput(ctx));

      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      white = buf;
    }
    return ctx;
  }

  function trackSource(src: AudioScheduledSourceNode, startAt: number, stopAt: number) {
    live.add(src);
    src.onended = () => live.delete(src);
    src.start(startAt);
    src.stop(stopAt);
  }

  function playNote(
    audio: AudioContext,
    dest: AudioNode,
    freq: number,
    at: number,
    length: number,
    type: OscillatorType,
    gainPeak: number,
    slideTo?: number,
  ) {
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(gainPeak, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(env).connect(dest);
    trackSource(osc, at, at + length + 0.02);
  }

  function playHat(audio: AudioContext, dest: AudioNode, at: number, gainPeak: number) {
    if (!white) return;
    const src = audio.createBufferSource();
    src.buffer = white;
    const hp = audio.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 6500;
    const env = audio.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(gainPeak, at + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    src.connect(hp).connect(env).connect(dest);
    trackSource(src, at, at + 0.06);
  }

  function scheduleStep(audio: AudioContext, dest: AudioNode, at: number, s: MusicState) {
    const p = musicTracks[s.track];
    const index = step % 32;
    const beatInBar = index % 8;
    const bar = Math.floor(index / 8);
    const calm = s.intensity === "calm";
    const rush = s.intensity === "rush";
    const eighthSec = 30 / (rush ? p.rushBpm : calm ? (p.calmBpm ?? p.bpm - 10) : p.bpm);

    // Im ruhigen Modus (Setup/Warten) spielt das Arrangement dezenter und luftiger.
    const intensityScale = calm ? 0.65 : rush ? 1.08 : 1;

    // 1) Sanfter Akkordteppich am Taktanfang
    if (beatInBar === 0) {
      const chord = p.chords[bar];
      if (chord) {
        const chordLen = eighthSec * 7.2;
        for (const n of chord) {
          playNote(audio, dest, midi(n), at, chordLen, "sine", p.chordGain * intensityScale);
        }
      }
    }

    // 2) Basslinie
    const bassNote = p.bass[index];
    if (bassNote > 0) {
      playNote(
        audio,
        dest,
        midi(bassNote),
        at,
        eighthSec * 1.4,
        p.bassType,
        p.bassGain * intensityScale,
      );
    }

    // 3) Melodie (im Reaktionsduell während "waiting" ausblenden, damit die Spannung knistert)
    const leadNote = p.lead[index];
    const playLead = !(s.track === "duel" && calm);
    if (leadNote > 0 && playLead) {
      playNote(
        audio,
        dest,
        midi(leadNote),
        at,
        eighthSec * (rush ? 0.95 : 1.35),
        p.leadType,
        p.leadGain * intensityScale,
      );
    }

    // 4) Leise Percussion (Kick & Hi-Hat)
    if (!calm && p.kickSteps.includes(beatInBar)) {
      playNote(audio, dest, 118, at, 0.13, "sine", p.kickGain * intensityScale, 42);
    }
    if (!calm && p.hatSteps.includes(beatInBar)) {
      playHat(audio, dest, at, p.hatGain * (rush ? 1.35 : 1));
    }

    step = (step + 1) % 32;
  }

  function applyBusGain() {
    if (!ctx || !bus || !filter || ctx.state === "closed") return;
    const active = !!state?.active && state.track !== taken;
    const now = ctx.currentTime;
    bus.gain.setTargetAtTime(active ? 0.9 : 0, now, active ? 0.18 : 0.08);
    if (state) {
      const p = musicTracks[state.track];
      const targetCutoff =
        state.intensity === "calm"
          ? p.cutoff * 0.72
          : state.intensity === "rush"
            ? Math.min(3600, p.cutoff * 1.3)
            : p.cutoff;
      filter.frequency.setTargetAtTime(targetCutoff, now, 0.15);
    }
  }

  function ensureScheduler() {
    if (timer !== undefined || typeof window === "undefined") return;
    timer = window.setInterval(() => {
      if (!ctx || !filter || !state?.active || state.track === taken || ctx.state !== "running") {
        nextTime = 0;
        return;
      }
      // Keine Oszillatoren erzeugen, wenn Ton oder Musik komplett stumm/0 sind.
      if (getMuted() || getMusicMuted() || getVolume() === 0 || getMusicVolume() === 0) {
        nextTime = 0;
        return;
      }
      const p = musicTracks[state.track];
      const bpm =
        state.intensity === "rush"
          ? p.rushBpm
          : state.intensity === "calm"
            ? (p.calmBpm ?? p.bpm - 10)
            : p.bpm;
      const eighth = 30 / bpm;
      nextTime = Math.max(nextTime, ctx.currentTime + 0.05);
      while (nextTime < ctx.currentTime + 0.25) {
        scheduleStep(ctx, filter, nextTime, state);
        nextTime += eighth;
      }
    }, 75);
  }

  function stopLiveSources() {
    for (const src of live) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        // Quelle war bereits beendet.
      }
      src.disconnect();
    }
    live.clear();
  }

  return {
    unlock() {
      const audio = ensureContext();
      if (!audio) return;
      void audio.resume().catch(() => undefined);
      ensureScheduler();
      applyBusGain();
    },
    setState(next: MusicState | null) {
      const trackChanged = next?.track !== currentTrack;
      state = next;
      if (trackChanged) {
        currentTrack = next?.track;
        step = 0;
        nextTime = 0;
        if (ctx && ctx.state === "running") {
          stopLiveSources();
        }
      }
      applyBusGain();
    },
    refresh: applyBusGain,
    dispose() {
      if (timer !== undefined && typeof window !== "undefined") {
        window.clearInterval(timer);
        timer = undefined;
      }
      stopLiveSources();
      bus?.disconnect();
      filter?.disconnect();
      bus = undefined;
      filter = undefined;
      white = undefined;
      const audio = ctx;
      ctx = undefined;
      void audio?.close().catch(() => undefined);
    },
  };
}

export function unlockMusic() {
  sharedEngine?.unlock();
}

// React-Hook für App(): aktiviert Hintergrundmusik ausschließlich am Host (TV),
// pausiert automatisch bei verborgenem Tab und räumt beim Unmount sauber auf.
export function useHostMusic(view?: View) {
  const engineRef = useRef<MusicEngine | undefined>(undefined);
  const resolved = resolveMusic(view);
  const latestRef = useRef<MusicState | null>(resolved);
  latestRef.current = resolved;
  const host = view?.role === "host";

  useEffect(() => {
    if (!host) return;
    const engine = createMusicEngine();
    engineRef.current = engine;
    sharedEngine = engine;

    const gesture = () => engine.unlock();
    const visibility = () => {
      if (typeof document === "undefined") return;
      if (document.hidden) {
        engine.setState(null);
      } else {
        engine.setState(latestRef.current);
      }
    };

    window.addEventListener("pointerdown", gesture);
    window.addEventListener("keydown", gesture);
    document.addEventListener("visibilitychange", visibility);
    engine.setState(latestRef.current);

    return () => {
      window.removeEventListener("pointerdown", gesture);
      window.removeEventListener("keydown", gesture);
      document.removeEventListener("visibilitychange", visibility);
      if (sharedEngine === engine) sharedEngine = undefined;
      engineRef.current = undefined;
      engine.dispose();
    };
  }, [host]);

  useEffect(() => {
    if (typeof document !== "undefined" && document.hidden) return;
    engineRef.current?.setState(resolved);
  }, [resolved?.track, resolved?.intensity, resolved?.active]);
}
