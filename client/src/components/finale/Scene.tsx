// Outdoor backdrops: four CC0 photos (credits in assets/scenes/CREDITS.md). One is picked per game so every screen shows the same one.
import beachUrl from '../../assets/scenes/beach.jpg';
import lakeUrl from '../../assets/scenes/lake.jpg';
import parisUrl from '../../assets/scenes/paris.jpg';
import parkUrl from '../../assets/scenes/park.jpg';

interface Backdrop {
  name: string;
  url: string;
  /** Ground the podium stands on, drawn over the lower part of the photo. */
  ground: string;
  edge: string;
}

export const SCENES: readonly Backdrop[] = [
  { name: 'paris', url: parisUrl, ground: '#6d7183', edge: '#a9adbd' },
  { name: 'lake', url: lakeUrl, ground: '#4d6b4a', edge: '#86a67f' },
  { name: 'beach', url: beachUrl, ground: '#c9a56a', edge: '#ecd29c' },
  { name: 'park', url: parkUrl, ground: '#4f8a3e', edge: '#8fc66f' },
];

export function sceneIndex(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  // Fold the high bits in: the low bits of FNV barely move with the last characters.
  return ((hash ^ (hash >>> 15)) >>> 0) % SCENES.length;
}

export function Scene({ seed, ground: hasGround = true }: { seed: string; ground?: boolean }): React.JSX.Element {
  const index = sceneIndex(seed);
  const { name, url, ground, edge } = SCENES[index];
  return (
    <svg className="finale-scene" data-scene={name} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <image href={url} x="0" y="0" width="1600" height="900" preserveAspectRatio="xMidYMid slice" />
      <rect width="1600" height="900" fill="#1b0d38" opacity="0.18" />
      {hasGround ? (
        <>
          <rect y="690" width="1600" height="210" fill={ground} opacity="0.92" />
          <rect y="690" width="1600" height="10" fill={edge} opacity="0.9" />
        </>
      ) : null}
    </svg>
  );
}
