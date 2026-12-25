// Ebbe & Flut: Zahlenfass und Perlmuschel.
import * as T from "three";
import { barrelMax } from "../../../shared/party.ts";
import { texture } from "../../hunt/models.ts";

const radius = 0.5;
const face = (2 * Math.PI) / barrelMax;

// Zehnseitiges Fass, auf jeder Daube eine Zahl. Es liegt quer und dreht um die x-Achse.
export function createBarrel() {
  const staves = texture(1024, (c) => {
    const w = 1024 / barrelMax;
    for (let i = 0; i < barrelMax; i++) {
      c.fillStyle = i % 2 ? "#e2ae6b" : "#efc283";
      c.fillRect(i * w, 0, w + 1, 1024);
      c.save();
      c.translate((i + 0.5) * w, 512);
      // Auf dem liegenden Fass zeigt die Texturbreite nach oben, die Zahl steht deshalb quer in der Textur.
      c.rotate(Math.PI / 2);
      c.scale(3.6, 1); // Die Daube ist schmal und lang, die Zahl soll es nicht sein.
      c.fillStyle = "#4a2410";
      c.font = "900 92px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(i + 1), 0, 6);
      c.restore();
    }
    c.fillStyle = "#d8a02c";
    for (const y of [40, 924]) c.fillRect(0, y, 1024, 60);
  });
  const lid = new T.MeshLambertMaterial({ color: "#b9783c" });
  const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, 0.95, barrelMax).rotateZ(Math.PI / 2), [
    new T.MeshLambertMaterial({ map: staves, flatShading: true }),
    lid,
    lid,
  ]);
  const root = new T.Group();
  root.add(mesh);
  root.visible = false;
  return {
    root,
    // `value` liegt am Ende der Kamera zugewandt (45° von oben). spin: 0 beim Anstoß bis 1 im Stillstand. Beim Anstoß
    // liegt immer die 1 vorn, so wie das Fass vorher bereitstand.
    update(at: T.Vector3, value: number, spin: number, bounce: number) {
      root.position.set(at.x, at.y + radius + bounce, at.z);
      mesh.rotation.x = (value - 0.5) * face - Math.PI / 4 - (1 - spin) * (6 * Math.PI + (value - 1) * face);
    },
  };
}

function ribbed() {
  const g = new T.SphereGeometry(0.72, 60, 12, 0, 2 * Math.PI, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const r = 1 + 0.07 * Math.cos(a * 12);
    p.setXYZ(i, p.getX(i) * r, p.getY(i) * 0.5, p.getZ(i) * r);
  }
  g.computeVertexNormals();
  return g;
}

// Riesenmuschel mit Leuchtperle. Der Deckel klappt nach hinten auf, die Kamera schaut von vorn hinein.
export function createShell() {
  const root = new T.Group();
  const skin = new T.MeshLambertMaterial({ color: "#f59ab5", side: T.DoubleSide });
  const shape = ribbed();
  const base = new T.Mesh(shape, skin);
  base.rotation.x = Math.PI;
  base.position.y = 0.36;
  const hinge = new T.Group();
  hinge.position.set(0, 0.36, -0.66);
  const lid = new T.Mesh(shape, skin);
  lid.position.z = 0.66;
  hinge.add(lid);
  const pearl = new T.Mesh(new T.SphereGeometry(0.3, 28, 20), new T.MeshBasicMaterial({ color: "#e9fffb", toneMapped: false }));
  pearl.position.y = 0.46;
  const glow = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false } as const;
  const halo = new T.Mesh(new T.SphereGeometry(0.46, 24, 16), new T.MeshBasicMaterial({ color: "#58e6d8", opacity: 0.35, ...glow }));
  halo.position.copy(pearl.position);
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.34, 0.16, 5, 24, 1, true),
    new T.MeshBasicMaterial({ color: "#8ff5e6", opacity: 0.3, side: T.DoubleSide, ...glow }),
  );
  beam.position.y = 3;
  root.add(base, hinge, pearl, halo, beam);
  return {
    root,
    // open: 0 zu bis 1 offen, up: 0 abgetaucht bis 1 am Platz
    update(x: number, z: number, open: number, up: number, t: number, moving: boolean) {
      root.visible = up > 0.01;
      root.position.set(x, 0.1 - (1 - up) * 1.1, z);
      root.scale.setScalar(0.4 + 0.6 * up);
      hinge.rotation.x = -1.75 * open;
      pearl.visible = halo.visible = beam.visible = open > 0.3;
      const pulse = moving ? 1 + 0.08 * Math.sin(t * 2.4) : 1;
      halo.scale.setScalar(pulse);
      beam.scale.set(open * pulse, 1, open * pulse);
    },
  };
}
