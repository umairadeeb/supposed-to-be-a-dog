// Preset cartoon characters. The server only needs the ids; the 3D art is client/src/components/finale3d/cast.ts and
// the still faces are client/src/assets/faces/. Never reuse a removed id: a saved choice would turn into someone else.
export const AVATARS = [
  { id: 'hedgehog', name: 'Thumbs-Up Hedgehog' },
  { id: 'eggplant', name: 'Sleepy Eggplant' },
  { id: 'mondayfrog', name: 'Monday Frog' },
  { id: 'rockgranny', name: 'Rock Granny' },
  { id: 'selfiecat', name: 'Selfie Cat' },
  { id: 'mullet', name: 'Business Mullet' },
  { id: 'pilot', name: 'Goggle Pilot' },
  { id: 'poet', name: 'Seaside Poet' },
  { id: 'grin', name: 'Captain Grin' },
  { id: 'pirate', name: 'Gold-Tooth Pirate' },
  { id: 'sergeant', name: 'Sergeant Moustache' },
  { id: 'outlaw', name: 'Whisker Outlaw' },
  { id: 'nervousdog', name: 'Totally Fine Dog' },
  { id: 'grandpa', name: 'Unimpressed Grandpa' },
  { id: 'sealion', name: 'Screaming Sea Lion' },
  { id: 'penguin', name: 'Leaving Penguin' },
  { id: 'monkey', name: 'Cuddle Monkey' },
  { id: 'zebra', name: 'Runaway Zebra' },
  { id: 'sassyllama', name: 'Judging Llama' },
  { id: 'goose', name: 'Honking Goose' },
  { id: 'pigeon', name: 'Gym Pigeon' },
  { id: 'raccoon', name: 'Trash Raccoon' },
  { id: 'capybara', name: 'Chill Capybara' },
  { id: 'manager', name: 'Manager, Please' }
] as const;

/** Shown for a missing or unknown avatar. */
export const DEFAULT_AVATAR = 'nervousdog';

export type AvatarId = (typeof AVATARS)[number]['id'];

export function isAvatarId(value: unknown): value is AvatarId {
  return AVATARS.some((avatar) => avatar.id === value);
}
