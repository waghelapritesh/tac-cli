import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { AuthManager } from '../src/auth.js';

describe('AuthManager', () => {
  let tmpDir: string;
  let auth: AuthManager;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'tac-auth-test-'));
    auth = new AuthManager(tmpDir);
  });

  it('saves and loads an API key', () => {
    auth.saveKey('anthropic', 'sk-test-123');
    expect(auth.getKey('anthropic')).toBe('sk-test-123');
  });

  it('returns null for a missing provider', () => {
    expect(auth.getKey('openai')).toBeNull();
  });

  it('lists saved providers', () => {
    auth.saveKey('anthropic', 'sk-ant-xxx');
    auth.saveKey('openai', 'sk-oai-xxx');
    const providers = auth.listProviders();
    expect(providers).toContain('anthropic');
    expect(providers).toContain('openai');
    expect(providers).toHaveLength(2);
  });

  it('overwrites an existing key for the same provider', () => {
    auth.saveKey('anthropic', 'sk-old');
    auth.saveKey('anthropic', 'sk-new');
    expect(auth.getKey('anthropic')).toBe('sk-new');
  });
});
