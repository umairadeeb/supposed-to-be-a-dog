import { describe, expect, it } from 'vitest';
import { envWithLegacy, parseBind } from '../main';

describe('bind and env', () => {
  it('parses host:port including IPv6', () => {
    expect(parseBind('0.0.0.0:3000')).toEqual({ host: '0.0.0.0', port: 3000 });
    expect(parseBind('[::1]:8080')).toEqual({ host: '::1', port: 8080 });
    expect(() => parseBind('nonsense')).toThrow();
    expect(() => parseBind('127.0.0.1:99999')).toThrow();
  });

  it('prefers the new variable, falls back to the legacy one', () => {
    expect(envWithLegacy({ NEW: 'n', OLD: 'o' }, 'NEW', 'OLD')).toBe('n');
    expect(envWithLegacy({ OLD: 'o' }, 'NEW', 'OLD')).toBe('o');
    expect(envWithLegacy({}, 'NEW', 'OLD')).toBeUndefined();
  });
});
