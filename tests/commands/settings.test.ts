import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SettingsManager } from '../../src/commands/settings.js';
import { Settings } from '../../src/config/settings.js';
import { AuthManager } from '../../src/config/auth.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

const TEST_DIR = path.join(os.tmpdir(), 'tac-settings-cmd-' + Date.now());
const GLOBAL_DIR = path.join(TEST_DIR, 'global');
const LOCAL_DIR = path.join(TEST_DIR, 'local');

describe('SettingsManager', () => {
  let settings: Settings;
  let auth: AuthManager;
  let mgr: SettingsManager;

  beforeEach(() => {
    fs.mkdirSync(GLOBAL_DIR, { recursive: true });
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
    settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    auth = new AuthManager(GLOBAL_DIR);
    mgr = new SettingsManager(settings, auth, GLOBAL_DIR);
  });

  afterEach(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('should list available providers', () => {
    const providers = mgr.getProviderList();
    expect(providers).toContain('claude');
    expect(providers).toContain('openai');
    expect(providers).toContain('gemini');
    expect(providers).toContain('ollama');
    expect(providers).toContain('custom');
  });

  it('should list available profiles', () => {
    const profiles = mgr.getProfileList();
    expect(profiles).toContain('quality');
    expect(profiles).toContain('balanced');
    expect(profiles).toContain('fast');
    expect(profiles).toContain('budget');
  });

  it('should set provider', () => {
    mgr.setProvider('openai');
    expect(settings.defaultProvider).toBe('openai');
  });

  it('should set profile', () => {
    mgr.setProfile('fast');
    expect(settings.profile).toBe('fast');
  });

  it('should save API key', () => {
    mgr.setApiKey('claude', 'sk-ant-test-123');
    expect(auth.getKey('claude')).toBe('sk-ant-test-123');
  });

  it('should get current config summary', () => {
    settings.defaultProvider = 'openai';
    settings.profile = 'quality';
    auth.setKey('openai', 'test-key');
    const summary = mgr.getConfigSummary();
    expect(summary).toContain('openai');
    expect(summary).toContain('quality');
  });

  it('should list models for a provider', () => {
    const models = mgr.getModelsForProvider('claude');
    expect(models.length).toBeGreaterThan(0);
    expect(models.some(m => m.includes('sonnet'))).toBe(true);
  });

  it('should save settings to disk', () => {
    mgr.setProvider('gemini');
    mgr.saveSettings();
    const reloaded = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    expect(reloaded.defaultProvider).toBe('gemini');
  });
});
