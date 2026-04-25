import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OpenAICompatibleProvider } from '../../src/providers/openai-compatible.js';
import type { AIRequest } from '../../src/providers/types.js';

vi.mock('openai', () => {
  return {
    default: class MockOpenAI {
      chat = {
        completions: {
          create: vi.fn().mockResolvedValue({
            choices: [{ message: { content: 'Hello from DeepSeek!' }, finish_reason: 'stop' }],
            model: 'deepseek-chat',
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
        },
      };
      constructor(opts: any) {
        // Store for verification
        (this as any)._opts = opts;
      }
    },
  };
});

describe('OpenAICompatibleProvider', () => {
  let provider: OpenAICompatibleProvider;
  const request: AIRequest = {
    messages: [{ role: 'user', content: 'Hello' }],
    model: 'deepseek-chat',
    maxTokens: 1024,
  };

  beforeEach(() => {
    provider = new OpenAICompatibleProvider('sk-deepseek-test', 'https://api.deepseek.com', 'deepseek');
  });

  it('should have correct name', () => {
    expect(provider.name).toBe('deepseek');
  });

  it('should send a message and return AIResponse', async () => {
    const response = await provider.send(request);
    expect(response.text).toBe('Hello from DeepSeek!');
    expect(response.model).toBe('deepseek-chat');
    expect(response.stopReason).toBe('stop');
  });
});
