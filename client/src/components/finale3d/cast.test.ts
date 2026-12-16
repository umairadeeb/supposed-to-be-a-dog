import { describe, expect, it } from 'vitest';
import { PartBuilder } from './build';
import { CAST, type CastMember } from './cast';
import { characterId } from './Figure';

const cast: Array<[string, CastMember]> = Object.entries(CAST);

describe('3D cast', () => {
  // That every avatar has a character is checked by the type of CAST.
  it('shows the nervous dog for a missing or unknown avatar', () => {
    expect([undefined, '', 'potato', 'toString', 'poet'].map(characterId)).toEqual(['nervousdog', 'nervousdog', 'nervousdog', 'nervousdog', 'poet']);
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
