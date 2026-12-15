// The 24 party characters, all original designs. A head is about one unit in radius and looks along +z;
// the shared body stands on y = 0 with its chest at y = 0.82.
import * as THREE from 'three';
import { INK, type PartBuilder, type Vec3 } from './build';

type HandKind = 'ball' | 'thumb' | 'horns' | 'phone' | 'teddy' | 'dumbbell' | 'pizza';

export interface CastMember {
  name: string;
  shirt: string;
  /** Defaults to the shirt colour. */
  sleeve?: string;
  skin: string;
  /** Defaults to ink. */
  legs?: string;
  /** Left and right. */
  hands?: [HandKind, HandKind];
  /** Arm angles while standing calmly, left and right. */
  pose?: [number, number];
  /** Clothes and other details on the shared torso. */
  body?: (b: PartBuilder) => void;
  head: (b: PartBuilder) => void;
}

/** Directions spread evenly over a ball, for spikes. */
const dirs = (n: number): THREE.Vector3[] =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
const aim = (v: THREE.Vector3): Vec3 => {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
  return [e.x, e.y, e.z];
};
/** A heavy eyelid over an eye of radius r. */
const lid = (b: PartBuilder, color: string, x: number, y: number, r: number, z: number, drop = 0.5, tilt = 0): PartBuilder =>
  b.ball(color, [r * 1.15, r * 0.66, r * 0.95], [x, y + r * drop, z], [0, 0, tilt]);
const person = (b: PartBuilder, skin: string): PartBuilder =>
  b.ball(skin, [0.92, 1, 0.9], [0, 0, 0]).ball(skin, [0.16, 0.22, 0.13], [-0.93, 0, 0]).ball(skin, [0.16, 0.22, 0.13], [0.93, 0, 0]);
const stripe = (b: PartBuilder, color: string, x: number, y: number, z: number, tilt: number): PartBuilder =>
  b.pill(color, 0.05, 0.22, [x, y, z], [-0.4, 0, tilt], false);
const whiskers = (b: PartBuilder, color: string, y: number): void => {
  for (const s of [-1, 1])
    for (const k of [0, 1]) b.pill(color, 0.022, 0.6, [s * 0.92, y - k * 0.18, 0.62], [0, -s * 0.5, -s * (1.4 + k * 0.32)], false);
};
const teeth = (b: PartBuilder, y: number, z: number, count: number, w: number, h: number, gold = -1): void => {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * w;
    b.box(i === gold ? '#ffc21c' : '#ffffff', [w * 0.9, h, 0.08], 0.025, [x, y + x * x * 0.35, z - x * x * 0.4], [0, x * 0.7, 0], false);
  }
};
const coat = (b: PartBuilder, color: string, lapel: string): void => {
  for (const s of [-1, 1])
    b.ball(color, [0.22, 0.42, 0.36], [s * 0.22, 0.8, 0.1]).box(lapel, [0.12, 0.34, 0.05], 0.02, [s * 0.13, 1.0, 0.39], [-0.25, s * 0.2, s * 0.35]);
};

