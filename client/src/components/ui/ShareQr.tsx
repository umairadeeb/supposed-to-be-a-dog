import { useState } from 'react';
import { QrCode as QrIcon, X } from 'lucide';
import { Button } from './Button';
import { QrCode } from './QrCode';

interface ShareQrProps {
  roomCode: string;
}

/** Host-phone button that opens a full-screen QR; scanning lands on /join/CODE. */
export function ShareQr({ roomCode }: ShareQrProps): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" wide icon={QrIcon} onClick={() => setOpen(true)}>
        Show QR to join
      </Button>
      {open ? (
        <ShareQrOverlay roomCode={roomCode} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function ShareQrOverlay({ roomCode, onClose }: { roomCode: string; onClose: () => void }): React.JSX.Element {
  const joinUrl = `${window.location.origin}/join/${roomCode}`;
  return (
        <div className="share-qr" role="dialog" aria-modal="true" aria-label="Join QR code">
          <div className="share-qr-card">
            <div className="qr-stage">
              <QrCode url={joinUrl} />
            </div>
            <div className="share-qr-code">{roomCode}</div>
            <p className="share-qr-url">{joinUrl}</p>
            <Button variant="ghost" wide icon={X} onClick={() => onClose()}>
              Close
            </Button>
          </div>
        </div>
  );
}
