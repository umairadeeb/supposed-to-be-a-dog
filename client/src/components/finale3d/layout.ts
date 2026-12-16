// Turns the final standings into places on the 3D stage. Characters, name labels, cats and the camera all read
// this one result, so they can never disagree.
import * as THREE from 'three';
import { CATS_PER_ATTACK } from '../../protocol';
import type { Mood } from '../finale/Character';
import type { Standing } from '../finale/Finale';
import type { Vec3 } from './build';

export interface Spot {
  entry: Standing;
  mood: Mood;
  at: Vec3;
  scale: number;
  label: Label;
}

/** A DOM text on top of the canvas, in percent of the stage. */
export interface Label {
  x: number;
  y: number;
  width: number;
}

export interface Block {
  at: Vec3;
  size: Vec3;
  color: string;
}

export interface StageLayout {
  spots: Spot[];
  blocks: Block[];
  ranks: Array<Label & { rank: number }>;
  camera: THREE.PerspectiveCamera;
  /** What the camera sees at z = 0, for things placed in percent of the stage. */
  view: { width: number; height: number; centerY: number };
}

const STEPS = [
  { height: 1.8, color: '#ffd23f' },
  { height: 1.25, color: '#cdd5ee' },
  { height: 0.85, color: '#eda66b' }
] as const;
const RISER = '#b98a5a';
/** Room above a character's feet for ears, hats, the trophy and a hop. */
const TALL = { champion: 3.45, cheer: 3, stand: 2.75 } as const;
/** How much higher each row behind stands, so that every face stays visible. */
const ROW_RISE = 1.75;
const ROW_DEPTH = 1.3;
const DEPTH = 1.7;
const GAP = 0.08;
const BELOW = 0.55;

interface Group {
  members: Standing[];
  base: number;
  color: string;
  cols: number;
  cell: number;
  scale: number;
  width: number;
  height: number;
}

function group(members: Standing[], base: number, color: string, cols: number): Group {
  const beside = members[0]?.mood === 'stand';
  const count = members.length;
  const scale = beside ? (cols > 1 || count > 3 ? 0.68 : 0.8) : count > 6 ? 0.7 : count > 3 ? 0.85 : 1;
  const cell = (beside ? 1.5 : 1.75) * scale;
  const used = Math.max(1, Math.min(cols, count));
  const rows = Math.max(1, Math.ceil(count / used));
  const tall = count ? TALL[members[0].mood] : 0;
  return {
    members, base, color, scale, cell, cols: used,
    width: count ? used * cell + (base ? 0.1 : 0) : 1.3,
    height: base + ((rows - 1) * ROW_RISE + tall) * scale
  };
}

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Tries every sensible number of columns and keeps the one that shows the characters largest without anyone towering over the winner. */
function arrange(standings: Standing[], aspect: number): Group[] {
  const on = (step: number) => standings.filter((entry) => entry.step === step);
  const rest = on(3);
  const tied = Math.max(...[0, 1, 2].map((step) => on(step).length));
  let best: Group[] = [];
  let bestCost = Infinity;
  for (const stepCols of range(Math.min(3, tied), Math.max(3, tied))) {
    for (const sideCols of range(1, Math.max(1, Math.ceil(rest.length / 2)))) {
      const step = (index: 0 | 1 | 2) => group(on(index), STEPS[index].height, STEPS[index].color, stepCols);
      const side = (odd: number) => group(rest.filter((_, i) => i % 2 === odd), 0, RISER, sideCols);
      const groups = [step(1), step(0), step(2)];
      if (rest.length) groups.unshift(side(0));
      if (rest.length > 1) groups.push(side(1));
      const sides = groups.filter(({ base }) => base === 0);
      const winner = groups.find(({ base }) => base === STEPS[0].height)!;
      const towering = Math.max(0, ...sides.map(({ height }) => height / winner.height - 1));
      // An upright phone has height to spare and needs the width for faces.
      const cost = viewHeight(groups, aspect) * (1 + towering * (aspect < 1 ? 0.4 : 1));
      if (cost < bestCost) [best, bestCost] = [groups, cost];
    }
  }
  return best;
}

