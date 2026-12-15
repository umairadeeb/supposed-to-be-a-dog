import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS } from '../../../../shared/constants';
import { PartBuilder } from './build';
import { CAST, type CastMember } from './cast';

const cast: Array<[string, CastMember]> = Object.entries(CAST);

describe('3D cast', () => {
  it('has a different character for everyone in a full room', () => {
    expect(cast).toHaveLength(24);
    expect(cast.length).toBeGreaterThanOrEqual(MAX_PLAYERS);
    expect(new Set(cast.map(([, member]) => member.name)).size).toBe(cast.length);
  });

  it.each(cast)('builds a head for %s without broken points', (_, member) => {
    const builder = new PartBuilder();
    member.head(builder);
    const { body, outline } = builder.build();
    for (const shape of [body, outline!]) {
      expect(shape.attributes.position.count).toBeGreaterThan(0);
      expect(shape.attributes.position.array.every(Number.isFinite)).toBe(true);
    }
    expect(body.attributes.color.count).toBe(body.attributes.position.count);
  });
});
