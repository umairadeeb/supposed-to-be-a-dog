import { AVATARS } from '../../../../shared/avatars';
import { rememberAvatar } from '../../avatar-pref';
import type { ClientMessage, PlayerPublic } from '../../protocol';
import { AvatarFace, avatarName } from '../finale/faces';

/** Every face in the room is unique, so taken ones are greyed out. */
export function AvatarPicker({
  players,
  selfId,
  send
}: {
  players: PlayerPublic[];
  selfId: string;
  send: (message: ClientMessage) => boolean;
}): React.JSX.Element {
  const mine = players.find((player) => player.id === selfId)?.avatar;
  const taken = new Set(players.filter((player) => player.id !== selfId).map((player) => player.avatar));
  return (
    <details className="avatar-picker">
      <summary>Change your face</summary>
      <p className="avatar-current">{avatarName(mine)}</p>
      <fieldset className="avatar-grid" aria-label="Faces">
        {AVATARS.map((avatar) => (
          <button
            key={avatar.id}
            type="button"
            className="avatar-option"
            aria-label={taken.has(avatar.id) ? `${avatar.name} (taken)` : avatar.name}
            aria-pressed={mine === avatar.id}
            title={avatar.name}
            disabled={taken.has(avatar.id)}
            onClick={() => {
              if (send({ type: 'setAvatar', avatar: avatar.id })) rememberAvatar(avatar.id);
            }}
          >
            <AvatarFace id={avatar.id} />
          </button>
        ))}
      </fieldset>
    </details>
  );
}
