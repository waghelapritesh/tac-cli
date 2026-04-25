import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Settings } from '../../src/config/settings.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

const TEST_DIR = path.join(os.tmpdir(), 'tac-test-' + Date.now());
const GLOBAL_DIR = path.join(TEST_DIR, 'global');
const LOCAL_DIR = path.join(TEST_DIR, 'local');

describe('Settings', () => {
  beforeEach(() => {
    fs.mkdirSync(GLOBAL_DIR, { recursive: true });
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('should return defaults when no config files exist', () => {
    const settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    expect(settings.defaultProvider).toBe('claude');
    expect(settings.defaultModel).toBe('claude-sonnet-4-20250514');
    expect(settings.profile).toBe('balanced');
  });

  it('should load from global config', () => {
    fs.writeFileSync(path.join(GLOBAL_DIR, 'config.json'), JSON.stringify({
      defaultProvider: 'openai',
      defaultModel: 'gpt-4o',
    }));
    const settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    expect(settings.defaultProvider).toBe('openai');
    expect(settings.defaultModel).toBe('gpt-4o');
    expect(settings.profile).toBe('balanced'); // still default
  });

  it('should merge local over global config', () => {
    fs.writeFileSync(path.join(GLOBAL_DIR, 'config.json'), JSON.stringify({
      defaultProvider: 'openai',
      defaultModel: 'gpt-4o',
      profile: 'quality',
    }));
    fs.writeFileSync(path.join(LOCAL_DIR, 'config.json'), JSON.stringify({
      defaultProvider: 'claude',
    }));
    const settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    expect(settings.defaultProvider).toBe('claude'); // local wins
    expect(settings.defaultModel).toBe('gpt-4o');    // from global
    expect(settings.profile).toBe('quality');          // from global
  });

  it('should save to global config', () => {
    const settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    settings.defaultProvider = 'gemini';
    settings.save(GLOBAL_DIR);

    const saved = JSON.parse(fs.readFileSync(path.join(GLOBAL_DIR, 'config.json'), 'utf-8'));
    expect(saved.defaultProvider).toBe('gemini');
  });

  it('should get and set values', () => {
    const settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    settings.set('profile', 'fast');
    expect(settings.get('profile')).toBe('fast');
  });

  it('should handle modelMap', () => {
    const settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    settings.modelMap = {
      ask: { provider: 'claude', model: 'claude-opus-4-20250514' },
      safe: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    };
    settings.save(GLOBAL_DIR);

    const reloaded = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    expect(reloaded.modelMap.ask.model).toBe('claude-opus-4-20250514');
  });
});
