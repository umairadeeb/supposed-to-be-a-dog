import { describe, expect, it } from 'vitest';
import { AVATARS, DEFAULT_AVATAR } from '../../../../shared/avatars';
import { faceUrl } from './faces';

describe('still faces', () => {
  it('has a picture for every avatar', () => {
    const urls = AVATARS.map(({ id }) => faceUrl(id));
    for (const [i, url] of urls.entries()) expect(url).toContain(AVATARS[i].id);
    expect(new Set(urls).size).toBe(AVATARS.length);
  });

  it('shows the default face for a missing or removed avatar', () => {
    for (const id of [undefined, '', 'potato', '../dog']) expect(faceUrl(id)).toBe(faceUrl(DEFAULT_AVATAR));
  });
});
