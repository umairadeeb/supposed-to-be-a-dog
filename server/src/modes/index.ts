import { chainMode } from './chain';
import { skribblMode } from './skribbl';
import { registerMode } from './registry';

/** Registers every built-in mode. Safe to call more than once. */
export function registerBuiltinModes(): void {
  registerMode(chainMode);
  registerMode(skribblMode);
}
