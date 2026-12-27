// classic-table: runder Tisch mit Bezug je `tableStyle`, profiliertem Rand, Leuchtkante in der aktiven Farbe und Hockern in
// Platzfarbe. Eigene Bilder (felt, rim, logo) und ein eigenes Modell ersetzen einzelne Teile.
import * as T from "three";
import type { TableStyle } from "../../../../shared/uno.ts";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import { contactShadows } from "../../scene/shade.ts";
import type { ThemeContext, ThemePart } from "../types.ts";
import { grain } from "./grain.ts";

const feltRadius = 2.86;
const front = 2.38; // Logo bzw. Name liegt vorn, zwischen Ring und Rand

type Tone = (f: number) => string;
const scatter = (i: number, k: number) => Math.abs(Math.sin(i * k) * 43758.5453) % 1; // fest verteilt, 0 bis 1

// Verlauf über die runde Platte, von der Mitte zum Rand
function spread(c: CanvasRenderingContext2D, stops: [number, string][]) {
  const fade = c.createRadialGradient(512, 512, 0, 512, 512, 512);
  for (const [at, color] of stops) fade.addColorStop(at, color);
  c.fillStyle = fade;
  c.fillRect(0, 0, 1024, 1024);
}

// Maserung für den Rand, in Grautönen: Die Farbe kommt aus der Palette. Oben im Bild liegt die Unterseite.
function rimWood(c: CanvasRenderingContext2D) {
  c.fillStyle = "#f3eee8";
  c.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = ["#ffffff30", "#00000012", "#ffffff18", "#0000001c"][(i * 3) % 4];
    c.fillRect(0, i * 32, 1024, 32);
    grain(c, i * 32, 32, i, i % 2 ? "#1a0b0438" : "#1a0b0422", 5, 3);
  }
}
const looks: Record<TableStyle, { top(c: CanvasRenderingContext2D, tone: Tone): void; roughness: number; metalness: number; edge: number }> = {
  felt: {
    roughness: 0.42,
    metalness: 0,
    edge: 0.035,
    top(c, tone) {
      spread(c, [[0, tone(1.4)], [0.45, tone(1.12)], [0.8, tone(0.84)], [1, tone(0.66)]]);
      // Kurze Fasern in alle Richtungen, helle über dunklen
      c.lineWidth = 1.5;
      for (const [color, from] of [["#0000001f", 1], ["#ffffff14", 9001]] as const) {
        c.strokeStyle = color;
        c.beginPath();
        for (let i = from; i < from + 6000; i++) {
          const [x, y, a] = [scatter(i, 12.9898) * 1024, scatter(i, 78.233) * 1024, scatter(i, 37.719) * Math.PI];
          c.moveTo(x, y);
          c.lineTo(x + 7 * Math.cos(a), y + 7 * Math.sin(a));
        }
        c.stroke();
      }
    },
  },
  wood: {
    roughness: 0.36,
    metalness: 0,
    edge: 0.03,
    top(c, tone) {
      const boards = 9;
      const high = 1024 / boards;
      for (let i = 0; i < boards; i++) {
        c.fillStyle = tone([1, 0.9, 1.08, 0.95][(i * 3) % 4]);
        c.fillRect(0, i * high, 1024, high + 1);
        grain(c, i * high, high, i, "#3b1d0a26", 8);
        c.fillStyle = "#3b1d0a55";
        c.fillRect(0, i * high, 1024, 3);
      }
    },
  },
  dark: {
    roughness: 0.28,
    metalness: 0.3,
    edge: 0.06,
    top(c, tone) {
      spread(c, [[0, tone(1.7)], [1, tone(0.6)]]);
      // Feines Raster aus Punkten
      c.fillStyle = "#ffffff16";
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          c.beginPath();
          c.arc(x * 32 + (y % 2) * 16, y * 32 + 16, 2.4, 0, 2 * Math.PI);
          c.fill();
        }
    },
  },
};

