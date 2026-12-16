import { AVATARS, DEFAULT_AVATAR, isAvatarId } from '../../../../shared/avatars';

// Still pictures of the 3D heads, made by scripts/faces/render.mjs.
const FACES = import.meta.glob<string>('../../assets/faces/*.webp', { eager: true, query: '?url', import: 'default' });

export function avatarName(id: string | undefined): string {
  return AVATARS.find((avatar) => avatar.id === id)?.name ?? '';
}

export function faceUrl(id: string | undefined): string {
  return FACES[`../../assets/faces/${isAvatarId(id) ? id : DEFAULT_AVATAR}.webp`];
}

export function AvatarFace({ id, className }: { id: string | undefined; className?: string }): React.JSX.Element {
  return <img src={faceUrl(id)} alt="" className={className} draggable={false} />;
}
