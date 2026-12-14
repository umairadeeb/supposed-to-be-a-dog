import { useState } from 'react';
import { useGame } from '../../app/GameProvider';
import { SOUNDS } from '../../../../shared/sounds';
import { unlockSound } from '../../sound';

/** Heckle buttons for anyone who is not drawing, plus the "who did that" banner everyone sees. */
export function SoundBoard(): React.JSX.Element {
  const { snapshot, role, send, haptic, nowPlaying } = useGame();
  const [open, setOpen] = useState(false);
  const allowed = role === 'player' && Boolean(snapshot?.canPlaySounds);

  return (
    <>
      {nowPlaying ? (
        <p className="sound-banner" role="status">
          <span aria-hidden="true">{nowPlaying.icon}</span> {nowPlaying.name}: {nowPlaying.label}
        </p>
      ) : null}
      {allowed ? (
        <div className="soundboard">
          {open ? (
            <div className="soundboard-grid" role="group" aria-label="Sounds">
              {SOUNDS.map((sound) => (
                <button
                  key={sound.id}
                  type="button"
                  disabled={nowPlaying !== null}
                  onClick={() => {
                    unlockSound();
                    if (send({ type: 'playSound', sound: sound.id })) {
                      haptic(12);
                      setOpen(false);
                    }
                  }}
                >
                  <span aria-hidden="true">{sound.icon}</span>
                  <small>{sound.label}</small>
                </button>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            className="soundboard-toggle"
            aria-expanded={open}
            aria-label={open ? 'Close sounds' : 'Play a sound'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? '✕' : '📢'}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** Host setting in the lobby. */
export function SoundButtonsToggle(): React.JSX.Element {
  const { snapshot, send } = useGame();
  return (
    <label className="sound-setting">
      <input
        type="checkbox"
        checked={snapshot?.soundButtons ?? true}
        onChange={(event) => send({ type: 'setSoundButtons', on: event.target.checked })}
      />
      <span>Sound buttons for players who are not drawing</span>
    </label>
  );
}
