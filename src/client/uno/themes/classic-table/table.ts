// classic-table: runder Tisch mit Bezug je `tableStyle`, profiliertem Rand, Leuchtkante in der aktiven Farbe und Hockern in
// Platzfarbe. Eigene Bilder (felt, rim, logo) und ein eigenes Modell ersetzen einzelne Teile.
import * as T from "three";
import type { TableStyle } from "../../../../shared/uno.ts";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import type { ThemeContext, ThemePart } from "../types.ts";

const feltRadius = 2.86;
const front = 2.38; // Logo bzw. Name liegt vorn, zwischen Ring und Rand

type Tone = (f: number) => string;
const looks: Record<TableStyle, { top(c: CanvasRenderingContext2D, tone: Tone): void; roughness: number; metalness: number; edge: number }> = {
  felt: {
    roughness: 0.5,
    metalness: 0,
    edge: 0.035,
    top(c, tone) {
      const glow = c.createRadialGradient(512, 512, 60, 512, 512, 512);
      glow.addColorStop(0, tone(1.3));
      glow.addColorStop(1, tone(0.8));
      c.fillStyle = glow;
      c.fillRect(0, 0, 1024, 1024);
      // Feine Fasern, fest verteilt
      c.fillStyle = "#ffffff0e";
      for (let i = 0; i < 5000; i++) c.fillRect((i * 397.3) % 1024, (i * i * 0.618) % 1024, 3, 1.5);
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
        // Maserung in flachen Wellen
        c.strokeStyle = "#3b1d0a22";
        c.lineWidth = 2;
        for (let g = 1; g < 6; g++) {
          c.beginPath();
          for (let x = 0; x <= 1024; x += 32) c.lineTo(x, i * high + (g / 6) * high + 4 * Math.sin(x / 90 + i * 2.1 + g * 0.7));
          c.stroke();
        }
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
      const glow = c.createRadialGradient(512, 512, 40, 512, 512, 512);
      glow.addColorStop(0, tone(1.7));
      glow.addColorStop(1, tone(0.6));
      c.fillStyle = glow;
      c.fillRect(0, 0, 1024, 1024);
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
      [feltRadius - 0.04, -0.02], [feltRadius, 0.06], [feltRadius + 0.1, 0.1], [wide - 0.08, 0.09],
      [wide, 0], [wide - 0.03, -0.13], [wide - 0.22, -0.2], [0.4, -0.22],
    ].map(([r, y]) => new T.Vector2(r, y));
    if (images.rim) {
      // Einmal rundherum wären die Pixel zu lang gezogen.
      images.rim.wrapS = images.rim.wrapT = T.RepeatWrapping;
      images.rim.repeat.set(8, 1);
    }
    const rim = new T.Mesh(
      new T.LatheGeometry(profile, 72),
      new T.MeshStandardMaterial({
        color: images.rim ? "#ffffff" : palette.rim,
        map: images.rim ?? null,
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
