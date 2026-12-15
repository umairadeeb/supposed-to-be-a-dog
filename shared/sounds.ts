/** Buttons for players who are not drawing. `ms` is how long the room stays locked while one plays. */
export const SOUNDS = [
  { id: 'drumroll', label: 'Drumroll', icon: '🥁', ms: 3000 },
  { id: 'trombone', label: 'Sad trombone', icon: '🎺', ms: 4000 },
  { id: 'applause', label: 'Applause', icon: '👏', ms: 3500 },
  { id: 'crickets', label: 'Crickets', icon: '🦗', ms: 3500 },
  { id: 'tada', label: 'Ta-da!', icon: '✨', ms: 2500 },
  { id: 'boing', label: 'Boing', icon: '🌀', ms: 1500 },
  { id: 'airhorn', label: 'Air horn', icon: '📣', ms: 2500 },
  { id: 'scratch', label: 'Record scratch', icon: '💿', ms: 1500 },
  { id: 'laugh', label: 'Crowd laugh', icon: '😂', ms: 3500 },
  { id: 'gasp', label: 'Gasp', icon: '😱', ms: 2500 },
  { id: 'boo', label: 'Boo', icon: '👎', ms: 3000 },
  { id: 'rimshot', label: 'Ba-dum-tss', icon: '🤡', ms: 2000 },
  { id: 'duck', label: 'Duck', icon: '🦆', ms: 1500 },
  { id: 'bark', label: 'Dog bark', icon: '🐶', ms: 1500 },
  { id: 'meow', label: 'Meow', icon: '🐱', ms: 1800 },
  { id: 'whistle', label: 'Slide whistle', icon: '🛝', ms: 2000 }
] as const;

export type SoundId = (typeof SOUNDS)[number]['id'];
export const SOUND_GAP_MS = 1000;

export function soundById(id: unknown): (typeof SOUNDS)[number] | undefined {
  return SOUNDS.find((sound) => sound.id === id);
}
