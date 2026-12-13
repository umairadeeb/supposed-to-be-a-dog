/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { useWakeLock } from './useWakeLock';

function Probe(): null {
  useWakeLock();
  return null;
}

function mount(): () => void {
  const root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Probe)));
  return () => act(() => root.unmount());
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'wakeLock');
});

it('takes a screen lock again after the browser releases it, and survives a refusal', async () => {
  const lock = { released: false, release: vi.fn(async () => {}) };
  const request = vi.fn().mockRejectedValueOnce(new Error('low battery')).mockResolvedValue(lock);
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  const unmount = mount();
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  await Promise.resolve();
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await Promise.resolve();
  lock.released = true;
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  unmount();
  expect(lock.release).toHaveBeenCalled();
});

it('does nothing without the API', () => {
  expect(() => mount()()).not.toThrow();
});
