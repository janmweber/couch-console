import { useEffect, useRef, useState, type CSSProperties } from "react";
import { defaultMii, randomMii, type MiiAccessory, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, miiAccessories, miiFeatures as features, miiPalettes as palettes,
  miiSlots, miiTabs, type AccessoryId, type ColorId, type MiiSlot,
} from "../../shared/miiCatalog.ts";
import { Avatar } from "../Character.tsx";
import "./mii.css";

type Tile<I> = { id: I; label: string; hex?: string };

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
            {item.hex && <span className="mii-swatch" style={{ "--swatch": item.hex } as CSSProperties} aria-hidden="true" />}
            <span>{item.label}</span>
            {selected === item.id && <span className="mii-mark" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </fieldset>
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
        <Tiles label={miiSlots[slot].label + " · Farbe"} items={palettes.fabric} selected={value.color ?? item.color} pick={(color) => dye("color", color)} />
      )}
      {value !== "none" && item?.secondaryColor && (
        <Tiles label={miiSlots[slot].label + " · Akzent"} items={palettes.fabric} selected={value.secondaryColor ?? item.secondaryColor} pick={(color) => dye("secondaryColor", color)} />
      )}
    </div>
  );
}

export function MiiEditor({ draft, onChange, onClose, pending, status, storageNote, retry }: {
  draft: MiiConfig;
  onChange: (mii: MiiConfig) => void;
  onClose: () => void;
  pending?: boolean;
  status?: string;
  storageNote?: string;
  retry?: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<(typeof miiTabs)[number]["id"]>("head");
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
          <Avatar id={0} mii={draft} full />
          <div className="mii-preview-actions">
            <button type="button" onClick={() => onChange(randomMii())}>Zufall <span aria-hidden="true">⤨</span></button>
            <button type="button" onClick={() => onChange(defaultMii)}>Zurücksetzen</button>
          </div>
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
                <Tiles label="Hautton" items={palettes.skin} selected={draft.skin} pick={(id) => change("skin", id)} />
                <Tiles label="Kopfform" items={features.headShape} selected={draft.headShape} pick={(id) => change("headShape", id)} />
                <Tiles label="Körperbau" items={features.bodyBuild} selected={draft.bodyBuild} pick={(id) => change("bodyBuild", id)} />
              </>
            )}
            {tab === "face" && (
              <>
                <Tiles label="Augenform" items={features.eyeStyle} selected={draft.eyes.style} pick={(style) => change("eyes", { ...draft.eyes, style })} />
                <Tiles label="Augenfarbe" items={palettes.eyes} selected={draft.eyes.color} pick={(color) => change("eyes", { ...draft.eyes, color })} />
                <Tiles label="Augenbrauen" items={features.brows} selected={draft.brows} pick={(id) => change("brows", id)} />
                <Tiles label="Nase" items={features.nose} selected={draft.nose} pick={(id) => change("nose", id)} />
                <Tiles label="Mund" items={features.mouth} selected={draft.mouth} pick={(id) => change("mouth", id)} />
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
                <Tiles label="Haarfarbe" items={palettes.hair} selected={draft.hairColor} pick={(id) => change("hairColor", id)} />
              </>
            )}
            {tab === "clothes" && (
              <>
                <Tiles label="Outfit" items={features.outfitStyle} selected={draft.outfit.outfitStyle} pick={(id) => outfit("outfitStyle", id)} />
                <Tiles label="Stoff" items={palettes.fabric} selected={draft.outfit.outfitPrimary} pick={(id) => outfit("outfitPrimary", id)} />
                <Tiles label="Akzent und Muster" items={palettes.fabric} selected={draft.outfit.outfitSecondary} pick={(id) => outfit("outfitSecondary", id)} />
                <Tiles label="Brustmotiv" items={features.chestPattern} selected={draft.outfit.chestPattern ?? defaultMii.outfit.chestPattern} pick={(id) => outfit("chestPattern", id)} />
                <Tiles label="Hose" items={palettes.fabric} selected={draft.outfit.pantsColor} pick={(id) => outfit("pantsColor", id)} />
                <Tiles label="Schuhe" items={palettes.fabric} selected={draft.outfit.shoeColor} pick={(id) => outfit("shoeColor", id)} />
              </>
            )}
            {tab === "accessories" && (
              <>
                <AccessoryTiles slot="hat" value={draft.accessories.hat} set={(item) => accessory("hat", item)} />
                <AccessoryTiles slot="eyewear" value={draft.accessories.eyewear} set={(item) => accessory("eyewear", item)} />
                <AccessoryTiles slot="neck" value={draft.accessories.neck} set={(item) => accessory("neck", item)} />
                <AccessoryTiles slot="back" value={draft.accessories.back} set={(item) => accessory("back", item)} />
                <AccessoryTiles slot="faceExtra" value={draft.accessories.faceExtra} set={(item) => accessory("faceExtra", item)} />
              </>
            )}
          </div>
        </div>
        <div className="mii-footer" role="status">
          {status && <span>{status}</span>}
          {storageNote && <span>{storageNote}</span>}
          {retry && <button type="button" onClick={retry}>Erneut senden</button>}
        </div>
      </div>
    </dialog>
  );
}
