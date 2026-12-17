import * as T from "three";

export type Shot = { target: T.Vector3; distance: number; elevation: number; azimuth: number };

// Kamera-Rig: Ziel, Abstand, Neigung, Drehung um die Hochachse (0 = Kamera auf +Z).
// Fährt weich zum Ziel; bei reduzierter Bewegung wird hart geschnitten.
export class Rig {
  readonly camera: T.PerspectiveCamera;
  private readonly now: Shot = { target: new T.Vector3(0, 1.3, 0.2), distance: 12, elevation: 0.73, azimuth: 0 };
  private first = true;
  constructor(camera: T.PerspectiveCamera) {
    this.camera = camera;
  }

  update(goal: Shot, dt: number, motion: boolean, shake = 0) {
    const k = this.first || !motion ? 1 : 1 - Math.exp(-dt * 3.2);
    this.first = false;
    this.now.target.lerp(goal.target, k);
    this.now.distance += (goal.distance - this.now.distance) * k;
    this.now.elevation += (goal.elevation - this.now.elevation) * k;
    this.now.azimuth += (goal.azimuth - this.now.azimuth) * k;
    const { target, distance, elevation, azimuth } = this.now;
    const flat = Math.cos(elevation) * distance;
    this.camera.position.set(
      target.x + Math.sin(azimuth) * flat,
      target.y + Math.sin(elevation) * distance,
      target.z + Math.cos(azimuth) * flat,
    );
    if (shake && motion) this.camera.position.add(new T.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
    this.camera.lookAt(target);
  }

  // Wie stark sich die Kamera seit dem letzten Bild bewegt hat (für HUD-Ankerpunkte).
  key() {
    const p = this.camera.position;
    return p.x.toFixed(3) + p.y.toFixed(3) + p.z.toFixed(3) + this.camera.aspect.toFixed(3);
  }
}
