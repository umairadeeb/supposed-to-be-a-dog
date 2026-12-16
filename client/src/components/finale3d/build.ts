// Cartoon figures made of simple shapes. All shapes of one part are merged into a single mesh
// with vertex colours plus one ink outline mesh, so a whole character costs few draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const INK = '#24123f';

export type Vec3 = [number, number, number];

export interface Part {
  body: THREE.BufferGeometry;
  outline: THREE.BufferGeometry | null;
}

export class PartBuilder {
  private bodies: THREE.BufferGeometry[] = [];
  private outlines: THREE.BufferGeometry[] = [];

  /** Small surface details pass `outlined = false`: an ink line around each one looks messy. */
  add(shape: THREE.BufferGeometry, color: string, at: Vec3, rotation: Vec3 = [0, 0, 0], outlined = true): this {
    shape.applyMatrix4(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(...rotation))
        .setPosition(...at)
    );
    if (outlined) {
      // Shared vertices give smooth normals, so the outline has no gaps at hard edges.
      const shell = new THREE.BufferGeometry().setAttribute('position', shape.attributes.position.clone());
      if (shape.index) shell.setIndex(shape.index.clone());
      const merged = mergeVertices(shell, 1e-3);
      merged.computeVertexNormals();
      this.outlines.push(merged);
    }
    const body = shape.index ? shape.toNonIndexed() : shape;
    body.deleteAttribute('uv');
    const { r, g, b } = new THREE.Color(color);
    const colors = new Float32Array(body.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.bodies.push(body);
    return this;
  }

  ball(color: string, radii: Vec3, at: Vec3, rotation?: Vec3, outlined?: boolean): this {
    const large = Math.max(...radii) > 0.4;
    const shape = new THREE.SphereGeometry(1, large ? 32 : 16, large ? 22 : 12).scale(...radii);
    return this.add(shape, color, at, rotation, outlined);
  }

  pill(color: string, radius: number, length: number, at: Vec3, rotation?: Vec3, outlined?: boolean): this {
    return this.add(new THREE.CapsuleGeometry(radius, length, 5, 12), color, at, rotation, outlined);
  }

  box(color: string, size: Vec3, corner: number, at: Vec3, rotation?: Vec3, outlined?: boolean): this {
    return this.add(new RoundedBoxGeometry(...size, 3, corner), color, at, rotation, outlined);
  }

  cone(color: string, radius: number, height: number, at: Vec3, rotation?: Vec3, outlined?: boolean): this {
    return this.add(new THREE.CylinderGeometry(0.05, radius, height, 24, 3), color, at, rotation, outlined);
  }

  tube(color: string, radius: number, height: number, at: Vec3, rotation?: Vec3, outlined?: boolean): this {
    return this.add(new THREE.CylinderGeometry(radius, radius, height, 26), color, at, rotation, outlined);
  }

  ring(color: string, radius: number, width: number, at: Vec3, rotation?: Vec3, outlined = false): this {
    return this.add(new THREE.TorusGeometry(radius, width, 8, 28), color, at, rotation, outlined);
  }

  /** A mouth line: a smile, or a frown when flipped. */
  arc(color: string, radius: number, gap: number, at: Vec3, flip = false): this {
    const shape = new THREE.TorusGeometry(radius, 0.04, 8, 18, Math.PI - gap * 2);
    return this.add(shape, color, at, [0, 0, (flip ? 0 : Math.PI) + gap], false);
  }

  build(): Part {
    const part = { body: mergeGeometries(this.bodies), outline: this.outlines.length ? mergeGeometries(this.outlines) : null };
    [...this.bodies, ...this.outlines].forEach((shape) => shape.dispose());
    return part;
  }
}

export const bands = new THREE.DataTexture(new Uint8Array([150, 210, 255]), 3, 1, THREE.RedFormat);
bands.minFilter = bands.magFilter = THREE.NearestFilter;
bands.needsUpdate = true;

export const toonMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: bands });
export const flatToon = (color: string): THREE.MeshToonMaterial => new THREE.MeshToonMaterial({ color, gradientMap: bands });

/** Back faces pushed outwards along the normal, seen as an ink line around the figure. */
export const outlineMaterial = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
outlineMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.035;');
};

const parts = new Map<string, Part>();

/** Builds a part once and shares it between characters and games. */
export function sharedPart(key: string, draw: (b: PartBuilder) => void): Part {
  let part = parts.get(key);
  if (!part) {
    const builder = new PartBuilder();
    draw(builder);
    part = builder.build();
    parts.set(key, part);
  }
  return part;
}

/** Frees the graphics memory of everything shared. The shapes stay in memory and upload again when next drawn. */
export function releaseShared(): void {
  for (const { body, outline } of parts.values()) {
    body.dispose();
    outline?.dispose();
  }
  toonMaterial.dispose();
  outlineMaterial.dispose();
  bands.dispose();
}
