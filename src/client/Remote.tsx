import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Desk, DeskButton, Remote, SoundLevels } from "../shared/protocol.ts";
import { Crown, GamePicker, Roster, type Order } from "./HostPanel.tsx";
import "./remote.css";

// Das Handy mit den Host-Rechten: Spielauswahl in der Lobby, im Spiel eine Leiste über dem Controller. Was die Leiste
// anbietet, stellt der Server je Spiel zusammen (server/desk.ts).

export function RemoteLobby({
  remote,
  seat,
  available,
  order,
}: {
  remote: Remote;
  seat: number;
  available: boolean;
  order: Order;
}) {
  return (
    <section className="list remote-lobby">
      <h2>
        Du bist Host <span>{remote.players.length} / 8</span>
      </h2>
      {!remote.tv && <NoTv />}
      <Roster players={remote.players} botPace={remote.botPace} available={available} order={order} me={seat} />
      <GamePicker
        players={remote.players}
        available={available}
        launch={(game) => order("start", null, game.kind)}
      />
      <Sound remote={remote} available={available} order={order} />
    </section>
  );
}

function NoTv() {
  return (
    <p className="remote-note" role="status">
      Der Fernseher ist gerade nicht verbunden.
    </p>
  );
}

export function RemoteBar({
  remote,
  desk,
  available,
  order,
}: {
  remote: Remote;
  desk: Desk;
  available: boolean;
  order: Order;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [asking, ask] = useState<string>(); // Beschriftung des Knopfs, der gerade nachfragt
  const { main, more, leave, groups, problem } = desk;
  const waiting = !!desk.open;
  // Wartet das Spiel auf eine Auswahl, liegt sie gleich offen da. Geht es los, macht sie dem Controller Platz.
  useEffect(() => {
    if (waiting) dialog.current?.showModal();
    else dialog.current?.close();
  }, [waiting]);

  const press = (button: DeskButton) => {
    ask(undefined);
    order(...button.order);
  };
  const over = !waiting && !leave.ask;
  // Was nicht rückgängig zu machen ist, fragt an Ort und Stelle nach.
  const row = (button: DeskButton, className: string) =>
    button.ask && asking === button.label ? (
      <div key={button.label} className="remote-ask" role="alertdialog" aria-label={button.ask}>
        <p>{button.ask}</p>
        <button type="button" autoFocus onClick={() => ask(undefined)}>
          Nein
        </button>
        <button type="button" className="remote-danger" disabled={!available} onClick={() => press(button)}>
          Ja
        </button>
      </div>
    ) : (
      <button
        key={button.label}
        type="button"
        className={className}
        aria-pressed={button.on}
        disabled={!available || button.off}
        onClick={() => (button.ask ? ask(button.label) : press(button))}
      >
        {button.label}
      </button>
    );

  return createPortal(
    <>
      <div className="remote-bar">
        <button
          type="button"
          className="remote-open"
          aria-haspopup="dialog"
          aria-label="Host-Steuerung"
          onClick={() => dialog.current?.showModal()}
        >
          <Crown />
          {!over && "Steuerung"}
        </button>
        {over && (
          <button type="button" className="remote-step" disabled={!available} onClick={() => press(leave)}>
            Spielauswahl
          </button>
        )}
        {main && (
          <button
            type="button"
            className="remote-step remote-main"
            disabled={!available || main.off}
            onClick={() => press(main)}
          >
            {main.label}
          </button>
        )}
      </div>
      <dialog
        className="remote-sheet"
        ref={dialog}
        aria-labelledby="remote-title"
        onClose={() => ask(undefined)}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="remote-head">
          <h2 id="remote-title">{desk.title}</h2>
          <button type="button" className="remote-close" aria-label="Schließen" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        <div className="remote-body">
          {!remote.tv && <NoTv />}
          {groups.map((group) => (
            <div key={group.title} className="remote-group" role="group" aria-label={group.title}>
              <h3>{group.title}</h3>
              <div className={group.options.some((o) => o.note) ? "remote-tiles" : "remote-chips"}>
                {group.options.map((option, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={option.on}
                    disabled={!available || option.off}
                    onClick={() => press(option)}
                  >
                    {option.label}
                    {option.note && <small>{option.note}</small>}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {more.length > 0 && <div className="remote-more">{more.map((button) => row(button, ""))}</div>}
          <Sound remote={remote} available={available} order={order} />
          <div className="remote-more">{row(leave, leave.ask ? "remote-danger" : "")}</div>
        </div>
        {(main || problem) && (
          <div className="remote-foot">
            {problem && <p role="status">{problem}</p>}
            {main && (
              <button
                type="button"
                className="remote-main"
                disabled={!available || main.off}
                onClick={() => press(main)}
              >
                {main.label}
              </button>
            )}
          </div>
        )}
      </dialog>
    </>,
    document.body,
  );
}

const step = 0.1;

// Regler des Fernsehers. Die Anzeige folgt dem, was er zurückmeldet.
function Sound({ remote, available, order }: { remote: Remote; available: boolean; order: Order }) {
  const { sound, tv } = remote;
  if (!sound) return null;
  const off = !available || !tv;
  const send = (patch: Partial<SoundLevels>) => order("sound", { ...sound, ...patch });
  const line = (name: string, level: "volume" | "musicVolume", mute: "muted" | "musicMuted") => {
    const value = sound[level];
    const move = (by: number) =>
      send({ [level]: Math.min(1, Math.max(0, Math.round((value + by) * 20) / 20)), [mute]: false });
    return (
      <div className="remote-level" role="group" aria-label={name}>
        <button type="button" aria-pressed={!sound[mute]} disabled={off} onClick={() => send({ [mute]: !sound[mute] })}>
          {name} {sound[mute] ? "aus" : "an"}
        </button>
        <button type="button" aria-label={name + " leiser"} disabled={off || value <= 0} onClick={() => move(-step)}>
          −
        </button>
        <span aria-live="polite">{Math.round(value * 100)} %</span>
        <button type="button" aria-label={name + " lauter"} disabled={off || value >= 1} onClick={() => move(step)}>
          +
        </button>
      </div>
    );
  };
  return (
    <div className="remote-group remote-sound">
      <h3>Ton am Fernseher</h3>
      {line("Ton", "volume", "muted")}
      {line("Musik", "musicVolume", "musicMuted")}
    </div>
  );
}
