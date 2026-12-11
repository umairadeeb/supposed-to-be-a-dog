import { WebSocket } from 'ws';
import type { Role, ServerMessage } from '../../shared/protocol';

export type CloseSignal = 'slowConsumer' | 'superseded';

/**
 * Rust used a 16-message channel per socket. Node writes straight into the socket buffer,
 * so a connection that lets this many bytes pile up unread is a slow consumer.
 */
export const MAX_BUFFERED_BYTES = 8 * 1024 * 1024;

let nextGeneration = 0;

/** Identifies one socket generation for a logical browser client. */
export class SessionKey {
  readonly generation = ++nextGeneration;
  constructor(readonly clientId: string) {}
  equals(other: SessionKey): boolean {
    return this.clientId === other.clientId && this.generation === other.generation;
  }
}

export class OutboundTarget {
  private closed = false;
  constructor(private readonly socket: WebSocket) {}

  deliver(message: ServerMessage): void {
    if (this.closed || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    if (this.socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.close('slowConsumer');
      return;
    }
    this.socket.send(JSON.stringify(message));
  }

  close(signal: CloseSignal): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    if (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING) {
      if (signal === 'superseded') {
        this.socket.close(4001, 'superseded');
      } else {
        this.socket.close();
      }
    }
  }
}

export class Connection {
  readonly key: SessionKey;
  roomCode: string | null = null;
  /** Address used for rate limits (see clientSource in app.ts). */
  source = 'unknown';
  readonly outbound: OutboundTarget;

  constructor(
    clientId: string,
    readonly role: Role,
    readonly sessionToken: string,
    socket: WebSocket
  ) {
    this.key = new SessionKey(clientId);
    this.outbound = new OutboundTarget(socket);
  }

  matches(key: SessionKey): boolean {
    return this.key.equals(key);
  }

  acceptsSessionToken(token: string): boolean {
    return this.sessionToken === token;
  }

  supersede(): void {
    this.outbound.close('superseded');
  }
}

export type OutboundMessage = [OutboundTarget, ServerMessage];

export function deliverMany(messages: Iterable<OutboundMessage>): void {
  for (const [target, message] of messages) {
    target.deliver(message);
  }
}
