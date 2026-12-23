import type { TableKind } from "../../shared/casino/types.ts";
import { tables } from "./tables/index.ts";

export function Lounge({ online, open }: { online: boolean; open: (kind: TableKind) => void }) {
  return (
    <div className="cs-tables">
      {(Object.keys(tables) as TableKind[]).map((kind) => (
        <div key={kind} className="cs-panel cs-card">
          <h2>{tables[kind].title}</h2>
          <p>{tables[kind].rule}</p>
          <button className="cs-go" disabled={!online} onClick={() => open(kind)}>
            Hier spielen
          </button>
        </div>
      ))}
    </div>
  );
}