export const CAST = {
  hedgehog: {
    name: 'Thumbs-Up Hedgehog',
    shirt: '#f3e2cb',
    skin: '#e8b9a0',
    legs: '#b98a6a',
    hands: ['thumb', 'thumb'],
    pose: [-1.75, 1.75],
    body: (b) => {
      b.ball('#8a6a48', [0.42, 0.5, 0.3], [0, 0.82, -0.14]);
      dirs(60)
        .filter((d) => d.z < -0.15)
        .forEach((d) => b.cone('#5d4029', 0.07, 0.26, [d.x * 0.46, 0.82 + d.y * 0.52, -0.12 + d.z * 0.36], aim(d), false));
    },
    head: (b) => {
      b.ball('#8a6a48', [1.04, 1.0, 0.9], [0, 0.08, -0.18]).ball('#f3e2cb', [0.9, 0.84, 0.85], [0, -0.14, 0.17]);
      dirs(190)
        .filter((d) => d.z < 0.5 && (d.y > 0.42 || d.z < 0.0))
        .forEach((d, i) => b.cone(i % 3 ? '#5d4029' : '#d9b98a', 0.1, 0.46, [d.x * 1.12, 0.08 + d.y * 1.1, -0.16 + d.z * 0.98], aim(d), false));
      for (const s of [-1, 1])
        b.ball('#c99a7a', [0.24, 0.26, 0.12], [s * 0.86, 0.5, 0.36])
          .box('#ffc21c', [0.78, 0.52, 0.16], 0.12, [s * 0.42, 0.2, 0.96], [0, s * 0.16, 0])
          .box(INK, [0.58, 0.34, 0.1], 0.09, [s * 0.42, 0.19, 1.02], [0, s * 0.16, 0], false)
          .box('#8fb7d9', [0.22, 0.05, 0.04], 0.015, [s * 0.42 - 0.08, 0.27, 1.08], [0, s * 0.16, 0.6], false)
          .pill('#ffc21c', 0.05, 0.6, [s * 0.86, 0.24, 0.6], [1.5, 0, 0]);
      b.ball('#f3e2cb', [0.36, 0.27, 0.34], [0, -0.3, 0.95])
        .ball(INK, [0.14, 0.11, 0.1], [0, -0.17, 1.28], undefined, false)
        .arc(INK, 0.2, 0.4, [0, -0.36, 1.2]);
    }
  },
  eggplant: {
    name: 'Sleepy Eggplant',
    shirt: '#6b2c78',
    skin: '#6b2c78',
    legs: '#3d1547',
    head: (b) => {
      b.ball('#6b2c78', [1.0, 0.92, 0.92], [0, -0.2, 0]).ball('#6b2c78', [0.76, 0.95, 0.74], [0.06, 0.42, 0]);
      b.ball('#35ab45', [0.68, 0.26, 0.66], [0.08, 1.12, 0]);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + 0.39;
        b.cone('#35ab45', 0.24, 0.72, [0.08 + Math.sin(a) * 0.66, 0.86, Math.cos(a) * 0.64], [Math.PI - Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22]);
      }
      b.tube('#2a8a38', 0.13, 0.34, [0.1, 1.42, 0], [0, 0, -0.25]);
      for (const s of [-1, 1]) {
        const x = s * 0.33 + 0.02;
        b.ball('#471a52', [0.3, 0.2, 0.1], [x, 0.0, 0.8], undefined, false)
          .ball('#ffffff', [0.27, 0.22, 0.16], [x, 0.14, 0.8])
          .ball(INK, [0.13, 0.13, 0.08], [x + 0.03, 0.1, 0.93], undefined, false);
        lid(b, '#57226a', x, 0.14, 0.27, 0.82, 0.52);
      }
      b.arc('#2a0d33', 0.2, 0.3, [0, -0.28, 0.93]);
      b.pill('#8a5a34', 0.05, 0.42, [0.42, -0.42, 1.06], [0.5, 0.4, 1.25]);
      b.tube('#8a5a34', 0.14, 0.26, [0.72, -0.4, 1.2]);
      b.ball('#a8e6ff', [0.11, 0.11, 0.11], [0.86, -0.06, 1.2])
        .ball('#a8e6ff', [0.16, 0.16, 0.16], [1.14, 0.26, 1.1])
        .ball('#a8e6ff', [0.08, 0.08, 0.08], [0.98, 0.62, 1.05]);
    }
  },
  mondayfrog: {
    name: 'Monday Frog',
    shirt: '#ffd23f',
    skin: '#7cb83f',
    legs: '#4c7a28',
    pose: [-0.12, 0.12],
    body: (b) => {
      b.ball('#ffd23f', [0.44, 0.16, 0.42], [0, 1.1, 0]);
      for (const y of [0.95, 0.75]) b.ball('#24123f', [0.04, 0.04, 0.03], [0, y, 0.36], undefined, false);
    },
    head: (b) => {
      b.ball('#7cb83f', [1.14, 0.84, 0.94], [0, -0.16, 0]).ball('#c4dd86', [0.7, 0.26, 0.4], [0, -0.78, 0.36]);
      for (const s of [-1, 1]) {
        const x = s * 0.5;
        b.ball('#7cb83f', [0.46, 0.42, 0.44], [x, 0.5, 0.2])
          .ball('#ffffff', [0.38, 0.27, 0.22], [x, 0.4, 0.54])
          .ball(INK, [0.21, 0.2, 0.1], [x, 0.33, 0.71], undefined, false)
          .ball('#ffffff', [0.06, 0.06, 0.04], [x + 0.07, 0.4, 0.81], undefined, false)
          .ball('#ffffff', [0.035, 0.035, 0.03], [x - 0.08, 0.28, 0.81], undefined, false);
        lid(b, '#639a2f', x, 0.45, 0.38, 0.54, 0.48, -s * 0.22);
        b.ball('#4c7a28', [0.05, 0.04, 0.03], [s * 0.88, -0.1, 0.58], undefined, false).ball(
          '#4c7a28',
          [0.04, 0.04, 0.03],
          [s * 0.78, -0.22, 0.68],
          undefined,
          false
        );
      }
      b.add(new THREE.TorusGeometry(0.78, 0.085, 10, 26, 1.5), '#d9825b', [0, -1.06, 0.9], [0, 0, 0.82]).add(
        new THREE.TorusGeometry(0.78, 0.085, 10, 26, 1.3),
        '#c46a45',
        [0, -1.21, 0.9],
        [0, 0, 0.92]
      );
      b.ball('#7fd8ff', [0.08, 0.13, 0.06], [0.66, 0.02, 0.8]);
    }
  },
  rockgranny: {
    name: 'Rock Granny',
    shirt: '#b8925f',
    skin: '#f2c0a0',
    hands: ['horns', 'ball'],
    pose: [-2.35, 0.25],
    body: (b) => {
      b.ball('#8c1f35', [0.2, 0.34, 0.12], [0, 0.92, 0.29]);
      coat(b, '#b8925f', '#9a7747');
    },
    head: (b) => {
      b.ball('#eef0f4', [1.08, 1.0, 0.9], [0, 0.22, -0.2]);
      person(b, '#f2c0a0');
      [
        [-0.6, 0.86, 0.3, 0.5],
        [0, 1.02, 0.32, 0.55],
        [0.6, 0.86, 0.3, 0.5],
        [-1.0, 0.35, 0, 0.36],
        [1.0, 0.35, 0, 0.36],
        [-0.95, -0.15, -0.15, 0.32],
        [0.98, -0.15, -0.15, 0.32]
      ].forEach(([x, y, z, r], i) => b.ball('#eef0f4', [r, r * 0.66, r * 0.8], [x, y, z], [0, 0, i % 2 ? 0.3 : -0.3]));
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.24, 0.22, 0.1], [s * 0.38, 0.16, 0.8], undefined, false).ball(
          '#33507a',
          [0.1, 0.1, 0.06],
          [s * 0.37, 0.15, 0.89],
          undefined,
          false
        );
        b.ring('#b9703c', 0.36, 0.05, [s * 0.41, 0.13, 0.95]);
        b.ball('#f58f86', [0.17, 0.12, 0.07], [s * 0.6, -0.26, 0.7], undefined, false)
          .pill('#d9a520', 0.03, 1.0, [s * 0.95, -0.42, 0.35], [0.1, 0, s * 0.08], false)
          .pill('#eef0f4', 0.04, 0.22, [s * 0.4, 0.58, 0.76], [-0.4, 0, 1.57 - s * 0.2], false);
      }
      b.pill('#b9703c', 0.04, 0.08, [0, 0.16, 0.97], [0, 0, 1.57], false)
        .ball('#e8a585', [0.17, 0.2, 0.18], [0, -0.1, 0.96])
        .ball('#5a1730', [0.4, 0.17, 0.12], [0, -0.5, 0.78])
        .ball('#ff8fa3', [0.3, 0.06, 0.08], [0, -0.41, 0.86], undefined, false);
    }
  },
  selfiecat: {
    name: 'Selfie Cat',
    shirt: '#a3978a',
    skin: '#e9dfd0',
    legs: '#7c7167',
    hands: ['ball', 'phone'],
    pose: [-0.25, 1.95],
    body: (b) => b.ball('#e9dfd0', [0.24, 0.36, 0.12], [0, 0.82, 0.28]),
    head: (b) => {
      for (const s of [-1, 1])
        b.cone('#a3978a', 0.4, 0.62, [s * 0.72, 0.8, -0.05], [0, 0, -s * 0.6]).cone(
          '#e8b3a8',
          0.22,
          0.4,
          [s * 0.7, 0.76, 0.16],
          [0, 0, -s * 0.6],
          false
        );
      b.ball('#a3978a', [1.1, 0.94, 0.92], [0, 0, 0]);
      for (const s of [-1, 1])
        b.ball('#fff8ec', [0.34, 0.34, 0.16], [s * 0.46, 0.2, 0.78])
          .ball('#c5d152', [0.29, 0.29, 0.12], [s * 0.45, 0.2, 0.85], undefined, false)
          .ball(INK, [0.1, 0.22, 0.07], [s * 0.43, 0.2, 0.94], undefined, false)
          .ball('#ffffff', [0.05, 0.05, 0.04], [s * 0.43 + 0.08, 0.31, 0.99], undefined, false)
          .ball('#e9dfd0', [0.36, 0.28, 0.26], [s * 0.22, -0.38, 0.8]);
      b.ball('#e9dfd0', [0.3, 0.2, 0.2], [0, -0.66, 0.66])
        .ball('#e0786a', [0.2, 0.15, 0.14], [0, -0.14, 1.02])
        .ball('#5a1730', [0.11, 0.1, 0.07], [0, -0.56, 0.97], undefined, false);
      for (const x of [-0.2, 0, 0.2]) stripe(b, '#6c6157', x, 0.72, 0.64, -x * 1.2);
      for (const s of [-1, 1]) stripe(b, '#6c6157', s * 0.93, 0.0, 0.5, 1.4);
      whiskers(b, '#ffffff', -0.3);
    }
  },
  mullet: {
    name: 'Business Mullet',
    shirt: '#7cc4e8',
    skin: '#f2bf9c',
    legs: '#5aa2c8',
    body: (b) => {
      b.ball('#ffffff', [0.2, 0.36, 0.12], [0, 0.88, 0.28]);
      coat(b, '#7cc4e8', '#5fb0d8');
      for (const s of [-1, 1]) b.box('#ffffff', [0.24, 0.12, 0.06], 0.02, [s * 0.15, 1.1, 0.38], [-0.3, 0, -s * 0.55]);
      b.box('#b5452c', [0.13, 0.42, 0.06], 0.03, [0, 0.82, 0.42])
        .box('#2f5d7c', [0.13, 0.06, 0.03], 0.01, [0, 0.9, 0.45], [0, 0, 0.4], false)
        .box('#2f5d7c', [0.13, 0.06, 0.03], 0.01, [0, 0.74, 0.45], [0, 0, 0.4], false);
    },
    head: (b) => {
      b.ball('#c79a5e', [1.3, 0.92, 0.95], [0, 0.92, -0.2]);
      [
        [-0.95, 0.75, 0.1, 0.56],
        [0.95, 0.75, 0.1, 0.56],
        [-0.5, 1.35, 0.15, 0.62],
        [0.5, 1.35, 0.15, 0.62],
        [0, 1.15, 0.4, 0.55]
      ].forEach(([x, y, z, r]) => b.ball('#c79a5e', [r, r * 0.9, r * 0.85], [x, y, z]));
      for (const s of [-1, 1])
        b.ball('#8f673a', [0.36, 0.62, 0.32], [s * 0.84, -0.5, -0.4]).ball('#8f673a', [0.3, 0.32, 0.28], [s * 1.02, -1.0, -0.35]);
      person(b, '#f2bf9c');
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 0.15;
        b.pill('#8f673a', 0.085, 0.24, [x, 0.6, 0.86 - x * x * 0.5], [-0.35, 0, 0], false);
      }
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.19, 0.17, 0.1], [s * 0.34, 0.17, 0.84])
          .ball('#3d8fc4', [0.1, 0.1, 0.06], [s * 0.33, 0.17, 0.93], undefined, false)
          .ball(INK, [0.05, 0.05, 0.04], [s * 0.33, 0.17, 0.98], undefined, false)
          .pill('#8f673a', 0.035, 0.22, [s * 0.35, 0.4, 0.87], [0, 0, 1.57 - s * 0.12], false)
          .ball('#a87438', [0.28, 0.1, 0.12], [s * 0.22, -0.29, 0.94], [0, 0, -s * 0.12])
          .ball('#a87438', [0.1, 0.07, 0.07], [s * 0.5, -0.24, 0.84], [0, 0, s * 0.7]);
      }
      b.ball('#e5a883', [0.14, 0.2, 0.17], [0, -0.06, 0.96]).ball('#5a1730', [0.32, 0.15, 0.1], [0, -0.47, 0.83]);
      teeth(b, -0.45, 0.94, 5, 0.1, 0.11);
    }
  },
  pilot: {
    name: 'Goggle Pilot',
    shirt: '#b5422a',
    skin: '#b89468',
    legs: '#3b3a44',
    body: (b) => {
      b.box('#2d2c38', [0.1, 0.66, 0.06], 0.02, [0, 0.82, 0.35]);
      for (const s of [-1, 1]) b.box('#5e4632', [0.1, 0.66, 0.06], 0.02, [s * 0.22, 0.86, 0.31], [0, s * 0.5, 0]);
      b.tube('#9aa3a8', 0.13, 0.1, [-0.12, 1.02, 0.42], [1.57, 0, 0])
        .ball('#24384a', [0.1, 0.1, 0.04], [-0.12, 1.02, 0.47], undefined, false)
        .box('#2d2c38', [0.2, 0.2, 0.12], 0.04, [0.22, 0.68, 0.36]);
    },
    head: (b) => {
      for (const s of [-1, 1])
        b.ball('#b89468', [0.3, 0.36, 0.14], [s * 1.0, 0.72, -0.05], [0, 0, -s * 0.5]).ball(
          '#f0b08c',
          [0.2, 0.26, 0.08],
          [s * 1.0, 0.71, 0.06],
          [0, 0, -s * 0.5],
          false
        );
      b.ball('#b89468', [0.98, 0.92, 0.9], [0, -0.08, 0])
        .ball('#f0e2c8', [0.6, 0.42, 0.5], [0, -0.44, 0.56])
        .ball('#7d6650', [1.04, 0.78, 0.98], [0, 0.38, -0.12])
        .pill('#5e4632', 0.09, 1.1, [0, 1.12, 0.1], [1.35, 0, 0]);
      for (const s of [-1, 1]) {
        b.ball('#7d6650', [0.22, 0.5, 0.42], [s * 0.93, -0.1, -0.02]);
        b.tube('#c9a24a', 0.2, 0.2, [s * 1.08, -0.4, 0.16], [0, 0, 1.57]);
        b.tube('#aeb7bb', 0.43, 0.28, [s * 0.43, 0.16, 0.9], [1.57, 0, -s * 0.12])
          .ball('#24384a', [0.34, 0.34, 0.1], [s * 0.44, 0.16, 1.04], undefined, false)
          .ball('#8fc7e8', [0.12, 0.05, 0.04], [s * 0.44 - 0.1, 0.3, 1.11], [0, 0, 0.6], false);
      }
      b.box('#7c868b', [0.16, 0.12, 0.12], 0.03, [0, 0.2, 1.04])
        .ball('#f08f86', [0.14, 0.11, 0.1], [0, -0.28, 1.05])
        .arc(INK, 0.16, 0.5, [0, -0.5, 1.03]);
      whiskers(b, '#ffffff', -0.42);
    }
  },
  poet: {
    name: 'Seaside Poet',
    shirt: '#7d1f3c',
    sleeve: '#ffffff',
    skin: '#f2c6a4',
    legs: '#24202e',
    pose: [0.3, -0.3],
    body: (b) => {
      [
        [0, 1.12, 0.3, 0.2],
        [-0.08, 0.98, 0.36, 0.17],
        [0.09, 0.9, 0.37, 0.17],
        [-0.06, 0.8, 0.37, 0.14],
        [0.05, 0.7, 0.36, 0.12]
      ].forEach(([x, y, z, r]) => b.ball('#ffffff', [r, r * 0.6, r * 0.5], [x, y, z]));
      b.ball('#e0261b', [0.06, 0.07, 0.04], [0, 1.08, 0.45]);
      for (const s of [-1, 1]) b.ball('#ffffff', [0.2, 0.2, 0.2], [s * 0.36, 1.0, 0]);
    },
    head: (b) => {
      b.ball('#5b3a25', [1.02, 0.9, 0.92], [0, 0.3, -0.2]);
      person(b, '#f2c6a4');
      [
        [-0.75, 0.66, 0.35, 0.36],
        [-0.4, 0.88, 0.5, 0.4],
        [0.02, 0.96, 0.5, 0.42],
        [0.45, 0.88, 0.46, 0.4],
        [0.78, 0.64, 0.32, 0.36],
        [-0.95, 0.3, 0.1, 0.26],
        [0.95, 0.3, 0.1, 0.26],
        [-0.2, 0.72, 0.74, 0.24],
        [0.3, 0.74, 0.7, 0.22]
      ].forEach(([x, y, z, r], i) => b.ball('#5b3a25', [r, r * 0.7, r * 0.8], [x, y, z], [0, 0, i % 2 ? 0.4 : -0.4]));
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.18, 0.17, 0.1], [s * 0.34, 0.12, 0.84])
          .ball(INK, [0.09, 0.1, 0.06], [s * 0.34 + 0.08, 0.14, 0.92], undefined, false)
          .pill('#5b3a25', 0.04, 0.2, [s * 0.35, 0.38 + (s > 0 ? 0.07 : 0), 0.86], [0, 0, 1.4], false)
          .ball('#f5a08c', [0.14, 0.09, 0.05], [s * 0.56, -0.18, 0.74], undefined, false);
      }
      b.ball('#e3ab88', [0.12, 0.18, 0.15], [0, -0.08, 0.95]).pill('#8a3a3a', 0.035, 0.2, [0.03, -0.45, 0.83], [0, 0, 1.45], false);
    }
  },
  grin: {
    name: 'Captain Grin',
    shirt: '#e8201c',
    skin: '#e8201c',
    legs: '#b01512',
    body: (b) => {
      b.tube('#ffffff', 0.18, 0.05, [0, 0.9, 0.36], [1.5, 0, 0])
        .pill('#e8201c', 0.04, 0.1, [0, 0.94, 0.41], undefined, false)
        .ball('#e8201c', [0.045, 0.045, 0.03], [0, 0.8, 0.41], undefined, false);
    },
    head: (b) => {
      b.add(new THREE.CapsuleGeometry(0.76, 0.8, 14, 30), '#e8201c', [0, 0.2, 0]).ball('#ffc99a', [0.7, 0.66, 0.6], [0, -0.42, 0.28]);
      b.ball('#ffffff', [0.34, 0.42, 0.22], [-0.36, 0.72, 0.66])
        .ball('#ffffff', [0.34, 0.42, 0.22], [0.36, 0.72, 0.66])
        .ball(INK, [0.1, 0.15, 0.07], [-0.3, 0.7, 0.87], undefined, false)
        .ball(INK, [0.1, 0.15, 0.07], [0.3, 0.7, 0.87], undefined, false);
      b.cone('#e8201c', 0.24, 0.62, [0, 0.18, 1.0], [1.75, 0, 0]);
      b.ball(INK, [0.62, 0.36, 0.16], [0, -0.38, 0.79], undefined, false).ball('#ffffff', [0.56, 0.3, 0.16], [0, -0.38, 0.83], undefined, false);
      for (const x of [-0.32, -0.16, 0, 0.16, 0.32]) b.pill(INK, 0.016, 0.44 - Math.abs(x) * 0.5, [x, -0.38, 0.985 - x * x * 0.5], undefined, false);
      b.pill(INK, 0.016, 0.94, [0, -0.38, 0.97], [0, 0, 1.57], false);
    }
  },
  pirate: {
    name: 'Gold-Tooth Pirate',
    shirt: '#f4ead2',
    skin: '#8a5434',
    legs: '#3a2a4a',
    body: (b) => {
      b.ball('#8a5434', [0.15, 0.24, 0.1], [0, 0.98, 0.29]);
      b.box('#b5342c', [0.78, 0.14, 0.74], 0.06, [0, 0.62, 0]).box('#ffc21c', [0.18, 0.16, 0.05], 0.03, [0, 0.62, 0.39]);
    },
    head: (b) => {
      person(b, '#8a5434');
      b.ball('#ffc21c', [0.96, 0.4, 0.94], [0, 0.48, 0]);
      b.ball('#2b2833', [1.42, 0.3, 0.95], [0, 0.76, 0]).ball('#2b2833', [0.9, 0.8, 0.62], [0, 1.15, 0.02]);
      for (const s of [-1, 1]) b.ball('#2b2833', [0.42, 0.34, 0.5], [s * 1.12, 0.86, 0], [0, 0, s * 0.5]);
      b.pill('#ffffff', 0.05, 0.62, [0, 1.2, 0.69], [-0.1, 0, 1.1], false)
        .pill('#ffffff', 0.05, 0.62, [0, 1.2, 0.69], [-0.1, 0, -1.1], false)
        .ball('#ffffff', [0.24, 0.23, 0.12], [0, 1.28, 0.66], undefined, false)
        .box('#ffffff', [0.22, 0.14, 0.1], 0.03, [0, 1.07, 0.71], undefined, false);
      for (const s of [-1, 1]) b.ball('#2b2833', [0.065, 0.07, 0.04], [s * 0.09, 1.27, 0.78], undefined, false);
      b.ball('#ffffff', [0.2, 0.19, 0.1], [-0.36, 0.14, 0.82])
        .ball(INK, [0.1, 0.1, 0.06], [-0.34, 0.13, 0.91], undefined, false)
        .pill('#2b1a12', 0.05, 0.26, [-0.38, 0.37, 0.86], [0, 0, 1.35], false);
      b.ball('#2b2833', [0.3, 0.27, 0.12], [0.37, 0.12, 0.82])
        .pill('#2b2833', 0.035, 0.5, [0.14, 0.42, 0.88], [0, 0, 0.7], false)
        .pill('#2b2833', 0.035, 0.36, [0.72, 0.16, 0.6], [0, 0.9, 1.5], false);
      b.ball('#a3683f', [0.2, 0.18, 0.2], [0, -0.1, 0.97])
        .ball('#2b1a12', [0.42, 0.24, 0.3], [0, -0.82, 0.5])
        .ball('#5a1730', [0.42, 0.18, 0.1], [0, -0.44, 0.82]);
      teeth(b, -0.43, 0.93, 6, 0.12, 0.15, 1);
      b.ring('#ffc21c', 0.15, 0.04, [0.98, -0.34, 0.08]);
    }
  },
  sergeant: {
    name: 'Sergeant Moustache',
    shirt: '#6f7a5a',
    skin: '#e8b08e',
    legs: '#3f4634',
    body: (b) => {
      b.box('#3b3f48', [0.72, 0.56, 0.74], 0.1, [0, 0.84, 0]);
      for (const s of [-1, 1])
        b.box('#525763', [0.24, 0.2, 0.1], 0.03, [s * 0.17, 0.7, 0.39]).box('#525763', [0.12, 0.3, 0.06], 0.02, [s * 0.22, 1.02, 0.35], [-0.3, 0, 0]);
    },
    head: (b) => {
      person(b, '#e8b08e')
        .ball('#6a4f3e', [0.94, 0.74, 0.92], [0, 0.34, -0.1])
        .ball('#e8b08e', [0.78, 0.56, 0.6], [0, 0.22, 0.36], undefined, false)
        .ball('#4a2d20', [0.05, 0.05, 0.03], [0.06, 0.6, 0.83], undefined, false);
      for (const s of [-1, 1])
        b.ball('#ffffff', [0.2, 0.15, 0.1], [s * 0.36, 0.14, 0.86])
          .ball('#3f6d8a', [0.09, 0.09, 0.06], [s * 0.34, 0.13, 0.95], undefined, false)
          .ball(INK, [0.045, 0.045, 0.04], [s * 0.34, 0.13, 0.99], undefined, false)
          .pill('#4a2d20', 0.06, 0.3, [s * 0.36, 0.34, 0.92], [0, 0, 1.57 + s * 0.35], false)
          .ball('#2b1a12', [0.5, 0.27, 0.25], [s * 0.34, -0.42, 0.92], [0, 0, -s * 0.3])
          .ball('#2b1a12', [0.24, 0.16, 0.16], [s * 0.82, -0.62, 0.72], [0, 0, -s * 0.5])
          .ball('#2b1a12', [0.12, 0.14, 0.1], [s * 1.0, -0.55, 0.62], [0, 0, -s * 0.2]);
      b.ball('#d99775', [0.2, 0.24, 0.22], [0, -0.1, 1.0]);
    }
  },
  outlaw: {
    name: 'Whisker Outlaw',
    shirt: '#8d8b88',
    skin: '#dd8a3c',
    legs: '#4d4a4a',
    body: (b) => {
      for (const s of [-1, 1]) b.box('#5b5958', [0.09, 0.6, 0.05], 0.02, [s * 0.24, 0.9, 0.29], [0, s * 0.55, 0]);
      b.box('#24222a', [0.66, 0.42, 0.07], 0.03, [0, 0.76, 0.42])
        .box('#ffffff', [0.42, 0.05, 0.02], 0.008, [0, 0.87, 0.465], undefined, false)
        .box('#ffffff', [0.5, 0.11, 0.02], 0.008, [0, 0.75, 0.465], undefined, false)
        .box('#ffffff', [0.3, 0.04, 0.02], 0.008, [0, 0.63, 0.465], undefined, false);
    },
    head: (b) => {
      for (const s of [-1, 1])
        b.cone('#dd8a3c', 0.34, 0.52, [s * 0.82, 0.72, 0], [0, 0, -s * 0.55]).cone(
          '#8a4a22',
          0.19,
          0.34,
          [s * 0.8, 0.68, 0.18],
          [0, 0, -s * 0.55],
          false
        );
      b.ball('#dd8a3c', [1.2, 0.92, 0.9], [0, -0.04, 0])
        .ball('#dd8a3c', [0.42, 0.38, 0.34], [-0.78, -0.4, 0.38])
        .ball('#dd8a3c', [0.42, 0.38, 0.34], [0.78, -0.4, 0.38]);
      b.ball('#24222a', [0.36, 0.34, 0.14], [-0.46, 0.16, 0.82])
        .pill('#24222a', 0.035, 0.95, [0.14, 0.58, 0.76], [-0.35, 0, -0.95], false)
        .pill('#24222a', 0.035, 0.34, [-0.94, 0.2, 0.56], [0, -0.8, 1.4], false);
      b.ball('#fff8ec', [0.29, 0.24, 0.14], [0.48, 0.14, 0.82])
        .ball('#9db83a', [0.19, 0.19, 0.09], [0.45, 0.12, 0.9], undefined, false)
        .ball(INK, [0.07, 0.15, 0.05], [0.44, 0.12, 0.97], undefined, false);
      lid(b, '#b86a28', 0.48, 0.16, 0.29, 0.84, 0.5, 0.3);
      b.ball('#f08f86', [0.13, 0.09, 0.08], [0, 0.02, 0.96], undefined, false);
      for (const s of [-1, 1]) b.ball('#ffffff', [0.25, 0.4, 0.22], [s * 0.24, -0.34, 0.86], [0, 0, s * 0.45]);
      b.arc(INK, 0.2, 0.3, [0, -0.76, 0.88], true);
      for (const x of [-0.18, 0, 0.18]) stripe(b, '#8a4a22', x, 0.62, 0.68, -x);
      for (const s of [-1, 1]) stripe(b, '#8a4a22', s * 1.08, 0.0, 0.38, 1.3);
      whiskers(b, '#ffffff', -0.42);
    }
  },
  nervousdog: {
    name: 'Totally Fine Dog',
    shirt: '#fff4e2',
    skin: '#d9995c',
    legs: '#d9995c',
    head: (b) => {
      b.ball('#d9995c', [0.94, 1, 0.9], [0, 0, 0]).ball('#fff4e2', [0.2, 0.62, 0.2], [0, 0.42, 0.74], [-0.45, 0, 0], false);
      for (const s of [-1, 1])
        b.ball('#a8652f', [0.3, 0.42, 0.14], [s * 0.96, 0.55, 0.1], [0.2, 0, s * 0.75])
          .ball('#fffdf5', [0.3, 0.32, 0.24], [s * 0.45, 0.28, 0.76])
          .ball(INK, [0.11, 0.11, 0.07], [s * 0.53, 0.3, 0.98], undefined, false)
          .pill('#a8652f', 0.04, 0.2, [s * 0.46, 0.7, 0.74], [-0.5, 0, 1.57 - s * 0.35], false);
      b.ball('#fff4e2', [0.66, 0.46, 0.46], [0, -0.42, 0.66])
        .ball(INK, [0.23, 0.17, 0.15], [0, -0.1, 1.1])
        .ball('#5a1730', [0.56, 0.2, 0.14], [0, -0.48, 1.02]);
      teeth(b, -0.42, 1.17, 8, 0.115, 0.12);
      teeth(b, -0.56, 1.15, 6, 0.11, 0.1);
      b.ball('#7fd8ff', [0.08, 0.13, 0.06], [0.82, 0.72, 0.5]);
    }
  },
  grandpa: {
    name: 'Unimpressed Grandpa',
    shirt: '#3f6fa3',
    sleeve: '#a39e90',
    skin: '#f0b898',
    legs: '#5b5648',
    pose: [-0.15, 0.15],
    body: (b) => coat(b, '#a39e90', '#8d8878'),
    head: (b) => {
      for (const s of [-1, 1])
        [
          [0.9, 0.3, -0.25, 0.32],
          [1.0, 0.02, -0.2, 0.32],
          [0.9, -0.26, -0.25, 0.27]
        ].forEach(([x, y, z, r]) => b.ball('#eceef0', [r, r, r], [s * x, y, z]));
      b.ball('#eceef0', [0.86, 0.5, 0.4], [0, -0.05, -0.65]);
      person(b, '#f0b898').ball('#f0b898', [0.84, 0.72, 0.8], [0, 0.42, -0.02], undefined, true);
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.18, 0.13, 0.1], [s * 0.36, 0.08, 0.84]).ball(INK, [0.08, 0.08, 0.05], [s * 0.35, 0.07, 0.93], undefined, false);
        lid(b, '#dfa080', s * 0.36, 0.1, 0.18, 0.85, 0.45, s * 0.2);
        b.ring('#8a6a2c', 0.27, 0.035, [s * 0.36, 0.06, 0.99]);
        b.pill('#eceef0', 0.065, 0.26, [s * 0.38, 0.42, 0.88], [0, 0, 1.57 + s * 0.3], false)
          .ball('#f0b898', [0.26, 0.3, 0.22], [s * 0.5, -0.56, 0.54])
          .pill('#c98a6c', 0.022, 0.24, [s * 0.36, -0.36, 0.86], [0, 0, s * 0.5], false);
      }
      b.pill('#8a6a2c', 0.03, 0.12, [0, 0.12, 1.0], [0, 0, 1.57], false)
        .ball('#e3a080', [0.19, 0.25, 0.22], [0, -0.14, 0.98])
        .arc('#7a3a35', 0.26, 0.35, [0, -0.74, 0.86], true);
      for (const y of [0.68, 0.8]) b.pill('#d99f80', 0.02, 0.5, [0, y, 0.78 - (y - 0.68) * 0.6], [0, 0, 1.57], false);
    }
  },
  sealion: {
    name: 'Screaming Sea Lion',
    shirt: '#7a6250',
    skin: '#5e4a3c',
    legs: '#5e4a3c',
    pose: [-1.0, 1.0],
    body: (b) => b.ball('#a88c74', [0.26, 0.4, 0.14], [0, 0.8, 0.27]),
    head: (b) => {
      b.ball('#7a6250', [0.9, 1.0, 0.88], [0, 0.04, 0]).ball('#7a6250', [0.4, 0.3, 0.3], [0, 0.22, 0.78]);
      for (const s of [-1, 1]) {
        b.ball('#5e4a3c', [0.09, 0.2, 0.07], [s * 0.9, 0.14, 0.05], [0, 0, s * 0.5])
          .ball(INK, [0.17, 0.19, 0.1], [s * 0.44, 0.5, 0.72])
          .ball('#ffffff', [0.06, 0.06, 0.04], [s * 0.44 + 0.05, 0.57, 0.81], undefined, false)
          .pill('#5e4a3c', 0.04, 0.2, [s * 0.44, 0.78, 0.62], [-0.6, 0, 1.57 + s * 0.45], false);
        for (const k of [0, 1, 2]) b.pill('#f4ead2', 0.018, 0.5, [s * 0.62, 0.22 - k * 0.12, 0.86], [0, -s * 0.5, -s * (1.35 + k * 0.2)], false);
      }
      b.ball(INK, [0.17, 0.12, 0.1], [0, 0.36, 1.06], undefined, false)
        .ball('#5a1730', [0.42, 0.5, 0.2], [0, -0.36, 0.78])
        .ball('#ff6f91', [0.26, 0.22, 0.12], [0, -0.58, 0.92], undefined, false);
      for (const s of [-1, 1]) b.cone('#ffffff', 0.06, 0.16, [s * 0.2, -0.02, 0.98], [Math.PI, 0, 0], false);
    }
  },
  penguin: {
    name: 'Leaving Penguin',
    shirt: '#2a2d45',
    skin: '#2a2d45',
    legs: '#ffae2b',
    pose: [-0.35, 0.35],
    body: (b) => {
      b.ball('#ffffff', [0.3, 0.42, 0.14], [0, 0.8, 0.26]).box('#d6483c', [0.5, 0.52, 0.26], 0.09, [0, 0.9, -0.42]);
      for (const s of [-1, 1]) b.box('#a83228', [0.08, 0.5, 0.05], 0.02, [s * 0.23, 0.95, 0.32], [0, s * 0.5, 0]);
    },
    head: (b) => {
      b.ball('#2a2d45', [0.96, 0.98, 0.92], [0, 0, 0]);
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.44, 0.6, 0.3], [s * 0.34, -0.08, 0.66], undefined, false)
          .ball('#ffcf5c', [0.12, 0.28, 0.2], [s * 0.82, -0.3, 0.42], undefined, false)
          .ball(INK, [0.11, 0.12, 0.07], [s * 0.34, 0.12, 0.95], undefined, false)
          .ball('#ffffff', [0.04, 0.04, 0.03], [s * 0.34 + 0.04, 0.17, 1.01], undefined, false);
        lid(b, '#2a2d45', s * 0.34, 0.14, 0.2, 0.9, 0.85, -s * 0.25);
      }
      b.cone('#ffae2b', 0.19, 0.5, [0, -0.14, 1.1], [1.75, 0, 0]);
    }
  },
  monkey: {
    name: 'Cuddle Monkey',
    shirt: '#8a5c3a',
    skin: '#f0c49c',
    legs: '#8a5c3a',
    hands: ['ball', 'teddy'],
    pose: [-0.2, 0.55],
    body: (b) => b.ball('#f0c49c', [0.24, 0.34, 0.12], [0, 0.8, 0.28]),
    head: (b) => {
      b.ball('#8a5c3a', [0.98, 0.96, 0.9], [0, 0.04, 0]);
      for (const s of [-1, 1])
        b.ball('#8a5c3a', [0.36, 0.38, 0.15], [s * 1.06, 0.05, 0])
          .ball('#f0c49c', [0.24, 0.26, 0.1], [s * 1.07, 0.05, 0.1], undefined, false)
          .ball('#f0c49c', [0.4, 0.42, 0.28], [s * 0.3, 0.2, 0.66], undefined, false);
      b.ball('#f0c49c', [0.58, 0.42, 0.42], [0, -0.36, 0.64]);
      for (const s of [-1, 1])
        b.ball(INK, [0.2, 0.24, 0.12], [s * 0.32, 0.2, 0.88], undefined, false)
          .ball('#ffffff', [0.08, 0.08, 0.05], [s * 0.32 + 0.06, 0.3, 0.97], undefined, false)
          .ball('#ffffff', [0.04, 0.04, 0.03], [s * 0.32 - 0.06, 0.12, 0.99], undefined, false)
          .pill('#5f3c24', 0.035, 0.16, [s * 0.34, 0.56, 0.82], [-0.3, 0, 1.57 - s * 0.4], false)
          .ball('#5f3c24', [0.04, 0.03, 0.03], [s * 0.07, -0.2, 1.05], undefined, false);
      b.arc(INK, 0.15, 0.45, [0, -0.36, 1.06]);
      for (const x of [-0.14, 0, 0.14]) b.cone('#8a5c3a', 0.12, 0.4, [x, 1.08, 0.05], [0, 0, -x * 3]);
    }
  },
  zebra: {
    name: 'Runaway Zebra',
    shirt: '#ffffff',
    skin: '#3a3744',
    legs: '#ffffff',
    pose: [-0.7, 0.7],
    body: (b) => {
      for (const [y, r] of [
        [0.62, 0.365],
        [0.82, 0.375],
        [1.0, 0.365]
      ])
        b.add(new THREE.TorusGeometry(r - 0.02, 0.045, 8, 26), '#3a3744', [0, y, 0], [1.57, 0, 0], false);
    },
    head: (b) => {
      b.ball('#ffffff', [0.8, 0.96, 0.82], [0, 0.14, 0]).ball('#3a3744', [0.58, 0.46, 0.5], [0, -0.5, 0.56]);
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.16, 0.38, 0.12], [s * 0.62, 1.06, -0.05], [0, 0, -s * 0.35]).ball(
          '#ff9ec4',
          [0.09, 0.26, 0.06],
          [s * 0.62, 1.06, 0.05],
          [0, 0, -s * 0.35],
          false
        );
        b.ball('#ffffff', [0.27, 0.3, 0.2], [s * 0.4, 0.32, 0.7])
          .ball(INK, [0.09, 0.09, 0.06], [s * 0.36, 0.34, 0.89], undefined, false)
          .ball('#ffffff', [0.07, 0.05, 0.04], [s * 0.2, -0.36, 1.02], undefined, false);
        for (const [y, z] of [
          [0.0, 0.5],
          [-0.2, 0.5],
          [0.55, 0.42]
        ])
          b.pill('#3a3744', 0.055, 0.26, [s * 0.7, y, z], [0, -s * 0.6, 1.57 + s * 0.3], false);
      }
      for (const x of [-0.14, 0.14]) b.pill('#3a3744', 0.05, 0.26, [x, 0.78, 0.6], [-0.75, 0, -x], false);
      for (let i = 0; i < 7; i++)
        b.box(i % 2 ? '#ffffff' : '#3a3744', [0.16, 0.4, 0.2], 0.05, [0, 1.16 - Math.max(0, i - 2) * 0.17, 0.3 - i * 0.2], [0.35 - i * 0.22, 0, 0]);
      b.ball('#5a1730', [0.28, 0.12, 0.08], [0, -0.66, 0.98], undefined, false);
      teeth(b, -0.61, 1.06, 4, 0.1, 0.09);
      b.ball('#7fd8ff', [0.07, 0.12, 0.05], [0.78, 0.66, 0.4]);
    }
  },
  llama: {
    name: 'Judging Llama',
    shirt: '#f2e6d2',
    skin: '#f2e6d2',
    legs: '#cdb894',
    body: (b) => {
      for (let i = 0; i < 9; i++) b.ball('#f2e6d2', [0.17, 0.16, 0.14], [Math.sin(i * 2.4) * 0.25, 0.6 + i * 0.055, 0.24]);
      b.add(new THREE.TorusGeometry(0.27, 0.06, 8, 24), '#e0457b', [0, 1.14, 0], [1.57, 0, 0]).ball('#33c4ff', [0.08, 0.08, 0.06], [0, 1.1, 0.33]);
    },
    head: (b) => {
      b.ball('#f2e6d2', [0.74, 0.98, 0.76], [0, 0.04, 0]).ball('#fff7ea', [0.44, 0.34, 0.46], [0, -0.32, 0.66]);
      for (const s of [-1, 1]) {
        b.ball('#f2e6d2', [0.15, 0.48, 0.12], [s * 0.5, 1.12, -0.05], [0, 0, -s * 0.22]).ball(
          '#e8b3a8',
          [0.08, 0.34, 0.06],
          [s * 0.5, 1.12, 0.05],
          [0, 0, -s * 0.22],
          false
        );
        b.ball('#ffffff', [0.24, 0.2, 0.14], [s * 0.37, 0.24, 0.64]).ball(INK, [0.11, 0.12, 0.07], [s * 0.37 + 0.1, 0.2, 0.75], undefined, false);
        lid(b, '#d9c6a4', s * 0.37, 0.25, 0.24, 0.66, 0.5, s * 0.12);
        for (const k of [-1, 0, 1]) b.pill(INK, 0.018, 0.1, [s * 0.37 + k * 0.12, 0.26, 0.84], [0.8, 0, -k * 0.4], false);
        b.ball('#8a6a4a', [0.05, 0.04, 0.03], [s * 0.11, -0.2, 1.09], undefined, false);
      }
      [
        [-0.28, 0.9, 0.25],
        [0.02, 1.02, 0.3],
        [0.3, 0.9, 0.25],
        [0, 0.82, 0.48]
      ].forEach(([x, y, z]) => b.ball('#fff7ea', [0.28, 0.26, 0.26], [x, y, z]));
      b.pill('#8a4a3a', 0.03, 0.2, [0.02, -0.42, 1.08], [0, 0, 1.75], false);
    }
  },
  goose: {
    name: 'Honking Goose',
    shirt: '#ffffff',
    skin: '#ffffff',
    legs: '#ff9b2b',
    pose: [-1.3, 1.3],
    body: (b) => b.ball('#ffffff', [0.42, 0.42, 0.44], [0, 0.78, -0.04]),
    head: (b) => {
      b.ball('#ffffff', [0.8, 0.82, 0.8], [0, 0.16, 0]).pill('#ffffff', 0.4, 0.5, [0, -0.6, 0]);
      b.ball('#ff9b2b', [0.36, 0.15, 0.52], [0, 0.16, 1.0], [-0.3, 0, 0])
        .ball('#ff9b2b', [0.32, 0.11, 0.42], [0, -0.3, 0.86], [0.4, 0, 0])
        .ball('#5a1730', [0.27, 0.2, 0.3], [0, -0.06, 0.82], undefined, false)
        .ball('#ff6f91', [0.12, 0.05, 0.28], [0, -0.16, 1.0], [0.3, 0, 0], false);
      for (const s of [-1, 1])
        b.ball('#ffffff', [0.2, 0.22, 0.12], [s * 0.4, 0.46, 0.62])
          .ball(INK, [0.09, 0.09, 0.06], [s * 0.37, 0.43, 0.74], undefined, false)
          .pill(INK, 0.055, 0.3, [s * 0.38, 0.7, 0.62], [-0.4, 0, 1.57 + s * 0.5], false);
      for (const x of [-0.12, 0.05, 0.18]) b.cone('#ffffff', 0.08, 0.34, [x, 1.06, -0.05], [0, 0, -x * 3]);
    }
  },
  pigeon: {
    name: 'Gym Pigeon',
    shirt: '#ff6a4d',
    sleeve: '#8d97ad',
    skin: '#8d97ad',
    legs: '#e0607a',
    hands: ['ball', 'dumbbell'],
    pose: [-0.75, 2.2],
    body: (b) => {
      for (const s of [-1, 1])
        b.ball('#8d97ad', [0.24, 0.22, 0.2], [s * 0.38, 1.02, 0]).pill('#ffffff', 0.035, 0.3, [s * 0.2, 0.95, 0.33], [-0.1, 0, s * 0.2], false);
    },
    head: (b) => {
      b.ball('#8d97ad', [0.86, 0.9, 0.84], [0, 0.1, 0])
        .ball('#3f9d8a', [0.7, 0.3, 0.68], [0, -0.64, 0])
        .ball('#9a5cb4', [0.62, 0.24, 0.6], [0, -0.82, 0]);
      b.add(new THREE.TorusGeometry(0.83, 0.1, 8, 34), '#ffd23f', [0, 0.52, 0], [1.45, 0, 0]);
      for (const s of [-1, 1])
        b.ball('#ffffff', [0.28, 0.28, 0.16], [s * 0.5, 0.16, 0.66])
          .ball('#ff8a2b', [0.2, 0.2, 0.1], [s * 0.51, 0.16, 0.76], undefined, false)
          .ball(INK, [0.09, 0.09, 0.05], [s * 0.51, 0.16, 0.84], undefined, false);
      b.cone('#4a4a58', 0.15, 0.46, [0, -0.1, 1.02], [1.85, 0, 0]).ball('#ffffff', [0.17, 0.1, 0.12], [0, 0.04, 0.88]);
    }
  },
  raccoon: {
    name: 'Trash Raccoon',
    shirt: '#8b8f98',
    skin: '#4b4a55',
    legs: '#4b4a55',
    hands: ['ball', 'pizza'],
    pose: [-0.3, 1.6],
    body: (b) => b.ball('#c9ccd3', [0.25, 0.36, 0.12], [0, 0.8, 0.28]),
    head: (b) => {
      b.tube('#aeb7bb', 0.86, 0.12, [0.06, 0.96, -0.05], [0.1, 0, -0.14]);
      b.tube('#8f999e', 0.2, 0.12, [0.08, 1.07, -0.05], [0.1, 0, -0.14]);
      for (const s of [-1, 1])
        b.ball('#8b8f98', [0.27, 0.3, 0.13], [s * 0.78, 0.7, 0.05], [0, 0, -s * 0.5]).ball(
          '#ffffff',
          [0.16, 0.18, 0.07],
          [s * 0.78, 0.69, 0.15],
          [0, 0, -s * 0.5],
          false
        );
      b.ball('#8b8f98', [1.06, 0.88, 0.88], [0, 0, 0]);
      for (const s of [-1, 1])
        b.ball('#f1f1f4', [0.42, 0.18, 0.2], [s * 0.45, 0.42, 0.68], [0, 0, -s * 0.3], false)
          .ball('#35343f', [0.42, 0.27, 0.22], [s * 0.45, 0.1, 0.74], [0, 0, s * 0.35], false)
          .ball('#ffffff', [0.2, 0.2, 0.1], [s * 0.4, 0.14, 0.93], undefined, false)
          .ball(INK, [0.12, 0.13, 0.06], [s * 0.39, 0.14, 1.0], undefined, false)
          .ball('#ffffff', [0.04, 0.04, 0.03], [s * 0.39 + 0.05, 0.2, 1.05], undefined, false);
      b.ball('#f1f1f4', [0.42, 0.3, 0.38], [0, -0.34, 0.78])
        .ball(INK, [0.13, 0.1, 0.09], [0, -0.2, 1.14], undefined, false)
        .arc(INK, 0.17, 0.35, [0, -0.34, 1.1]);
      whiskers(b, '#ffffff', -0.36);
    }
  },
  capybara: {
    name: 'Chill Capybara',
    shirt: '#a8703f',
    skin: '#8a5a32',
    legs: '#8a5a32',
    pose: [-0.1, 0.1],
    body: (b) => b.add(new THREE.TorusGeometry(0.4, 0.13, 10, 28), '#ff8fb8', [0, 0.66, 0], [1.57, 0, 0]),
    head: (b) => {
      b.box('#a8703f', [1.5, 1.4, 1.35], 0.5, [0, 0.0, -0.1]).box('#8a5a32', [1.05, 0.86, 0.8], 0.32, [0, -0.28, 0.66]);
      for (const s of [-1, 1]) {
        b.ball('#8a5a32', [0.17, 0.2, 0.11], [s * 0.6, 0.72, -0.15], [0, 0, -s * 0.4]).ball(
          INK,
          [0.14, 0.12, 0.08],
          [s * 0.5, 0.3, 0.6],
          undefined,
          false
        );
        lid(b, '#a8703f', s * 0.5, 0.33, 0.17, 0.6, 0.45);
        b.ball('#4a2d20', [0.09, 0.06, 0.04], [s * 0.2, -0.02, 1.06], [0, 0, -s * 0.5], false);
      }
      b.pill('#4a2d20', 0.028, 0.34, [0, -0.45, 1.06], [0, 0, 1.57], false)
        .ball('#ff9b2b', [0.34, 0.32, 0.34], [0, 0.98, 0.02])
        .ball('#3f9a35', [0.18, 0.04, 0.1], [0.12, 1.31, 0.02], [0, 0, 0.3], false);
    }
  },
  manager: {
    name: 'Manager, Please',
    shirt: '#c94f8a',
    skin: '#f5c6a5',
    legs: '#f7f1e6',
    pose: [-0.45, 1.5],
    body: (b) => {
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.3;
        b.ball('#ffffff', [0.055, 0.055, 0.05], [Math.sin(a) * 0.3, 1.06 - Math.cos(a) * 0.1, 0.24 + Math.cos(a) * 0.1], undefined, false);
      }
      b.box('#7d3cc0', [0.3, 0.26, 0.14], 0.05, [-0.48, 0.5, 0.05]);
    },
    head: (b) => {
      b.ball('#e8bd5a', [1.06, 0.92, 0.94], [0, 0.26, -0.18]);
      person(b, '#f5c6a5');
      for (const [x, y, z, r, t] of [
        [-0.55, 0.74, 0.4, 0.5, 0.7],
        [-0.05, 0.88, 0.42, 0.52, 0.35],
        [0.5, 0.74, 0.42, 0.46, -0.55],
        [-0.94, 0.2, 0.18, 0.4, 1.35],
        [0.95, 0.3, 0.1, 0.36, -1.4]
      ])
        b.ball('#f4d27a', [r, r * 0.5, r * 0.7], [x, y, z], [0, 0, t]);
      for (let i = 0; i < 6; i++) b.cone(i % 2 ? '#c99638' : '#f4d27a', 0.16, 0.52, [(i - 2.5) * 0.26, 0.92, -0.5], [-0.85, 0, (2.5 - i) * 0.22]);
      for (const s of [-1, 1]) {
        b.ball('#ffffff', [0.2, 0.15, 0.1], [s * 0.36, 0.12, 0.84])
          .ball('#3d8fc4', [0.09, 0.09, 0.06], [s * 0.35, 0.11, 0.93], undefined, false)
          .ball(INK, [0.045, 0.045, 0.04], [s * 0.35, 0.11, 0.98], undefined, false);
        lid(b, '#5fc3d6', s * 0.36, 0.13, 0.2, 0.85, 0.5, s * 0.25);
        b.pill('#a8782c', 0.04, 0.24, [s * 0.36, 0.4 + (s > 0 ? 0.08 : 0), 0.88], [0, 0, 1.57 + s * 0.3], false);
        b.ring('#ffc21c', 0.11, 0.03, [s * 0.96, -0.34, 0.08]);
      }
      b.ball('#e5a883', [0.13, 0.18, 0.15], [0, -0.1, 0.95])
        .ball('#d6336c', [0.2, 0.09, 0.08], [0, -0.48, 0.84], undefined, false)
        .pill('#7a1f42', 0.018, 0.22, [0, -0.48, 0.92], [0, 0, 1.5], false);
    }
  }
} satisfies Record<string, CastMember>;

