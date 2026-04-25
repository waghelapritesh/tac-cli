import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AuthManager } from '../../src/config/auth.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

const TEST_DIR = path.join(os.tmpdir(), 'tac-auth-test-' + Date.now());

describe('AuthManager', () => {
  let auth: AuthManager;

  beforeEach(() => {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    auth = new AuthManager(TEST_DIR);
  });

  afterEach(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('should return null for missing key', () => {
    expect(auth.getKey('claude')).toBeNull();
  });

  it('should store and retrieve a key', () => {
    auth.setKey('claude', 'sk-ant-test-key-123');
    expect(auth.getKey('claude')).toBe('sk-ant-test-key-123');
  });

  it('should store keys encrypted on disk', () => {
    auth.setKey('claude', 'sk-ant-test-key-123');
    const raw = fs.readFileSync(path.join(TEST_DIR, 'auth.json'), 'utf-8');
    const data = JSON.parse(raw);
    // The stored value should NOT be the plaintext key
    expect(data.claude.encrypted).toBeDefined();
    expect(data.claude.encrypted).not.toBe('sk-ant-test-key-123');
  });

  it('should check if key exists', () => {
    expect(auth.hasKey('openai')).toBe(false);
    auth.setKey('openai', 'sk-openai-test');
    expect(auth.hasKey('openai')).toBe(true);
  });

  it('should list providers with keys', () => {
    auth.setKey('claude', 'key1');
    auth.setKey('openai', 'key2');
    const providers = auth.listProviders();
    expect(providers).toContain('claude');
    expect(providers).toContain('openai');
    expect(providers).not.toContain('gemini');
  });

  it('should handle multiple keys independently', () => {
    auth.setKey('claude', 'claude-key');
    auth.setKey('openai', 'openai-key');
    auth.setKey('gemini', 'gemini-key');
    expect(auth.getKey('claude')).toBe('claude-key');
    expect(auth.getKey('openai')).toBe('openai-key');
    expect(auth.getKey('gemini')).toBe('gemini-key');
  });
});
