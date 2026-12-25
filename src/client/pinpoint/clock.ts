// Serveruhr am Client (Spec 3.1). Es zählt die Antwort mit der kürzesten Laufzeit, sie ist am genauesten.
import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents } from "../../shared/protocol.ts";

const everyMs = 400;
const keep = 10;

export function createClock() {
  let samples: { trip: number; offset: number }[] = [];
  let offset: number | undefined;
  let seeded: number | undefined;
  return {
    // Serverzeit; ohne Abgleich und ohne Ansicht unbekannt.
    now: () => (offset === undefined ? undefined : performance.now() + offset),
    // Serverzeit eines Ereignisses. Nur mit echtem Abgleich, sonst zählt der Eingang am Server.
    of(event: { timeStamp: number }) {
      if (!samples.length) return undefined;
      return stampOf(event) + offset!;
    },
    add(sent: number, server: number) {
      const received = performance.now();
      const trip = received - sent;
      samples = [...samples, { trip, offset: server + trip / 2 - received }].slice(-keep);
      offset = samples.reduce((a, b) => (b.trip < a.trip ? b : a)).offset;
    },
    // Grobe Uhr aus einer Ansicht, bis die erste Antwort da ist. Jede Ansicht zählt nur einmal, sonst stünde die Uhr bei
    // jedem erneuten Rendern.
    seed(server: number) {
      if (samples.length || server === seeded) return;
      seeded = server;
      offset = server - performance.now();
    },
    // Nach einer Trennung oder Standby kann die lokale Uhr gestanden haben.
    reset() {
      samples = [];
    },
  };
}
export type Clock = ReturnType<typeof createClock>;

// Zeitpunkt der Berührung selbst, nicht der Verarbeitung.
export function stampOf({ timeStamp }: { timeStamp: number }) {
  const now = performance.now();
  return timeStamp > now - 1000 && timeStamp <= now ? timeStamp : now;
}

export function useClock(
  socket: Socket<ServerEvents, ClientEvents>,
  id: string,
  online: boolean,
  busy: boolean,
  event: "pinpointSync" | "stopwatchSync" = "pinpointSync", // auch die Blinde Stoppuhr misst mit dieser Uhr
): Clock {
  const [clock] = useState(createClock);
  const before = useRef(online);
  useEffect(() => {
    if (online && !before.current) clock.reset();
    before.current = online;
    if (!online) return;
    let live = true;
    const ask = () => {
      const sent = performance.now();
      socket.emit(event, id, (server) => {
        if (live && typeof server === "number") clock.add(sent, server);
      });
    };
    ask();
    const timer = busy ? setInterval(ask, everyMs) : undefined;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [clock, socket, id, online, busy, event]);
  return clock;
}
