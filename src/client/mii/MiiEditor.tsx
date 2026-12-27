import { useEffect, useRef, useState, type CSSProperties } from "react";
import { defaultMii, randomMii, resetTuning, sameMii, tuneMii, type MiiAccessory, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, miiAccessories, miiFeatures as features, miiPalettes as palettes,
  miiSlots, miiTabs, miiTuning, type AccessoryId, type ColorId, type FeatureId, type MiiSlot, type TuningField, type TuningPart,
} from "../../shared/miiCatalog.ts";
import { Avatar } from "../Character.tsx";
import { miiPlaces } from "./wardrobe.ts";
import "./mii.css";

type Tile<I> = { id: I; label: string };

function Tiles<I extends string>({ label, items, selected, pick }: {
  label: string;
  items: readonly Tile<I>[];
  selected: NoInfer<I>;
  pick: (id: I) => void;
}) {
  return (
    <fieldset className="mii-options">
      <legend>{label}</legend>
      <div className="mii-tiles">
        {items.map((item) => (
          <button key={item.id} type="button" aria-pressed={selected === item.id} onClick={() => pick(item.id)}>
            <span>{item.label}</span>
            {selected === item.id && <span className="mii-mark" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

// Farben als runde Felder, der Name der Auswahl steht in der Überschrift.
function Swatches<I extends string>({ label, items, selected, pick }: {
  label: string;
  items: readonly (Tile<I> & { hex: string })[];
  selected: NoInfer<I>;
  pick: (id: I) => void;
}) {
  return (
    <fieldset className="mii-options">
      <legend>{label} · <span aria-live="polite">{items.find((item) => item.id === selected)?.label}</span></legend>
      <div className="mii-swatches">
        {items.map((item) => (
          <button key={item.id} type="button" aria-label={item.label} title={item.label}
            aria-pressed={selected === item.id} onClick={() => pick(item.id)}
            style={{ "--swatch": item.hex } as CSSProperties}>
            {selected === item.id && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const fieldNames: Record<TuningField, string> = { y: "Höhe", spacing: "Abstand", scale: "Größe" };

// Feintuning in festen Schritten. Grenzen und Rundung kommen aus `tuneMii`, wie am Server.
function Tuner({ part, mii, set, fitted }: {
  part: TuningPart;
  mii: MiiConfig;
  set: (mii: MiiConfig) => void;
  fitted?: boolean; // Stück mit fester Größe
}) {
  const { label, steps } = miiTuning[part];
  const own = mii.tuning?.[part];
  const rows = (Object.entries(steps) as [TuningField, readonly [number, number]][])
    .filter(([field]) => !(fitted && field === "scale"));
  return (
    <div className="mii-options mii-tuner" role="group" aria-label={label + " anpassen"}>
      <div className="mii-tuner-head">
        <span>{label} anpassen</span>
        <button type="button" disabled={!own} aria-label={label + " zurücksetzen"}
          onClick={() => set(resetTuning(mii, part))}>Zurücksetzen</button>
      </div>
      <div className="mii-steppers">
        {rows.map(([field, [min, max]]) => {
          const value = own?.[field] ?? 0;
          const name = `${label}, ${fieldNames[field]}`;
          return (
            <div key={field} className="mii-stepper" role="group" aria-label={name}>
              <button type="button" aria-label={name + " verringern"} disabled={value <= min}
                onClick={() => set(tuneMii(mii, part, field, -1))}>−</button>
              <span>{fieldNames[field]} <output aria-live="polite">{value > 0 ? "+" + value : value < 0 ? "−" + -value : "0"}</output></span>
              <button type="button" aria-label={name + " erhöhen"} disabled={value >= max}
                onClick={() => set(tuneMii(mii, part, field, 1))}>+</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AccessoryTiles<S extends MiiSlot>({ slot, value, set }: {
  slot: S;
  value: MiiAccessory<S>;
  set: (item: MiiAccessory<S>) => void;
}) {
  const items: readonly Tile<AccessoryId<S> | "none">[] = [{ id: "none", label: "Ohne" }, ...miiAccessories[slot]];
  const item = value === "none" ? undefined : accessoryItem(slot, value.id);
  function choose(id: AccessoryId<S> | "none") {
    if (id === "none") return set("none");
    const chosen = accessoryItem(slot, id);
    if (!chosen) return;
    set({
      id: chosen.id,
      ...(chosen.color && { color: chosen.color }),
      ...(chosen.secondaryColor && { secondaryColor: chosen.secondaryColor }),
    });
  }
  function dye(key: "color" | "secondaryColor", color: ColorId<"fabric">) {
    if (value !== "none") set({ ...value, [key]: color });
  }
  return (
    <div className="mii-accessory">
      <Tiles label={miiSlots[slot].label} items={items} selected={value === "none" ? value : value.id} pick={choose} />
      {value !== "none" && item?.color && (
        <Swatches label={miiSlots[slot].label + " · Farbe"} items={palettes.fabric} selected={value.color ?? item.color} pick={(color) => dye("color", color)} />
      )}
      {value !== "none" && item?.secondaryColor && (
        <Swatches label={miiSlots[slot].label + " · Akzent"} items={palettes.fabric} selected={value.secondaryColor ?? item.secondaryColor} pick={(color) => dye("secondaryColor", color)} />
      )}
    </div>
  );
}

export function MiiEditor({ draft, onChange, onClose, slots, active, onSelect, onSave, onRemove, pending, status, storageNote, retry }: {
  draft: MiiConfig;
  onChange: (mii: MiiConfig) => void;
  onClose: () => void;
  slots: readonly MiiConfig[];
  active: number;
  onSelect: (index: number) => void;
  onSave: () => void;
  onRemove: (index: number) => void;
  pending?: boolean;
  status?: string;
  storageNote?: string;
  retry?: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<(typeof miiTabs)[number]["id"]>("head");
  const [doomed, setDoomed] = useState<number>();
  // Zählt Wechsel der ganzen Figur, damit die Vorschau kurz federt.
  const [swaps, setSwaps] = useState(0);
  // Stofffarbe von vor dem letzten Outfit mit eigener Farbe, für den Weg zurück.
  const cloth = useRef<ColorId<"fabric">>(undefined);
  const extra = draft.accessories.faceExtra;
  const stored = slots[active] && sameMii(slots[active], draft) ? active : undefined;
  useEffect(() => {
    const el = modal.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  function change<K extends keyof MiiConfig>(key: K, value: MiiConfig[K]) {
    onChange({ ...draft, [key]: value });
  }
  function outfit<K extends keyof MiiConfig["outfit"]>(key: K, value: MiiConfig["outfit"][K]) {
    change("outfit", { ...draft.outfit, [key]: value });
  }
  // Das Tanktop beginnt weiß. Wer es nur anprobiert, bekommt danach seine Stofffarbe zurück.
  function dress(id: FeatureId<"outfitStyle">) {
    const own = (style: FeatureId<"outfitStyle">) => {
      const items: readonly { id: string; color?: ColorId<"fabric"> }[] = features.outfitStyle;
      return items.find((item) => item.id === style)?.color;
    };
    const { outfitStyle: worn, outfitPrimary: color } = draft.outfit;
    if (id === worn) return;
    const next = own(id) ?? (own(worn) === color ? cloth.current : undefined) ?? color;
    cloth.current = own(id) ? color : undefined;
    change("outfit", { ...draft.outfit, outfitStyle: id, outfitPrimary: next });
  }
  function accessory<S extends MiiSlot>(slot: S, value: MiiAccessory<S>) {
    change("accessories", { ...draft.accessories, [slot]: value });
  }

  return (
    <dialog
      ref={modal}
      className="mii mii-editor"
      aria-labelledby="mii-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <div className="mii-layout">
        <div className="mii-top">
          <h1 id="mii-title">Mein Mii</h1>
          <button type="button" className="mii-done" onClick={onClose} disabled={pending}>Fertig <span aria-hidden="true">✓</span></button>
        </div>
        <div className="mii-preview">
          <div className="mii-places" role="group" aria-label="Meine Miis">
            {Array.from({ length: miiPlaces }, (_, i) => slots[i] ? (
              <button key={i} type="button" aria-label={`Mii ${i + 1}`} aria-pressed={stored === i}
                onClick={() => {
                  setDoomed(undefined);
                  setSwaps((n) => n + 1);
                  onSelect(i);
                }}>
                <Avatar id={0} mii={slots[i]} />
              </button>
            ) : (
              <button key={i} type="button" className="mii-empty" aria-label={`Als Kopie in Platz ${i + 1} speichern`}
                onClick={onSave}>+</button>
            ))}
          </div>
          <div className="mii-stage" key={swaps}>
            <Avatar id={0} mii={draft} full />
          </div>
          <div className="mii-preview-actions">
            <button type="button" className="mii-random" onClick={() => {
              setSwaps((n) => n + 1);
              onChange(randomMii());
            }}>Zufall <span aria-hidden="true">⤨</span></button>
            <button type="button" onClick={() => onChange(defaultMii)}>Zurücksetzen</button>
            <button type="button" disabled={stored === undefined} onClick={() => setDoomed(stored)}>Löschen</button>
          </div>
          {doomed !== undefined && (
            <div className="mii-confirm" role="alertdialog" aria-label={`Mii ${doomed + 1} löschen?`}>
              <p>Mii {doomed + 1} löschen?</p>
              <button type="button" className="mii-delete" onClick={() => {
                setDoomed(undefined);
                onRemove(doomed);
              }}>Löschen</button>
              <button type="button" autoFocus onClick={() => setDoomed(undefined)}>Behalten</button>
            </div>
          )}
        </div>
        <div className="mii-edit">
          <nav className="mii-tabs" aria-label="Kategorien">
            {miiTabs.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => {
                setTab(id);
                if (panel.current) panel.current.scrollTop = 0;
              }}>{label}</button>
            ))}
          </nav>
          <div className="mii-fields" ref={panel}>
            {tab === "head" && (
              <>
                <Swatches label="Hautton" items={palettes.skin} selected={draft.skin} pick={(id) => change("skin", id)} />
                <Tiles label="Kopfform" items={features.headShape} selected={draft.headShape} pick={(id) => change("headShape", id)} />
                <Tiles label="Körperbau" items={features.bodyBuild} selected={draft.bodyBuild} pick={(id) => change("bodyBuild", id)} />
              </>
            )}
            {tab === "face" && (
              <>
                <Tiles label="Augenform" items={features.eyeStyle} selected={draft.eyes.style} pick={(style) => change("eyes", { ...draft.eyes, style })} />
                <Swatches label="Augenfarbe" items={palettes.eyes} selected={draft.eyes.color} pick={(color) => change("eyes", { ...draft.eyes, color })} />
                <Tuner part="eyes" mii={draft} set={onChange} />
                <Tiles label="Augenbrauen" items={features.brows} selected={draft.brows} pick={(id) => change("brows", id)} />
                <Tuner part="brows" mii={draft} set={onChange} />
                <Tiles label="Nase" items={features.nose} selected={draft.nose} pick={(id) => change("nose", id)} />
                <Tuner part="nose" mii={draft} set={onChange} />
                <Tiles label="Mund" items={features.mouth} selected={draft.mouth} pick={(id) => change("mouth", id)} />
                <Tuner part="mouth" mii={draft} set={onChange} />
                <Tiles label="Bart" items={features.facialHair} selected={draft.facialHair} pick={(id) => change("facialHair", id)} />
                <fieldset className="mii-options">
                  <legend>Details</legend>
                  <div className="mii-tiles">
                    <button type="button" aria-pressed={draft.blush} onClick={() => change("blush", !draft.blush)}>Rote Wangen</button>
                    <button type="button" aria-pressed={draft.freckles} onClick={() => change("freckles", !draft.freckles)}>Sommersprossen</button>
                  </div>
                </fieldset>
              </>
            )}
            {tab === "hair" && (
              <>
                <Tiles label="Frisur" items={features.hairStyle} selected={draft.hairStyle} pick={(id) => change("hairStyle", id)} />
                <Swatches label="Haarfarbe" items={palettes.hair} selected={draft.hairColor} pick={(id) => change("hairColor", id)} />
                <fieldset className="mii-options"><legend>Extras</legend><div className="mii-tiles">
                  <button type="button" aria-pressed={!!draft.streaks} disabled={draft.hairStyle === "bald"}
                    onClick={() => change("streaks", !draft.streaks || undefined)}>
                    Blonde Strähnen{draft.streaks && <span className="mii-mark" aria-hidden="true">✓</span>}
                  </button>
                </div></fieldset>
              </>
            )}
            {tab === "clothes" && (
              <>
                <Tiles label="Outfit" items={features.outfitStyle} selected={draft.outfit.outfitStyle} pick={dress} />
                <Swatches label="Stoff" items={palettes.fabric} selected={draft.outfit.outfitPrimary} pick={(id) => outfit("outfitPrimary", id)} />
                <Swatches label="Akzent und Muster" items={palettes.fabric} selected={draft.outfit.outfitSecondary} pick={(id) => outfit("outfitSecondary", id)} />
                <Tiles label="Brustmotiv" items={features.chestPattern} selected={draft.outfit.chestPattern ?? defaultMii.outfit.chestPattern} pick={(id) => outfit("chestPattern", id)} />
                <Swatches label="Hose" items={palettes.fabric} selected={draft.outfit.pantsColor} pick={(id) => outfit("pantsColor", id)} />
                <Swatches label="Schuhe" items={palettes.fabric} selected={draft.outfit.shoeColor} pick={(id) => outfit("shoeColor", id)} />
              </>
            )}
            {tab === "accessories" && (
              <>
                <AccessoryTiles slot="hat" value={draft.accessories.hat} set={(item) => accessory("hat", item)} />
                <AccessoryTiles slot="eyewear" value={draft.accessories.eyewear} set={(item) => accessory("eyewear", item)} />
                {draft.accessories.eyewear !== "none" && <Tuner part="eyewear" mii={draft} set={onChange} />}
                <AccessoryTiles slot="neck" value={draft.accessories.neck} set={(item) => accessory("neck", item)} />
                <AccessoryTiles slot="back" value={draft.accessories.back} set={(item) => accessory("back", item)} />
                <AccessoryTiles slot="faceExtra" value={draft.accessories.faceExtra} set={(item) => accessory("faceExtra", item)} />
                {extra !== "none" && (
                  <Tuner part="faceExtra" mii={draft} set={onChange} fitted={accessoryItem("faceExtra", extra.id)?.fitted} />
                )}
                <AccessoryTiles slot="hand" value={draft.accessories.hand} set={(item) => accessory("hand", item)} />
                <AccessoryTiles slot="belt" value={draft.accessories.belt} set={(item) => accessory("belt", item)} />
              </>
            )}
          </div>
        </div>
        <div className="mii-footer" role="status">
          {status && <span>{status}</span>}
          {stored === undefined && slots.length === miiPlaces && <span>Alle drei Plätze sind belegt, diese Figur wird nicht gespeichert.</span>}
          {storageNote && <span>{storageNote}</span>}
          {retry && <button type="button" onClick={retry}>Erneut senden</button>}
        </div>
      </div>
    </dialog>
  );
}
