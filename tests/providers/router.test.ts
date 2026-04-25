import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIRouter, PROFILES } from '../../src/providers/router.js';
import { Settings } from '../../src/config/settings.js';
import { AuthManager } from '../../src/config/auth.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

const TEST_DIR = path.join(os.tmpdir(), 'tac-router-test-' + Date.now());
const GLOBAL_DIR = path.join(TEST_DIR, 'global');
const LOCAL_DIR = path.join(TEST_DIR, 'local');

describe('AIRouter', () => {
  let settings: Settings;
  let auth: AuthManager;

  beforeEach(() => {
    fs.mkdirSync(GLOBAL_DIR, { recursive: true });
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
    settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    auth = new AuthManager(GLOBAL_DIR);
  });

  afterEach(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('should define profile mappings', () => {
    expect(PROFILES.quality).toBeDefined();
    expect(PROFILES.balanced).toBeDefined();
    expect(PROFILES.fast).toBeDefined();
    expect(PROFILES.budget).toBeDefined();
  });

  it('should return provider based on settings profile', () => {
    auth.setKey('claude', 'test-key');
    settings.profile = 'quality';
    const router = new AIRouter(settings, auth);
    const result = router.getProvider('ask');
    expect(result.model).toContain('opus');
  });

  it('should use balanced profile defaults', () => {
    auth.setKey('claude', 'test-key');
    settings.profile = 'balanced';
    const router = new AIRouter(settings, auth);

    const askResult = router.getProvider('ask');
    expect(askResult.model).toContain('opus');

    const safeResult = router.getProvider('safe');
    expect(safeResult.model).toContain('haiku');
  });

  it('should use fast profile', () => {
    auth.setKey('claude', 'test-key');
    settings.profile = 'fast';
    const router = new AIRouter(settings, auth);
    const result = router.getProvider('ask');
    expect(result.model).toContain('sonnet');
  });

  it('should use budget profile', () => {
    auth.setKey('claude', 'test-key');
    settings.profile = 'budget';
    const router = new AIRouter(settings, auth);
    const result = router.getProvider();
    expect(result.model).toContain('haiku');
  });

  it('should fallback to next provider if primary key missing', () => {
    // No claude key, but openai key set
    auth.setKey('openai', 'test-openai-key');
    settings.defaultProvider = 'claude';
    const router = new AIRouter(settings, auth);
    const result = router.getProvider();
    expect(result.provider.name).toBe('openai');
  });

  it('should list available providers', () => {
    auth.setKey('claude', 'key1');
    auth.setKey('openai', 'key2');
    const router = new AIRouter(settings, auth);
    const available = router.listAvailable();
    expect(available).toContain('claude');
    expect(available).toContain('openai');
  });

  it('should throw when no providers available', () => {
    const router = new AIRouter(settings, auth);
    expect(() => router.getProvider()).toThrow();
  });

  it('should respect custom modelMap from settings', () => {
    auth.setKey('claude', 'test-key');
    settings.modelMap = {
      ask: { provider: 'claude', model: 'claude-opus-4-20250514' },
    };
    const router = new AIRouter(settings, auth);
    const result = router.getProvider('ask');
    expect(result.model).toBe('claude-opus-4-20250514');
  });
});
