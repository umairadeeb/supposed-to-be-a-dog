// Organic shapes and lit materials for the realistic stage. All sizes are in metres.
import * as THREE from 'three';
import { feathers, fur, thumb } from './textures';

const v2 = (r: number, y: number) => new THREE.Vector2(Math.max(r, 0), y);

/** A limb hanging down from y = 0: rounded ends, tapering from `top` to `bottom` radius, with a slight muscle bulge. */
export function limb(top: number, bottom: number, length: number, bulge = 0.05): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    points.push(v2(Math.sin(a) * bottom, -length - Math.cos(a) * bottom * 0.8));
  }
  for (let i = 1; i < 12; i++) {
    const t = 1 - i / 12;
    points.push(v2((top + (bottom - top) * t) * (1 + bulge * Math.sin(Math.PI * t)), -length * t));
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    points.push(v2(Math.cos(a) * top, Math.sin(a) * top * 0.8));
  }
  return new THREE.LatheGeometry(points, 20);
}

/** A body of revolution from [radius, y] pairs, flattened front to back by `depth`. */
export function lathe(profile: Array<[number, number]>, depth: number, segments = 28): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, y]) => v2(r, y)),
    segments
  ).scale(1, 1, depth);
  geometry.computeVertexNormals();
  return geometry;
}

/** An ellipsoid whose texture v runs along z, so stripes and feathers wrap around a long body. */
export function ellipsoid(x: number, y: number, z: number, detail = 32): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)).rotateX(Math.PI / 2).scale(x, y, z);
}

/** A tube along a curve, narrowing from `start` to `end` radius. */
export function taperedTube(points: THREE.Vector3[], start: number, end: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 24, 1, 14, false);
  const position = geometry.attributes.position;
  const p = new THREE.Vector3();
  const rings = 25,
    around = 15;
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const center = curve.getPointAt(t);
    const radius = start + (end - start) * t;
    for (let j = 0; j < around; j++) {
      const k = i * around + j;
      p.fromBufferAttribute(position, k).sub(center).multiplyScalar(radius).add(center);
      position.setXYZ(k, p.x, p.y, p.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

const cache = new Map<string, THREE.Material>();
const once = <T extends THREE.Material>(key: string, make: () => T): T => {
  let material = cache.get(key);
  if (!material) cache.set(key, (material = make()));
  return material as T;
};

/** Clay frames move on twos, like stop-motion: 12 poses a second. */
export const stopMotion = (t: number): number => Math.floor(t * 12) / 12;

/**
 * Presses the surface in and out a little, like a hand-made clay shape. The push comes from the position alone,
 * so seam vertices move together; normals are kept, so the lumps show in the outline and the light stays smooth.
 * `around`: 0 pushes away from the y axis (lathes), 1 away from the origin (spheres and heads).
 */
export function lump<T extends THREE.BufferGeometry>(geometry: T, amount = 0.004, around = 0, frequency = 38): T {
  const p = geometry.attributes.position;
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    d.set(x, y * around, z);
    if (d.lengthSq() < 1e-10) continue;
    const f = frequency;
    const push = amount * Math.sin(x * f + Math.sin(y * f * 0.7)) * Math.sin(y * f * 1.3 + Math.sin(z * f * 0.9)) + amount * 0.5 * Math.sin(z * f * 1.7 + x * f * 0.6);
    d.normalize().multiplyScalar(push);
    p.setXYZ(i, x + d.x, y + d.y, z + d.z);
  }
  p.needsUpdate = true;
  return geometry;
}

const clay = (key: string, color: string, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}, normal = 0.7): THREE.Material =>
  once(key, () => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, normalMap: thumb, normalScale: new THREE.Vector2(normal, normal), ...extra }));

/** Clothes: matte clay. */
export const cloth = (color: string): THREE.Material => clay(`cloth${color}`, color, 0.86);

/** Skin: plasticine, with a faint waxy shine. */
export const skin = (color: string): THREE.Material => clay(`skin${color}`, color, 0.66, {}, 0.45);

/** Shoes and belts: smoothed and a little shinier. */
export const leather = (color: string): THREE.Material => clay(`leather${color}`, color, 0.5, {}, 0.35);

/** Fur: clay scored with a tool. */
export const furry = (color: string, map?: THREE.Texture): THREE.Material =>
  clay(`fur${color}${map?.uuid ?? ''}`, map ? '#ffffff' : color, 0.88, { map, normalMap: fur }, 1.1);

export const feathered = (color: string): THREE.Material => clay(`feather${color}`, color, 0.8, { normalMap: feathers }, 1);

/** Eyes, noses and beaks: glass beads, as clay models use. */
export const glossy = (color: string): THREE.Material =>
  once(`gloss${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }));

/** The cast heads and props: their colours come from the shapes, which have no texture coordinates. */
export const painted = once('painted', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));

/** Podium and billboard: painted clay with a satin finish. */
export const metal = (color: string): THREE.Material => clay(`metal${color}`, color, 0.42, { metalness: 0.3 }, 0.35);
