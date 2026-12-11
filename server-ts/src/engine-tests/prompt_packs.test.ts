import { describe, expect, it } from 'vitest';
import { DEFAULT_PROMPT_PACK_ID, MAX_GUESS_LEN, PARTY_CHAOS_PROMPT_PACK_ID } from '../../../shared/constants';
import { CHAOS_PROMPTS, PROMPT_PACKS, SAFE_PROMPTS, promptPackPrompts } from '../prompts';

const MIN_PROMPTS_PER_PACK = 100;
const EXPECTED_SAFE_PROMPT_COUNT = 240;
const EXPECTED_CHAOS_PROMPT_COUNT = 240;

function assertPackQuality(id: string, prompts: readonly string[]): void {
  expect(prompts.length, `prompt pack ${id} must be non-empty`).toBeGreaterThan(0);
  expect(prompts.length, `prompt pack ${id} too small`).toBeGreaterThanOrEqual(MIN_PROMPTS_PER_PACK);
  const seen = new Set<string>();
  for (const prompt of prompts) {
    expect([...prompt].length, `prompt must fit in a title: ${prompt}`).toBeLessThanOrEqual(MAX_GUESS_LEN);
    const normalized = prompt.trim().toLowerCase();
    expect(normalized, `prompt pack ${id} contains an empty prompt`).not.toBe('');
    expect(seen.has(normalized), `prompt pack ${id} has duplicate prompt: ${prompt}`).toBe(false);
    seen.add(normalized);
  }
}

describe('prompt packs', () => {
  it('prompt_packs_are_non_empty_unique_and_keep_expected_counts', () => {
    expect(PROMPT_PACKS.length).toBe(2);
    assertPackQuality(DEFAULT_PROMPT_PACK_ID, SAFE_PROMPTS);
    assertPackQuality(PARTY_CHAOS_PROMPT_PACK_ID, CHAOS_PROMPTS);
    expect(SAFE_PROMPTS.length).toBe(EXPECTED_SAFE_PROMPT_COUNT);
    expect(CHAOS_PROMPTS.length).toBe(EXPECTED_CHAOS_PROMPT_COUNT);

    expect(promptPackPrompts(DEFAULT_PROMPT_PACK_ID)).toBe(SAFE_PROMPTS);
    expect(promptPackPrompts(PARTY_CHAOS_PROMPT_PACK_ID)).toBe(CHAOS_PROMPTS);
    expect(promptPackPrompts('unknown')).toBeUndefined();
  });
});
