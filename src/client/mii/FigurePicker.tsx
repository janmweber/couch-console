import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { defaultMii, sameMii, type MiiConfig } from "../../shared/mii.ts";
import type { AvatarReply, ClientEvents, Player, ServerEvents } from "../../shared/protocol.ts";
import { Avatar, Picker } from "../Character.tsx";
import { MiiEditor } from "./MiiEditor.tsx";
import type { Wardrobe } from "./wardrobe.ts";

type Connection = Socket<ServerEvents, ClientEvents>;
type Selection = number | MiiConfig;
type UpdateStatus = { text?: string; pending?: boolean; failed?: Selection };
type Queue = {
  connection?: string;
  next?: Selection;
  waiting?: boolean;
  timer?: ReturnType<typeof setTimeout>;
  waitUntil: number;
};

function useLiveFigure(socket: Connection, available: boolean) {
  const queue = useRef<Queue>({ waitUntil: 0 });
  const [status, setStatus] = useState<UpdateStatus>({});

  useEffect(() => {
    function discard() {
      clearTimeout(queue.current.timer);
      queue.current = { waitUntil: 0 };
    }
    function onDisconnect() {
      discard();
      setStatus({});
    }
    if (!available) {
      onDisconnect();
      return;
    }
    socket.on("disconnect", onDisconnect);
    socket.on("kicked", onDisconnect);
    return () => {
      socket.off("disconnect", onDisconnect);
      socket.off("kicked", onDisconnect);
      discard();
    };
  }, [socket, available]);

  function send(selection: Selection) {
    if (!available || !socket.connected) return;
    const state = queue.current;
    state.connection = socket.id;
    state.next = selection;
    setStatus({ text: "Senden …", pending: true });
    drain(state);
  }

  function drain(state: Queue) {
    if (queue.current !== state || !socket.connected || socket.id !== state.connection) return;
    if (state.waiting || state.next === undefined) return;
    clearTimeout(state.timer);
    const delay = state.waitUntil - performance.now();
    if (delay > 0) {
      state.timer = setTimeout(() => drain(state), delay);
      return;
    }

    const selection = state.next;
    state.next = undefined;
    state.waiting = true;
    state.waitUntil = performance.now() + 200;
    function ack(first: Error | AvatarReply | null, result?: AvatarReply) {
      if (queue.current !== state || !socket.connected || socket.id !== state.connection) return;
      const response = result ?? (first && !(first instanceof Error) ? first : undefined);
      state.waiting = false;
      if (response && "error" in response && response.retryAfterMs !== undefined) {
        state.next ??= selection;
        state.waitUntil = Math.max(state.waitUntil, performance.now() + response.retryAfterMs);
      }
      if (state.next !== undefined) {
        drain(state);
      } else if (response && "ok" in response) {
        setStatus({ text: "Übernommen" });
      } else {
        setStatus({
          text: response?.error ?? "Die Lobby hat die Änderung noch nicht bestätigt.",
          failed: selection,
        });
      }
    }

    const transport = socket.timeout(4000);
    if (typeof selection === "number") transport.emit("character", selection, ack);
    else transport.emit("mii", selection, ack);
  }

  return { ...status, send };
}

