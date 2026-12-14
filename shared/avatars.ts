// Preset cartoon faces. Art lives in client/src/components/finale/faces.tsx; the server only needs the ids.
export const AVATARS = [
  { id: 'dog', name: 'Supposedly a Dog' },
  { id: 'potato', name: 'Screaming Potato' },
  { id: 'granny', name: 'Moustache Granny' },
  { id: 'pickle', name: 'Cyclops Pickle' },
  { id: 'cat', name: 'Derp Cat' },
  { id: 'toast', name: 'Startled Toast' },
  { id: 'alien', name: 'Goofy Alien' },
  { id: 'duck', name: 'Pirate Duck' },
  { id: 'wizard', name: 'Nose Wizard' },
  { id: 'sloth', name: 'Sleepy Sloth' },
  { id: 'beaver', name: 'Buck-Tooth Beaver' },
  { id: 'frog', name: 'Disco Frog' },
  { id: 'broccoli', name: 'Furious Broccoli' },
  { id: 'egg', name: 'Clown Egg' },
  { id: 'vampire', name: 'Tiny Vampire' },
  { id: 'hamster', name: 'Astro Hamster' },
  { id: 'banana', name: 'Señor Banana' },
  { id: 'owl', name: 'Nerd Owl' },
  { id: 'onion', name: 'Crying Onion' },
  { id: 'pug', name: 'Tongue-Out Pug' },
  { id: 'llama', name: 'Unicorn Llama' },
  { id: 'marshmallow', name: 'Zombie Marshmallow' },
  { id: 'walrus', name: 'Chef Walrus' },
  { id: 'robot', name: 'Confused Robot' }
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

export function isAvatarId(value: unknown): value is AvatarId {
  return AVATARS.some((avatar) => avatar.id === value);
}
