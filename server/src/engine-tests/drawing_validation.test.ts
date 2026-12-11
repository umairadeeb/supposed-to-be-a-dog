import { describe, expect, it } from 'vitest';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MAX_GUESS_LEN,
  MAX_NAME_LEN,
  MAX_POINTS_PER_STROKE,
  MAX_STROKES
} from '../../../shared/constants';
import type { DrawingDoc, Point } from '../../../shared/protocol';
import { sanitizeGuess, sanitizeName, validateDrawing } from '../engine';
import {
  drawing,
  drawingWithStrokes,
  emptyDrawing,
  expectEngineError,
  roomWithPlayers,
  strokeWithPoints
} from './helpers';

const chars = (s: string) => [...s].length;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('drawing validation', () => {
  it('rejects_empty_drawing', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.submitDrawing('p1', room.turnToken, emptyDrawing(), 200), 'blank_drawing');
  });

  it('sanitize_name_and_guess_boundaries', () => {
    expect(sanitizeName('   ')).toBe('Player');
    expect(sanitizeName('')).toBe('Player');
    expect(sanitizeName('  Ada  ')).toBe('Ada');
    const long = 'A'.repeat(MAX_NAME_LEN + 10);
    expect(chars(sanitizeName(long))).toBe(MAX_NAME_LEN);
    const unicode = '😀'.repeat(MAX_NAME_LEN + 2);
    expect(chars(sanitizeName(unicode))).toBe(MAX_NAME_LEN);

    expectEngineError(() => sanitizeGuess('   '), 'empty_guess');
    expectEngineError(() => sanitizeGuess(''), 'empty_guess');
    const longGuess = 'x'.repeat(MAX_GUESS_LEN + 20);
    expect(chars(sanitizeGuess(longGuess))).toBe(MAX_GUESS_LEN);
  });

  it('validate_drawing_rejects_malformed_payloads_and_accepts_limits', () => {
    const two = (): Point[] => [{ x: 1, y: 1 }, { x: 2, y: 2 }];
    const rejects: Array<[DrawingDoc, string]> = [
      [{ width: CANVAS_WIDTH - 1, height: CANVAS_HEIGHT, strokes: drawing().strokes }, 'invalid_drawing_size'],
      [emptyDrawing(), 'blank_drawing'],
      [
        drawingWithStrokes(range(MAX_STROKES + 1).map(() => strokeWithPoints(two(), '#111111', 6))),
        'drawing_too_large'
      ],
      [
        drawingWithStrokes([
          strokeWithPoints(
            range(MAX_POINTS_PER_STROKE + 1).map((i) => ({ x: i % CANVAS_WIDTH, y: 1 })),
            '#111111',
            6
          )
        ]),
        'stroke_too_large'
      ],
      [drawingWithStrokes([strokeWithPoints([{ x: 1, y: 1 }], '#111111', 6)]), 'stroke_too_short'],
      [drawingWithStrokes([strokeWithPoints(two(), '#111111', 0)]), 'invalid_brush'],
      [drawingWithStrokes([strokeWithPoints(two(), '#111111', 33)]), 'invalid_brush'],
      [drawingWithStrokes([strokeWithPoints(two(), '#GGG000', 6)]), 'invalid_color'],
      [drawingWithStrokes([strokeWithPoints(two(), '#11223344', 6)]), 'invalid_color'],
      [drawingWithStrokes([strokeWithPoints(two(), '111111', 6)]), 'invalid_color'],
      [
        drawingWithStrokes([strokeWithPoints([{ x: CANVAS_WIDTH + 1, y: 1 }, { x: 2, y: 2 }], '#111111', 6)]),
        'point_out_of_bounds'
      ],
      [
        drawingWithStrokes([strokeWithPoints([{ x: CANVAS_WIDTH, y: 1 }, { x: 2, y: 2 }], '#111111', 6)]),
        'point_out_of_bounds'
      ],
      [
        drawingWithStrokes([strokeWithPoints([{ x: 1, y: CANVAS_HEIGHT }, { x: 2, y: 2 }], '#111111', 6)]),
        'point_out_of_bounds'
      ]
    ];
    for (const [doc, code] of rejects) {
      expectEngineError(() => validateDrawing(doc), code);
    }

    const accepts: DrawingDoc[] = [
      drawingWithStrokes(range(MAX_STROKES).map(() => strokeWithPoints(two(), '#abcdef', 1))),
      drawingWithStrokes([
        strokeWithPoints(
          range(MAX_POINTS_PER_STROKE).map((i) => ({ x: i % CANVAS_WIDTH, y: 1 })),
          '#111111',
          32
        )
      ]),
      drawingWithStrokes([
        strokeWithPoints([{ x: CANVAS_WIDTH - 1, y: CANVAS_HEIGHT - 1 }, { x: 0, y: 0 }], '#ABCDEF', 6)
      ])
    ];
    for (const doc of accepts) {
      expect(() => validateDrawing(doc)).not.toThrow();
    }
  });
});