export function table(ctx: ThemeContext): ThemePart {
  const { kit: k, palette, own, edition, layout, seats, images, models, tableStyle } = ctx;
  const { tableHeight: high, tableRadius: wide } = layout;
  const look = looks[tableStyle];
  const root = new T.Group();

  const paintwork = new T.MeshBasicMaterial({ color: palette.accent, toneMapped: false }); // sonst verblassen die Farben unter ACES
  let foot = true;
  if (models.table) {
    root.add(models.table);
    // Eine Platte ohne Beine bekommt den Fuß des eingebauten Tischs, sonst schwebt sie.
    foot = new T.Box3().setFromObject(models.table, true).min.y > 0.1;
  } else {
    const base = new T.Color(palette.felt);
    const tone: Tone = (f) => "#" + base.clone().multiplyScalar(f).getHexString();
    const cloth =
      images.felt ??
      own(
        canvasTexture(
          paint(1024, 1024, (c) => {
            look.top(c, tone);
            spread(c, [[0.84, "#00000000"], [1, "#00000066"]]); // Schatten am Fuß des Rands
            const mark = tableStyle === "wood" ? palette.ink : palette.accent;
            c.strokeStyle = c.fillStyle = mark;
            c.globalAlpha = 0.55;
            c.lineWidth = 5;
            for (const r of tableStyle === "dark" ? [484, 470] : [484]) {
              c.beginPath();
              c.arc(512, 512, r, 0, 2 * Math.PI);
              c.stroke();
            }
            if (images.logo) return;
            c.globalAlpha = 0.9;
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = "900 58px system-ui, sans-serif";
            c.fillText(edition.name, 512, 512 + (front / feltRadius) * 512, 420);
          }),
        ),
      );
    const felt = new T.Mesh(new T.CircleGeometry(feltRadius, 72).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: cloth }));
    felt.position.y = high;
    felt.receiveShadow = true;

    const profile = [
      [feltRadius - 0.04, -0.02], [feltRadius, 0.06], [feltRadius + 0.1, 0.1], [wide - 0.08, 0.09], [wide - 0.02, 0.055],
      [wide, 0], [wide - 0.03, -0.13], [wide - 0.22, -0.2], [0.4, -0.22],
    ].map(([r, y]) => new T.Vector2(r, y));
    // Der dunkle Stil bleibt glatt lackiert.
    const bark = images.rim ?? (tableStyle === "dark" ? null : own(canvasTexture(paint(1024, 256, rimWood))));
    if (bark) {
      // Einmal rundherum wären die Pixel zu lang gezogen.
      bark.wrapS = bark.wrapT = T.RepeatWrapping;
      bark.repeat.set(images.rim ? 8 : 4, 1);
    }
    const rim = new T.Mesh(
      new T.LatheGeometry(profile, 72),
      new T.MeshStandardMaterial({
        color: images.rim ? "#ffffff" : palette.rim,
        map: bark,
        roughness: look.roughness,
        metalness: look.metalness,
        side: T.DoubleSide,
      }),
    );
    rim.position.y = high;
    rim.castShadow = rim.receiveShadow = true;
    const edge = new T.Mesh(new T.TorusGeometry(wide + 0.005, look.edge, 8, 96).rotateX(Math.PI / 2), paintwork);
    edge.position.y = high - 0.05;
    root.add(felt, rim, edge);
  }

  if (images.logo) {
    const { width, height } = images.logo.image as HTMLCanvasElement;
    const scale = Math.min(2 / width, 0.62 / height);
    const logo = new T.Mesh(
      new T.PlaneGeometry(width * scale, height * scale).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ map: images.logo, transparent: true, depthWrite: false, toneMapped: false }),
    );
    logo.position.set(0, high + 0.008, front);
    root.add(logo);
  }

  const solid = new T.Group();
  if (foot) {
    const [leg, plate] = { felt: ["#6f4128", "#5d3520"], wood: ["#5a3219", "#472613"], dark: ["#262634", "#1a1a26"] }[tableStyle];
    k.tube(solid, leg, 0, 0.55, 0, 0.5, 1, 0.38, 28);
    k.tube(solid, plate, 0, 0.08, 0, 1.3, 0.16, 0.9, 36);
  }
  // Hocker mit Kissen in Platzfarbe
  const stool = tableStyle === "dark" ? "#34344a" : "#8a5633";
  layout.seats(seats.length).forEach(({ x, z }, i) => {
    k.tube(solid, stool, x, 0.38, z, 0.38, 0.76, 0.32, 20);
    k.tube(solid, seats[i].color, x, layout.sitHeight - 0.07, z, 0.5, 0.14, 0.46, 28);
  });
  k.batch(solid).traverse((o) => (o.castShadow = o.receiveShadow = true));
  root.add(solid);
  // Kontaktschatten: weit unter der Platte, dicht am Fuß und unter jedem Hocker
  const spots = [{ x: 0, z: 0, w: 2.3 * wide }, ...layout.seats(seats.length).map(({ x, z }) => ({ x, z, w: 1.5 }))];
  if (foot) spots.push({ x: 0, z: 0, w: 3.8 });
  root.add(contactShadows(own, spots, 0.024, 0.5));

  const target = new T.Color(palette.accent);
  const white = new T.Color("#ffffff");
  return {
    root,
    update(dt, { color, flash, moving }) {
      target.set(color?.hex ?? palette.accent).lerp(white, flash * 0.5);
      paintwork.color.lerp(target, moving ? 1 - Math.exp(-dt * 10) : 1);
    },
  };
}
