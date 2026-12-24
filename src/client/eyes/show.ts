// Augen auf!: was die Bühne gerade zeigt. 3D-Bühne und 2D-Ersatz lesen es auf dieselbe Weise.
import type { EyesOption, EyesPlan, EyesTarget } from "../../shared/eyes.ts";

export type Show = {
  key: string; // gleicher Schlüssel, gleicher Inhalt
  plan: EyesPlan;
  after?: EyesPlan; // Szene B, nur in der Auflösung eines Vergleichs
  target?: EyesTarget; // nur in der Auflösung
  answer?: EyesOption; // richtige Antwort, nur in der Auflösung
  elapsed(): number;
  hidden(): boolean; // Vorhang ganz zu
};
export type Read = () => Show | undefined;
// Zeichnet auf `canvas`, setzt Markierungen in `layer`, meldet fertige Inhalte über `built` und räumt am Ende auf.
export type MountShow = (canvas: HTMLCanvasElement, layer: HTMLElement, read: Read, built: (key: string) => void) => () => void;

// Was im nächsten Bild zu zeichnen ist, oder nichts, solange der Vorhang zu ist. `fresh`: Der Inhalt muss neu gebaut werden.
export function follow(read: Read) {
  let current: Show | undefined;
  let last = 0; // zuletzt gezeigte Zeit
  return (): { show: Show; fresh: boolean; elapsed: number } | undefined => {
    const next = read();
    if (!next) return;
    const turn = next.key !== current?.key;
    // Solange sich der Vorhang noch schließt, bleibt das alte Bild stehen. Sonst sähe man die neue Szene schon jetzt.
    const closing = turn && !!current && !next.hidden();
    const fresh = turn && !closing;
    const show = closing ? current! : next;
    current = show;
    if (!fresh && !closing && show.hidden()) return;
    if (!closing) last = show.elapsed();
    return { show, fresh, elapsed: last };
  };
}
