import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TacRepl } from '../../src/repl/repl.js';
import { AIRouter } from '../../src/providers/router.js';
import { Settings } from '../../src/config/settings.js';
import { AuthManager } from '../../src/config/auth.js';
import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from '../../src/providers/types.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

const TEST_DIR = path.join(os.tmpdir(), 'tac-repl-test-' + Date.now());
const GLOBAL_DIR = path.join(TEST_DIR, 'global');
const LOCAL_DIR = path.join(TEST_DIR, 'local');

class MockProvider implements AIProvider {
  name = 'mock';
  async send(request: AIRequest): Promise<AIResponse> {
    return {
      text: 'Mock response',
      inputTokens: 10,
      outputTokens: 5,
      model: 'mock-model',
      stopReason: 'end_turn',
    };
  }
  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    yield { type: 'text', text: 'Mock ' };
    yield { type: 'text', text: 'response' };
    yield { type: 'done', inputTokens: 10, outputTokens: 5 };
  }
}

describe('TacRepl', () => {
  let settings: Settings;
  let auth: AuthManager;
  let router: AIRouter;
  let repl: TacRepl;

  beforeEach(() => {
    fs.mkdirSync(GLOBAL_DIR, { recursive: true });
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
    settings = Settings.load(GLOBAL_DIR, LOCAL_DIR);
    auth = new AuthManager(GLOBAL_DIR);
    auth.setKey('claude', 'test-key');
    router = new AIRouter(settings, auth);
    repl = new TacRepl(router, settings, auth);
  });

  afterEach(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('should recognize /quit command', () => {
    expect(repl.isCommand('/quit')).toBe(true);
    expect(repl.isCommand('/exit')).toBe(true);
    expect(repl.isCommand('hello')).toBe(false);
  });

  it('should recognize /help command', () => {
    expect(repl.isCommand('/help')).toBe(true);
  });

  it('should recognize /clear command', () => {
    expect(repl.isCommand('/clear')).toBe(true);
  });

  it('should recognize /model command', () => {
    expect(repl.isCommand('/model')).toBe(true);
  });

  it('should recognize /status command', () => {
    expect(repl.isCommand('/status')).toBe(true);
  });

  it('should parse command name correctly', () => {
    expect(repl.parseCommand('/quit')).toEqual({ name: 'quit', args: '' });
    expect(repl.parseCommand('/model gpt-4o')).toEqual({ name: 'model', args: 'gpt-4o' });
    expect(repl.parseCommand('/help')).toEqual({ name: 'help', args: '' });
  });

  it('should handle /clear by resetting message history', () => {
    repl.addMessage({ role: 'user', content: 'hello' });
    repl.addMessage({ role: 'assistant', content: 'hi' });
    expect(repl.getMessages().length).toBe(2);
    repl.handleCommand('clear');
    expect(repl.getMessages().length).toBe(0);
  });

  it('should process user input and get response with mock provider', async () => {
    const mockProvider = new MockProvider();
    // Override router to return mock
    vi.spyOn(router, 'getProvider').mockReturnValue({ provider: mockProvider, model: 'mock-model' });

    const output: string[] = [];
    await repl.processInput('hello', (text) => output.push(text));

    expect(output.join('')).toContain('Mock response');
    expect(repl.getMessages().length).toBe(2); // user + assistant
  });
});