const widthOf = (groups: Group[]): number => groups.reduce((sum, { width }) => sum + width + GAP, GAP);
const heightOf = (groups: Group[]): number => Math.max(...groups.map(({ height }) => height)) + BELOW;
const viewHeight = (groups: Group[], aspect: number): number => Math.max(heightOf(groups), widthOf(groups) / aspect) * 1.06;

function cameraFor(groups: Group[], aspect: number): Pick<StageLayout, 'camera' | 'view'> {
  const height = viewHeight(groups, aspect);
  const needed = heightOf(groups);
  // Spare height on an upright phone goes mostly to the sky.
  const centerY = height / 2 - BELOW - (height - needed) * 0.35;
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.5);
  const distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, centerY + distance * 0.06, distance);
  camera.lookAt(0, centerY, 0);
  camera.far = distance + 60;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return { camera, view: { width: height * aspect, height, centerY } };
}

export function layoutStage(standings: Standing[], aspect: number): StageLayout {
  const groups = arrange(standings, aspect);
  const { camera, view } = cameraFor(groups, aspect);
  const labelAt = (at: Vec3, width: number): Label => {
    const point = new THREE.Vector3(...at).project(camera);
    return { x: (point.x + 1) * 50, y: (1 - point.y) * 50, width: (width / view.width) * 100 };
  };
  const spots: Spot[] = [];
  const blocks: Block[] = [];
  const ranks: StageLayout['ranks'] = [];
  let left = GAP - widthOf(groups) / 2;

  for (const { members, base, color, cols, cell, scale, width } of groups) {
    const x = left + width / 2;
    left += width + GAP;
    const rows = Math.max(1, Math.ceil(members.length / cols));
    for (let row = 0; row < rows; row += 1) {
      const y = base + row * ROW_RISE * scale;
      const z = -row * ROW_DEPTH * scale;
      // Sunk a little, so the rounded lower edge never shows.
      if (y > 0) blocks.push({ at: [x, y / 2 - 0.1, row ? z - 0.2 : 0], size: [width, y + 0.2, row ? ROW_DEPTH * scale : DEPTH], color });
      const line = members.slice(row * cols, (row + 1) * cols);
      line.forEach((entry, i) => {
        const at: Vec3 = [x + (i - (line.length - 1) / 2) * cell, y, z];
        // One row: the name is at the feet. More rows: it is above the head, where it covers no face.
        const name: Vec3 = rows > 1 ? [at[0], y + 2.6 * scale, z + 0.4] : base ? [at[0], base - 0.14, DEPTH / 2] : [at[0], -0.22, 0.4];
        spots.push({ entry, mood: entry.mood, at, scale, label: labelAt(name, cell) });
      });
    }
    if (base && members.length) ranks.push({ ...labelAt([x, (base - 0.46) / 2, DEPTH / 2], width), rank: members[0].rank });
  }
  return { spots, blocks, ranks, camera, view };
}

/** Percent of the stage to a point in front of the characters. */
export function toWorld({ view }: StageLayout, x: number, y: number): [number, number] {
  return [(x / 100 - 0.5) * view.width, view.centerY + (0.5 - y / 100) * view.height];
}

export interface CatRun {
  at: Vec3;
  scale: number;
  fromLeft: boolean;
}

/** One run per cat, shared out over the targets; without targets the cats cross the empty middle. */
export function catRuns(layout: StageLayout, targetIds: string[], seed: number): CatRun[] {
  const targets = layout.spots.filter((spot) => targetIds.includes(spot.entry.playerId));
  return Array.from({ length: CATS_PER_ATTACK }, (_, i) => {
    const fromLeft = (i + seed) % 2 === 0;
    const target = targets[i % Math.max(1, targets.length)];
    if (!target) return { at: [((i / (CATS_PER_ATTACK - 1)) * 0.6 - 0.3) * layout.view.width, 0, 1.6], scale: 0.8, fromLeft };
    // Cats on the same target stand side by side, every second one a little closer, so they do not merge.
    const nth = Math.floor(i / targets.length);
    const shared = Math.ceil((CATS_PER_ATTACK - (i % targets.length)) / targets.length);
    const aside = (nth - (shared - 1) / 2) * 0.62 * target.scale;
    return { at: [target.at[0] + aside, target.at[1], target.at[2] + 0.8 + (nth % 2) * 0.7], scale: 0.8 * target.scale, fromLeft };
  });
}