function FigureModes({ mii, animal, disabled, open, animals }: {
  mii?: MiiConfig;
  animal?: number;
  disabled: boolean;
  open: () => void;
  animals: () => void;
}) {
  return (
    <div className="mii mii-modes" role="group" aria-label="Deine Figur">
      <button type="button" disabled={disabled} aria-pressed={!mii} onClick={animals}>Tiere</button>
      <button type="button" disabled={disabled} aria-haspopup="dialog" aria-pressed={!!mii} onClick={open}>
        {mii && <Avatar id={animal ?? 0} mii={mii} />}
        Mein Mii <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}

export function JoinFigurePicker({ wardrobe, busy }: { wardrobe: Wardrobe; busy: boolean }) {
  const [editor, showEditor] = useState(false);
  const picked = wardrobe.mode === "mii" ? wardrobe.mii : undefined;
  return (
    <>
      <FigureModes
        mii={picked}
        animal={wardrobe.animal}
        disabled={busy}
        open={() => {
          wardrobe.wear(wardrobe.mii ?? defaultMii);
          showEditor(true);
        }}
        animals={() => wardrobe.keepAnimal(wardrobe.animal)}
      />
      {!picked && <Picker id={wardrobe.animal} choose={wardrobe.keepAnimal} />}
      {!editor && wardrobe.storageNote && <p className="mii mii-note">{wardrobe.storageNote}</p>}
      {editor && (
        <MiiEditor
          draft={wardrobe.mii ?? defaultMii}
          onChange={(next) => wardrobe.edit(wardrobe.mii ?? defaultMii, next)}
          onClose={() => showEditor(false)}
          slots={wardrobe.slots}
          active={wardrobe.active}
          onSelect={wardrobe.select}
          onSave={() => wardrobe.append(wardrobe.mii ?? defaultMii)}
          onRemove={(index) => {
            if (!wardrobe.remove(index)) showEditor(false);
          }}
          storageNote={wardrobe.storageNote}
        />
      )}
    </>
  );
}

export function LobbyFigurePicker({ player, wardrobe, socket, available }: {
  player: Player;
  wardrobe: Wardrobe;
  socket: Connection;
  available: boolean;
}) {
  const [draft, setDraft] = useState<MiiConfig>();
  const live = useLiveFigure(socket, available);
  useEffect(() => {
    if (!available) setDraft(undefined);
  }, [available]);

  const saved = wardrobe.mii;
  const differs = saved && player.mii && !sameMii(saved, player.mii);
  const failed = live.failed;
  const retry = failed !== undefined && available ? () => live.send(failed) : undefined;
  function show(mii: MiiConfig) {
    setDraft(mii);
    live.send(mii);
  }
  function chooseAnimal(id: number) {
    wardrobe.keepAnimal(id);
    live.send(id);
  }

  return (
    <>
      <FigureModes
        mii={player.mii}
        animal={player.character}
        disabled={!available}
        open={() => {
          if (player.mii) {
            wardrobe.adopt(player.mii);
            setDraft(player.mii);
          } else {
            wardrobe.wear(saved ?? defaultMii);
            show(saved ?? defaultMii);
          }
        }}
        animals={() => chooseAnimal(player.character)}
      />
      {!player.mii && <Picker id={player.character} choose={(id) => { if (available) chooseAnimal(id); }} />}
      {differs && !draft && (
        <button className="mii mii-load-local" type="button" disabled={!available || live.pending} onClick={() => {
          wardrobe.wear(saved);
          live.send(saved);
        }}>Lokalen Mii übernehmen</button>
      )}
      {!draft && (live.text || wardrobe.storageNote) && (
        <div className="mii mii-note" role="status">
          {live.text} {wardrobe.storageNote}
          {retry && <button type="button" onClick={retry}>Erneut senden</button>}
        </div>
      )}
      {draft && available && (
        <MiiEditor
          draft={draft}
          onChange={(next) => {
            wardrobe.edit(draft, next);
            show(next);
          }}
          onClose={() => setDraft(undefined)}
          slots={wardrobe.slots}
          active={wardrobe.active}
          onSelect={(index) => {
            const mii = wardrobe.slots[index];
            if (!mii) return;
            wardrobe.select(index);
            show(mii);
          }}
          onSave={() => wardrobe.append(draft)}
          onRemove={(index) => {
            const worn = wardrobe.slots[wardrobe.active];
            const wasWorn = index === wardrobe.active && !!worn && sameMii(worn, draft);
            const next = wardrobe.remove(index);
            if (!next) {
              // Der letzte Mii ist weg: zurück zum Tier.
              setDraft(undefined);
              chooseAnimal(player.character);
            } else if (wasWorn) show(next);
          }}
          pending={live.pending}
          status={live.text}
          storageNote={wardrobe.storageNote}
          retry={typeof failed === "object" ? retry : undefined}
        />
      )}
    </>
  );
}
