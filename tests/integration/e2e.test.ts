import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Settings } from '../../src/config/settings.js';
import { AuthManager } from '../../src/config/auth.js';
import { AIRouter } from '../../src/providers/router.js';
import { TacRepl } from '../../src/repl/repl.js';
import { SettingsManager } from '../../src/commands/settings.js';
import { MockProvider } from '../../src/providers/mock.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

const TEST_DIR = path.join(os.tmpdir(), 'tac-e2e-' + Date.now());
const GLOBAL_DIR = path.join(TEST_DIR, 'global');
const LOCAL_DIR = path.join(TEST_DIR, 'local');

describe('E2E Integration', () => {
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

  it('should init config, set provider, send message, get response', async () => {
    // 1. Configure provider
    const mgr = new SettingsManager(settings, auth, GLOBAL_DIR);
    mgr.setProvider('claude');
    mgr.setApiKey('claude', 'sk-ant-test-key-123');
    mgr.setProfile('balanced');
    mgr.setModel('claude-sonnet-4-20250514');
    mgr.saveSettings();

    // 2. Reload settings to verify persistence
    const reloadedSettings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    expect(reloadedSettings.defaultProvider).toBe('claude');
    expect(reloadedSettings.profile).toBe('balanced');

    // 3. Create router and verify provider selection
    const router = new AIRouter(reloadedSettings, auth);
    const { provider, model } = router.getProvider();
    expect(provider.name).toBe('claude');

    // 4. Use mock provider to test message flow
    const mockProvider = new MockProvider('Hello, I am TAC!');
    vi.spyOn(router, 'getProvider').mockReturnValue({ provider: mockProvider, model: 'mock-model' });

    // 5. Send through REPL
    const repl = new TacRepl(router, reloadedSettings, auth);
    const output: string[] = [];
    await repl.processInput('What is TAC?', (text) => output.push(text));

    const fullOutput = output.join('');
    expect(fullOutput).toContain('Hello, I am TAC!');
    expect(repl.getMessages().length).toBe(2);
    expect(repl.getMessages()[0].role).toBe('user');
    expect(repl.getMessages()[1].role).toBe('assistant');
  });

  it('should handle REPL commands correctly', () => {
    auth.setKey('claude', 'test-key');
    const router = new AIRouter(settings, auth);
    const repl = new TacRepl(router, settings, auth);

    // /help
    expect(repl.isCommand('/help')).toBe(true);
    const helpResult = repl.handleCommand('help');
    expect(helpResult).toContain('Available commands');

    // /clear
    repl.addMessage({ role: 'user', content: 'test' });
    expect(repl.getMessages().length).toBe(1);
    repl.handleCommand('clear');
    expect(repl.getMessages().length).toBe(0);

    // /model
    const modelResult = repl.handleCommand('model');
    expect(modelResult).toContain('claude-sonnet-4-20250514');

    // /model set
    const setModelResult = repl.handleCommand('model', 'gpt-4o');
    expect(setModelResult).toContain('gpt-4o');

    // /quit
    const quitResult = repl.handleCommand('quit');
    expect(quitResult).toBe('__QUIT__');
  });

  it('should fallback when primary provider unavailable', () => {
    // Only openai key configured, but default is claude
    auth.setKey('openai', 'sk-openai-test');
    settings.defaultProvider = 'claude';

    const router = new AIRouter(settings, auth);
    const result = router.getProvider();
    expect(result.provider.name).toBe('openai');
  });

  it('should save and reload settings correctly', () => {
    const mgr = new SettingsManager(settings, auth, GLOBAL_DIR);
    mgr.setProvider('gemini');
    mgr.setProfile('fast');
    mgr.setModel('gemini-2.0-flash');
    mgr.setApiKey('gemini', 'gemini-key-123');
    mgr.saveSettings();

    // Reload everything
    const reloaded = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    const reloadedAuth = new AuthManager(GLOBAL_DIR);

    expect(reloaded.defaultProvider).toBe('gemini');
    expect(reloaded.profile).toBe('fast');
    expect(reloaded.defaultModel).toBe('gemini-2.0-flash');
    expect(reloadedAuth.getKey('gemini')).toBe('gemini-key-123');
  });

  it('should stream mock responses word by word', async () => {
    const mockProvider = new MockProvider('one two three four five');
    auth.setKey('claude', 'test');
    const router = new AIRouter(settings, auth);
    vi.spyOn(router, 'getProvider').mockReturnValue({ provider: mockProvider, model: 'mock' });

    const repl = new TacRepl(router, settings, auth);
    const chunks: string[] = [];
    await repl.processInput('count to five', (text) => chunks.push(text));

    // Should have 5 text chunks + 1 token count
    const textChunks = chunks.filter(c => !c.includes('[tokens:'));
    expect(textChunks.length).toBe(5);
    expect(textChunks.join('')).toBe('one two three four five');
  });
});
