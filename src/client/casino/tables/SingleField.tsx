import type { ReactNode } from "react";
import { slipSum } from "../../../shared/casino/types.ts";
import { money } from "../util.ts";
import type { PadProps } from "./index.ts";

// Setzfeld für Tische mit nur einem Feld: Tippen legt den gewählten Jeton.
export function SingleField({ spot, name, children, slip, place, blocked }: PadProps & {
  spot: string;
  name: string;
  children: ReactNode;
}) {
  const stake = slipSum(slip);
  return (
    <button
      className="cs-single"
      disabled={blocked(spot)}
      aria-label={name + (stake ? ", gesetzt " + money(stake) : "")}
      onClick={() => place(spot)}
    >
      <span className="cs-single-name">{name}</span>
      <strong>{stake ? money(stake) : "Tippen zum Setzen"}</strong>
      <span className="cs-single-hint">{children}</span>
    </button>
  );
}
