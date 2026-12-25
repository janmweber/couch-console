import { useEffect } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents } from "../shared/protocol.ts";
import {
  setMusicMuted,
  setMusicVolume,
  setMuted,
  setVolume,
  useMusicMuted,
  useMusicVolume,
  useMuted,
  useVolume,
} from "./settings.ts";

// Der Ton gehört dem Fernseher. Er meldet seine Regler, damit das Handy mit den Host-Rechten sie zeigen kann, und
// stellt sie auf dessen Wunsch um.
export function useTvSound(socket: Socket<ServerEvents, ClientEvents>, tv: boolean) {
  const volume = useVolume();
  const muted = useMuted();
  const musicVolume = useMusicVolume();
  const musicMuted = useMusicMuted();
  useEffect(() => {
    if (tv) socket.emit("sound", { volume, muted, musicVolume, musicMuted });
  }, [tv, volume, muted, musicVolume, musicMuted]);
  useEffect(() => {
    if (!tv) return;
    const apply: ServerEvents["sound"] = (levels) => {
      setVolume(levels.volume);
      setMuted(levels.muted);
      setMusicVolume(levels.musicVolume);
      setMusicMuted(levels.musicMuted);
    };
    socket.on("sound", apply);
    return () => void socket.off("sound", apply);
  }, [tv]);
}
