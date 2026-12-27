import type { SceneLooks } from "../mii/appearance.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Matte Kit-Flächen und die leicht glänzenden Teile der Miis. Schatten, Ruß, Grau und Lichtkarten gelten für beide.
export const isLit = (m: unknown): m is T.MeshLambertMaterial | T.MeshStandardMaterial =>
  m instanceof T.MeshLambertMaterial || m instanceof T.MeshStandardMaterial;

// Build from reusable solids. Collapse each rigid group to a single draw call.
export function kit(smooth = false, looks?: SceneLooks) {
  const cache = new Map<string, T.BufferGeometry>();
  function shape(key: string, build: () => T.BufferGeometry) {
    if (!cache.has(key)) cache.set(key, build());
    return cache.get(key)!;
  }
  const lit = new T.MeshLambertMaterial({ vertexColors: true });
  const glosses = new Map<string, T.Material>(); // je Rauheit und Metallanteil eines für alle Figuren
  const prints = new Map<string, T.Material>(); // je Webmuster eines für alle Figuren
  const glow = new T.MeshBasicMaterial({ vertexColors: true });
  const dummy = new T.MeshBasicMaterial();
  // Auch unvollständige Figuren und abgetrennte Teile gehören zum Kit.
  // disposeTree meldet bereits freigegebene Ressourcen über ihr dispose-Event ab.
  type Resource = T.Material | T.BufferGeometry | T.Texture;
  const owned = new Set<Resource>();
  function own(resource: Resource) {
    if (owned.has(resource)) return;
    owned.add(resource);
    const forget = () => {
      owned.delete(resource);
      resource.removeEventListener("dispose", forget);
    };
    resource.addEventListener("dispose", forget);
  }
  own(lit);
  own(glow);
  own(dummy);
  function put(
    g: T.Object3D,
    geom: T.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const m = new T.Mesh(geom, dummy);
    m.userData.tint = new T.Color(c);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    g.add(m);
    return m;
  }
  function ball(
    g: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
  ) {
    return put(
      g,
      smooth && w >= 0.04
        ? shape("plush", () => new T.SphereGeometry(1, 18, 12))
        : w < 0.095
          ? shape("bead", () => new T.IcosahedronGeometry(1, 0))
          : w < 0.165
            ? shape("tiny", () => new T.SphereGeometry(1, 6, 4))
            : shape("sphere", () => new T.SphereGeometry(1, 10, 7)),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
    );
  }
  function box(
    g: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    soft = false,
  ) {
    return put(
      g,
      shape(soft ? "round" : "box", () =>
        soft ? new RoundedBoxGeometry(1, 1, 1, 1, 0.13) : new T.BoxGeometry(),
      ),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
    );
  }
  function tube(
    g: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    top = r,
    n = 12,
  ) {
    return put(
      g,
      shape(
        "cone" + top / r + ":" + n,
        () => new T.CylinderGeometry(top / r, 1, 1, n),
      ),
      c,
      x,
      y,
      z,
      r,
      h,
      r,
    );
  }
  const upper = new T.Color("#fff0ed").multiplyScalar(1.74 / Math.PI);
  const lower = new T.Color("#db8f9b").multiplyScalar(1.74 / Math.PI);
  const sun = new T.Vector3(-6, 10, 5).normalize(),
    rim = new T.Vector3(3, 5, -7).normalize();
  const sunColor = new T.Color("#ffe3b2").multiplyScalar(2.05 / Math.PI);
  const rimColor = new T.Color("#a3b8ff").multiplyScalar(1.38 / Math.PI);
  function batch(
    group: T.Group,
    bright = false,
    bake = false,
    distant = false,
  ) {
    const light = new T.Color();
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert();
    const indices: number[] = [];
    const verts: number[] = [],
      norms: number[] = [],
      colors: number[] = [];
    const v = new T.Vector3(),
      normal = new T.Matrix3(),
      mat = new T.Matrix4();
    group.traverse((o) => {
      if (!(o instanceof T.Mesh) || !o.userData.tint) return;
      let geometry = o.geometry;
      if (distant) {
        const size = Math.max(o.scale.x, o.scale.y, o.scale.z);
        if (size < 0.21 && !bright) return;
        if (
          geometry instanceof T.CylinderGeometry &&
          geometry.parameters.radialSegments >= 10 &&
          o.scale.x < 0.42
        ) {
          const top = geometry.parameters.radiusTop;
          geometry = shape(
            "lowCone" + top,
            () => new T.CylinderGeometry(top, 1, 1, 5),
          );
        }
        if (geometry instanceof T.SphereGeometry) {
          geometry = shape(
            "distantSphere",
            () => new T.IcosahedronGeometry(1, 0),
          );
        } else if (geometry instanceof RoundedBoxGeometry) {
          geometry = shape("box", () => new T.BoxGeometry());
        }
      }
      const { position, normal: n, color: paint } = geometry.attributes;
      mat.multiplyMatrices(inverse, o.matrixWorld);
      normal.getNormalMatrix(mat);
      const c = new T.Color();
      const base = verts.length / 3;
      const ix = geometry.index;
      for (let i = 0; i < (ix?.count ?? position.count); i++)
        indices.push(base + (ix ? ix.getX(i) : i));
      for (let j = 0; j < position.count; j++) {
        c.copy(o.userData.tint);
        // Formen mit eigenem Farbverlauf (3-Tage-Bart) mischen ihn mit der Teilefarbe.
        if (paint) c.setRGB(c.r * paint.getX(j), c.g * paint.getY(j), c.b * paint.getZ(j), T.LinearSRGBColorSpace);
        v.fromBufferAttribute(position, j).applyMatrix4(mat);
        verts.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, j).applyNormalMatrix(normal);
        if (bake && !bright) {
          light.copy(lower).lerp(upper, v.y * 0.5 + 0.5);
          const a = Math.max(0, v.dot(sun)),
            b = Math.max(0, v.dot(rim));
          colors.push(
            c.r * (light.r + a * sunColor.r + b * rimColor.r),
            c.g * (light.g + a * sunColor.g + b * rimColor.g),
            c.b * (light.b + a * sunColor.b + b * rimColor.b),
          );
        } else {
          if (!bright) norms.push(v.x, v.y, v.z);
          colors.push(c.r, c.g, c.b);
        }
      }
    });
    group.traverse((o) => {
      if (o instanceof T.Mesh && o.material !== dummy) {
        o.geometry.dispose();
        if (o.material !== lit && o.material !== glow && ![...glosses.values(), ...prints.values()].includes(o.material)) o.material.dispose();
      }
    });
    group.clear();
    const geo = new T.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    if (norms.length)
      geo.setAttribute("normal", new T.Float32BufferAttribute(norms, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    own(geo);
    group.add(new T.Mesh(geo, bright || bake ? glow : lit));
    return group;
  }
  // Wie batch, aber mit sanftem Glanz. `roughness` 1 ist matt, 0 spiegelt.
  function polish(group: T.Group, roughness: number, metalness = 0) {
    const key = roughness + ":" + metalness;
    let gloss = glosses.get(key);
    if (!gloss) {
      gloss = new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
      glosses.set(key, gloss);
      own(gloss);
    }
    batch(group);
    (group.children[0] as T.Mesh).material = gloss;
    return group;
  }
  // Ein einzelnes Teil mit Textur. Anders als bei batch bleiben seine UVs erhalten. Die Vertexfarben bleiben dabei,
  // damit Szenen das Material wie bei allen anderen Teilen tauschen können. Textur und Material gehören dem Kit.
  // `finish` macht daraus Metall. `glow` lässt die Textur in der Teilefarbe selbst leuchten, denn ohne
  // Umgebungsspiegelung wirkt Metall in den meisten Szenen dunkel. Dann gibt es Textur und Material je Farbe.
  function print(group: T.Group, key: string, draw: () => T.Texture, finish?: { roughness: number; metalness: number; glow: number }) {
    const piece = group.children[0] as T.Mesh;
    const tint = piece.userData.tint as T.Color;
    if (finish) key = [key, tint.getHexString(), finish.roughness, finish.metalness, finish.glow].join(":");
    let cloth = prints.get(key);
    if (!cloth) {
      const map = draw();
      own(map);
      cloth = finish
        ? new T.MeshStandardMaterial({
          vertexColors: true, map, roughness: finish.roughness, metalness: finish.metalness,
          emissive: tint.clone(), emissiveMap: map, emissiveIntensity: finish.glow,
        })
        : new T.MeshLambertMaterial({ vertexColors: true, map });
      own(cloth);
      prints.set(key, cloth);
    }
    piece.updateMatrix();
    const geo = piece.geometry.clone().applyMatrix4(piece.matrix);
    const { r, g, b } = tint;
    geo.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => [r, g, b]).flat(), 3));
    own(geo);
    group.clear();
    group.add(new T.Mesh(geo, cloth));
    return group;
  }
  function dispose() {
    looks?.signal.removeEventListener("abort", dispose);
    cache.forEach((g) => g.dispose());
    cache.clear();
    for (const resource of owned) resource.dispose();
    owned.clear();
  }
  looks?.signal.addEventListener("abort", dispose, { once: true });
  return {
    looks,
    own,
    shape,
    put,
    box,
    ball,
    tube,
    batch,
    polish,
    print,
    dispose,
  };
}
export type Kit = ReturnType<typeof kit>;
export function texture(
  size: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
