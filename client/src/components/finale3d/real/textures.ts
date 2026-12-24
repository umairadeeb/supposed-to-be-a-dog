// Small tiling textures drawn in code, so the realistic look costs no downloads.
import * as THREE from 'three';

type Height = (x: number, y: number) => number;

function tiling(texture: THREE.Texture, repeat: number): THREE.Texture {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A normal map from a height field over [0, 1)², wrapping at the edges. */
function normalMap(size: number, height: Height, strength: number, repeat: number): THREE.Texture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  const data = new Uint8Array(size * size * 4);
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      n.set((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y - 1) - at(x, y + 1)) * strength, 1).normalize();
      data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }
  return tiling(new THREE.DataTexture(data, size, size), repeat);
}

/** Value noise that wraps every `cells` cells. */
function noise(cells: number, seed: number): (x: number, y: number) => number {
  const grid = Array.from({ length: cells * cells }, (_, i) => {
    const s = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    return s - Math.floor(s);
  });
  const g = (x: number, y: number) => grid[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = x * cells,
      v = y * cells;
    const x0 = Math.floor(u),
      y0 = Math.floor(v);
    const fx = smooth(u - x0),
      fy = smooth(v - y0);
    const top = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * fx;
    const bottom = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Plain-weave cloth: threads go over and under each other. */
export const weave = normalMap(
  128,
  (x, y) => {
    const u = x * 16,
      v = y * 16;
    const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    return (over ? Math.sin(Math.PI * (u % 1)) : Math.sin(Math.PI * (v % 1))) * 0.8 + Math.sin(u * 50) * 0.05;
  },
  1.6,
  6
);

const strands = noise(48, 1);
const clumps = noise(8, 2);
/** Fur: fine strands lying one way, in soft clumps. */
export const fur = normalMap(256, (x, y) => strands(x, y * 0.12) * 0.7 + clumps(x, y) * 0.5, 3, 3);

/** Overlapping rows of rounded feathers, each with a shaft. */
export const feathers = normalMap(
  256,
  (x, y) => {
    const v = y * 10,
      row = Math.floor(v);
    const u = x * 8 + (row % 2) * 0.5;
    const fu = (u % 1) - 0.5,
      fv = v % 1;
    const scallop = Math.max(0, 1 - Math.hypot(fu * 1.3, fv * 0.95) * 1.4);
    const shaft = Math.max(0, 1 - Math.abs(fu) * 30) * fv * 0.3;
    return scallop + shaft + strands(x, y) * 0.15;
  },
  2.4,
  2
);

/** Leather and rubber: a fine, uneven grain. */
const grainNoise = noise(64, 3);
export const grain = normalMap(128, (x, y) => grainNoise(x, y), 1.2, 4);

/** Tabby stripes that run around the body; v runs from nose to tail. */
export function tabby(base: string, stripe: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, 64, 256);
  const wobble = noise(6, 4);
  c.fillStyle = stripe;
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 64; x++) {
      const band = Math.sin((y / 256) * Math.PI * 22 + wobble(x / 64, y / 256) * 5);
      if (band > 0.55) c.fillRect(x, y, 1, 1);
    }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return tiling(texture, 1);
}

const lumps = noise(5, 7);
const smears = noise(18, 8);
const specks = noise(64, 9);
/** Modelling clay: soft thumb-pressed lumps, smears and the curved ridges a tool leaves. */
export const thumb = normalMap(
  256,
  (x, y) => lumps(x, y) * 0.9 + smears(x, y) * 0.3 + specks(x, y) * 0.05 + Math.sin(2 * Math.PI * 24 * (x + lumps(y, x) * 0.4)) * 0.035,
  2.2,
  2
);
