import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Scene, SCENES, sceneIndex } from './Scene';

describe('finale scene', () => {
  it('picks the same backdrop for the same game', () => {
    expect(sceneIndex('ABCD:3')).toBe(sceneIndex('ABCD:3'));
  });

  it('reaches every backdrop and never goes out of range', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i += 1) {
      const index = sceneIndex(`ROOM${i}:${i}`);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(SCENES.length);
      seen.add(index);
    }
    expect(seen.size).toBe(SCENES.length);
  });

  it('draws the photo behind the podium ground', () => {
    const html = renderToStaticMarkup(<Scene seed="ABCD:1" />);
    expect(html).toContain(`data-scene="${SCENES[sceneIndex('ABCD:1')].name}"`);
    expect(html).toMatch(/<image[^>]+href="[^"]+\.jpg/);
  });
});
