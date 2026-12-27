// UNO: Maße des Tischs, ohne `three` (Spec 5.1). Die Kamera steht bei +z und schaut schräg nach unten.
export type Anchor = { x: number; y: number; z: number; yaw: number };

export const tableHeight = 1.18;
export const tableRadius = 3.2;
export const seatRadius = 4.1;
export const sitHeight = 0.88; // Oberkante der Hocker, darauf stehen eigene Modelle und Aufsteller
export const ring = { inner: 1.58, outer: 1.92 };
export const card = { w: 0.9, h: 1.35, r: 0.1 };
export const fanScale = 0.36; // eine Handkarte ist gut halb so breit wie der Oberkörper
export const fanMost = 12; // mehr Karten zeigt ein Fächer nicht, die genaue Zahl steht im HUD

export const pile: Anchor = { x: -0.62, y: tableHeight + 0.01, z: 0, yaw: 0 };
export const discard: Anchor = { x: 0.62, y: tableHeight + 0.01, z: 0, yaw: 0 };

const deg = Math.PI / 180;
export const cameraElevation = 48 * deg; // Schilder und Schrift im Raum neigen sich um genau diesen Winkel zurück

// Winkel der Plätze: 0 ist hinten, negativ links. Vorn bleibt eine Lücke, damit niemand den Tisch verdeckt.
export function angles(count: number): number[] {
  const step = count < 2 ? 0 : Math.min(290 / (count - 1), 360 / count) * deg;
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step);
}

export const around = (angle: number, radius: number) => ({ x: Math.sin(angle) * radius, z: -Math.cos(angle) * radius });

// Figuren schauen zur Mitte, die vordersten drehen sich halb zur Kamera.
export const seats = (count: number): Anchor[] =>
  angles(count).map((angle) => ({ ...around(angle, seatRadius), y: 0, yaw: Math.max(-80 * deg, Math.min(80 * deg, -angle)) }));

// Mitte des Handfächers in Figurenmaß: vor der Brust, unter dem Kinn und noch hinter der Tischkante.
export const hold = { y: 1.58, z: 0.64 };
const fanYaw = 0.85; // Fächer an den Seiten drehen sich etwas zur Kamera, sonst sähe man nur ihre Kante

// Handfächer vor der Figur, in ihrer Blickrichtung
export const fan = ({ x, y, z, yaw }: Anchor): Anchor => ({
  x: x + Math.sin(yaw) * hold.z,
  y: y + hold.y,
  z: z + Math.cos(yaw) * hold.z,
  yaw: yaw * fanYaw,
});

// Über dem Kopf der Figur, deren Fächer hier steht. Hinten bleibt der Punkt so unter der Statuszeile des HUD.
export const crown = ({ x, z, yaw }: Anchor) => ({
  x: x - Math.sin(yaw / fanYaw) * hold.z,
  y: 2.6,
  z: z - Math.cos(yaw / fanYaw) * hold.z + 0.45,
});