export type CastId = keyof typeof CAST;

/** A hand at the end of an arm that hangs down from the origin. */
export function hand(b: PartBuilder, kind: HandKind, skin: string, side: 'left' | 'right'): void {
  const y = -0.52;
  b.ball(skin, [0.14, 0.14, 0.14], [0, y, 0]);
  if (kind === 'thumb') b.pill(skin, 0.055, 0.16, [side === 'left' ? -0.15 : 0.15, y - 0.04, 0.04], [0, 0, 1.57]);
  if (kind === 'horns') b.pill(skin, 0.04, 0.22, [-0.09, y - 0.2, 0], [0, 0, -0.15]).pill(skin, 0.04, 0.18, [0.1, y - 0.18, 0], [0, 0, 0.25]);
  if (kind === 'teddy') {
    b.ball('#e0a050', [0.17, 0.19, 0.15], [0, y - 0.16, 0.12])
      .ball('#e0a050', [0.16, 0.15, 0.14], [0, y + 0.1, 0.16])
      .ball('#f7d9a8', [0.07, 0.05, 0.05], [0, y + 0.07, 0.3], undefined, false);
    for (const s of [-1, 1])
      b.ball('#e0a050', [0.06, 0.06, 0.04], [s * 0.12, y + 0.22, 0.14]).ball(INK, [0.02, 0.02, 0.02], [s * 0.05, y + 0.13, 0.3], undefined, false);
  }
  if (kind === 'dumbbell') {
    b.pill('#4a4a58', 0.04, 0.5, [0, y - 0.08, 0.06], [0, 0, 1.57]);
    for (const s of [-1, 1]) b.tube('#24222a', 0.17, 0.14, [s * 0.3, y - 0.08, 0.06], [0, 0, 1.57]);
  }
  if (kind === 'pizza')
    b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 20, 1, false, -0.45, 0.9), '#ffd05c', [0, y - 0.05, 0.1], [1.57, 0, 0])
      .ball('#d6402c', [0.05, 0.05, 0.03], [-0.04, y - 0.2, 0.14], undefined, false)
      .ball('#d6402c', [0.045, 0.045, 0.03], [0.05, y - 0.27, 0.14], undefined, false);
  if (kind === 'phone')
    b.box('#24222a', [0.26, 0.46, 0.06], 0.03, [0, y - 0.16, 0.1]).ball('#8fc7e8', [0.04, 0.04, 0.02], [0.06, y - 0.3, 0.14], undefined, false);
}
