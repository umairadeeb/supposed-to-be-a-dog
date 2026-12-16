import * as THREE from 'three';
import { AVATARS } from '../../../../shared/avatars';
import { outlineMaterial, PartBuilder, toonMaterial } from './build';
import { CAST } from './cast';

const SIZE = 192;

/** Puts one transparent WebP of every head on the page; scripts/faces/render.mjs saves them. */
export function showFaces(root: Element): void {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setSize(SIZE * 2, SIZE * 2, false);
  const small = document.createElement('canvas');
  small.width = small.height = SIZE;
  const context = small.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  const pictures = AVATARS.map(({ id }) => {
    const builder = new PartBuilder();
    CAST[id].head(builder);
    const { body, outline } = builder.build();
    const head = new THREE.Group().add(new THREE.Mesh(body, toonMaterial));
    if (outline) head.add(new THREE.Mesh(outline, outlineMaterial));
    const scene = new THREE.Scene().add(head, new THREE.HemisphereLight('#ffffff', '#7a6a55', 1.5));
    const sun = new THREE.DirectionalLight('#ffffff', 2.3);
    sun.position.set(-4, 7, 9);
    scene.add(sun);
    head.rotation.set(0.04, 0.18, 0);
    // Whole hats, ears and beards fit, whatever their shape.
    const { min, max } = new THREE.Box3().setFromObject(head, true);
    const half = (Math.max(max.x - min.x, max.y - min.y) / 2) * 1.05;
    const [x, y] = [(min.x + max.x) / 2, (min.y + max.y) / 2];
    const camera = new THREE.OrthographicCamera(x - half, x + half, y + half, y - half, 0.1, 40);
    camera.position.z = 20;
    renderer.render(scene, camera);
    context.clearRect(0, 0, SIZE, SIZE);
    context.drawImage(renderer.domElement, 0, 0, SIZE, SIZE);
    const picture = new Image(SIZE, SIZE);
    picture.dataset.avatar = id;
    picture.src = small.toDataURL('image/webp', 0.86);
    return picture;
  });
  renderer.dispose();
  root.replaceChildren(...pictures);
}
