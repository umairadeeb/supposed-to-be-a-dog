import { z } from 'zod';
import { THROW_ITEMS } from '../../shared/protocol';

// Inbound (client to server) message schema. Shape and integer ranges match the serde types
// in server/src/protocol.rs; content rules (name, stroke caps) are enforced by the engine.
const u8 = z.number().int().min(0).max(255);
const u16 = z.number().int().min(0).max(65535);
const u64 = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

const point = z.object({ x: u16, y: u16 });
const stroke = z.object({ color: z.string(), size: u8, points: z.array(point), fill: z.boolean().optional() });
export const drawingDoc = z.object({ width: u16, height: u16, strokes: z.array(stroke) });

export const roomSettings = z.object({
  rounds: u8,
  drawSeconds: u64,
  guessSeconds: u64,
  voteSeconds: u64,
  resultsSeconds: u64,
  promptPackId: z.string()
});

export const clientMessage = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('createRoom'),
    // Phones may create a room: they send a name and whether a shared screen will be used.
    name: z.string().optional(),
    hostScreen: z.boolean().optional(),
    avatar: z.string().max(32).optional()
  }),
  z.object({ type: z.literal('joinRoom'), roomCode: z.string(), name: z.string(), avatar: z.string().max(32).optional() }),
  z.object({ type: z.literal('setAvatar'), avatar: z.string().max(32) }),
  z.object({ type: z.literal('throwItem'), item: z.enum(THROW_ITEMS) }),
  z.object({ type: z.literal('playSound'), sound: z.string().max(32) }),
  z.object({ type: z.literal('setSoundButtons'), on: z.boolean() }),
  z.object({ type: z.literal('setName'), name: z.string(), requestId: z.string().nullish() }),
  z.object({ type: z.literal('updateRoomSettings'), settings: roomSettings }),
  z.object({ type: z.literal('startGame') }),
  z.object({ type: z.literal('startPractice') }),
  z.object({ type: z.literal('extendDeadline'), turnToken: u64 }),
  z.object({ type: z.literal('submitDrawing'), turnToken: u64, drawing: drawingDoc }),
  z.object({ type: z.literal('submitGuess'), turnToken: u64, guess: z.string() }),
  z.object({ type: z.literal('submitVote'), turnToken: u64, optionId: z.string() }),
  z.object({ type: z.literal('sendReaction'), emoji: z.string() }),
  z.object({ type: z.literal('heartbeat') }),
  z.object({ type: z.literal('setMode'), modeId: z.string() }),
  z.object({ type: z.literal('setCustomPack'), entries: z.array(z.string().max(400)).max(2000) }),
  z.object({ type: z.literal('setPromptSource'), choice: z.string().max(80), mix: z.boolean() }),
  z.object({
    type: z.literal('updateModeSettings'),
    modeId: z.string(),
    settings: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()]))
  }),
  z.object({ type: z.literal('modeAction'), action: z.string().max(40), payload: z.unknown().optional() }),
  z.object({ type: z.literal('leaveRoom') }),
  z.object({ type: z.literal('endGame'), close: z.boolean() }),
  z.object({ type: z.literal('kickPlayer'), playerId: z.string().max(64) }),
  z.object({ type: z.literal('setHostScreen'), on: z.boolean() })
]);

export type ClientMessage = z.infer<typeof clientMessage>;

/** Returns the parsed message, or null for anything malformed. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = clientMessage.safeParse(json);
  return result.success ? result.data : null;
}
