// UNO: Auswahl nach dem Ablegen, Farbe oder Person. Liegt über der Hand, die Knöpfe darunter bleiben an ihrem Platz.
import { colorIds, effect, effectsFor, type UnoAction, type UnoView } from "../../../shared/uno.ts";
import { Avatar } from "../../Character.tsx";
import { Tap } from "../../monopoly/pad/Tap.tsx";
import { cardsText, colorStyle, seatStyle } from "../util.ts";

type Props = { game: UnoView; locked: boolean; send: (action: UnoAction) => void };

export function ChooseColor({ game: { edition, me }, locked, send }: Props) {
  return (
    <div className="un-over un-colors" role="group" aria-label={edition.labels.wild}>
      {colorIds.map((color) => (
        <Tap
          key={color}
          className="un-pick"
          style={colorStyle(edition, color)}
          disabled={locked}
          tap={() => send({ type: "color", color })}
        >
          <span>{edition.colors[color].symbol}</span>
          <strong>{edition.colors[color].name}</strong>
          <small>{cardsText(me!.hand.filter((c) => c.color === color).length)}</small>
        </Tap>
      ))}
    </div>
  );
}

export function ChooseTarget({ game, locked, send }: Props) {
  const { edition, rules, top, seats, me } = game;
  const swap = !!top && !!effect({ effects: effectsFor(edition.cards[top.card], rules) }, "swapHand");
  const targets = seats.filter((s) => me!.can.targets?.includes(s.seat));
  return (
    <div className="un-over un-targets" role="group" aria-label={swap ? edition.labels.swap : "Person wählen"}>
      <p>{swap ? "Mit wem tauschst du die Hand?" : "Wer soll ziehen?"}</p>
      <div className="un-target-grid" data-few={targets.length <= 3 || undefined}>
        {targets.map((s) => (
          <Tap
            key={s.seat}
            className="un-target"
            style={seatStyle(s.seat)}
            disabled={locked}
            tap={() => send({ type: "target", seat: s.seat })}
          >
            <Avatar id={s.character} seat={s.seat} />
            <strong>{s.name}</strong>
            <small>{s.online ? cardsText(s.handCount) : `${cardsText(s.handCount)} · offline`}</small>
          </Tap>
        ))}
      </div>
    </div>
  );
}
