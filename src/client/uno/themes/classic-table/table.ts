// classic-table: runder Tisch mit Filz, profiliertem Rand, Leuchtkante in der aktiven Farbe und Hockern in Platzfarbe.
import * as T from "three";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import type { ThemeContext, ThemePart } from "../types.ts";

const feltRadius = 2.86;

export function table(ctx: ThemeContext): ThemePart {
  const { kit: k, palette, own, edition, layout, seats } = ctx;
  const { tableHeight: high, tableRadius: wide } = layout;
  const root = new T.Group();

  const base = new T.Color(palette.felt);
  const tone = (f: number) => "#" + base.clone().multiplyScalar(f).getHexString();
  const cloth = own(
    canvasTexture(
      paint(1024, 1024, (c) => {
        const glow = c.createRadialGradient(512, 512, 60, 512, 512, 512);
        glow.addColorStop(0, tone(1.3));
        glow.addColorStop(1, tone(0.8));
        c.fillStyle = glow;
        c.fillRect(0, 0, 1024, 1024);
        // Feine Fasern, fest verteilt
        c.fillStyle = "#ffffff0e";
        for (let i = 0; i < 5000; i++) c.fillRect((i * 397.3) % 1024, (i * i * 0.618) % 1024, 3, 1.5);
        c.strokeStyle = palette.accent;
        c.globalAlpha = 0.55;
        c.lineWidth = 5;
        c.beginPath();
        c.arc(512, 512, 484, 0, 2 * Math.PI);
        c.stroke();
        // Name der Edition vorn, zwischen Ring und Rand
        c.globalAlpha = 0.9;
        c.fillStyle = palette.accent;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "900 58px system-ui, sans-serif";
        c.fillText(edition.name, 512, 512 + (2.36 / feltRadius) * 512, 420);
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
  const rim = new T.Mesh(
    new T.LatheGeometry(profile, 72),
    new T.MeshStandardMaterial({ color: palette.rim, roughness: 0.5, side: T.DoubleSide }),
  );
  rim.position.y = high;
  rim.castShadow = rim.receiveShadow = true;

  // Ohne `toneMapped: false` verblassen die vier Farben unter ACES.
  const paintwork = new T.MeshBasicMaterial({ color: palette.accent, toneMapped: false });
  const edge = new T.Mesh(new T.TorusGeometry(wide + 0.005, 0.035, 8, 96).rotateX(Math.PI / 2), paintwork);
  edge.position.y = high - 0.05;
  root.add(felt, rim, edge);

  const solid = new T.Group();
  k.tube(solid, "#6f4128", 0, 0.55, 0, 0.5, 1, 0.38, 28);
  k.tube(solid, "#5d3520", 0, 0.08, 0, 1.3, 0.16, 0.9, 36);
  // Hocker mit Kissen in Platzfarbe
  layout.seats(seats.length).forEach(({ x, z }, i) => {
    k.tube(solid, "#8a5633", x, 0.38, z, 0.38, 0.76, 0.32, 20);
    k.tube(solid, seats[i].color, x, 0.81, z, 0.5, 0.14, 0.46, 28);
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
