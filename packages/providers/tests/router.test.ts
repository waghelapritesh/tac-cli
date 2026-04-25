import { describe, it, expect } from 'vitest';
import { resolveModel, stageProfile } from '../src/router.js';

describe('resolveModel', () => {
  it('returns quality model for quality profile', () => {
    expect(resolveModel('anthropic', 'quality')).toBe('claude-opus-4-6');
  });

  it('returns balanced model for balanced profile', () => {
    expect(resolveModel('anthropic', 'balanced')).toBe('claude-sonnet-4-6');
  });

  it('returns fast model for fast profile', () => {
    expect(resolveModel('anthropic', 'fast')).toBe('claude-haiku-4-5-20251001');
  });

  it('falls back to balanced for unknown profile', () => {
    expect(resolveModel('anthropic', 'unknown-profile')).toBe('claude-sonnet-4-6');
  });
});
