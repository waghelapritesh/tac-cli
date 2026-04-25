import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OpenAIProvider } from '../../src/providers/openai.js';
import type { AIRequest } from '../../src/providers/types.js';

vi.mock('openai', () => {
  return {
    default: class MockOpenAI {
      chat = {
        completions: {
          create: vi.fn().mockResolvedValue({
            choices: [{ message: { content: 'Hello from OpenAI!' }, finish_reason: 'stop' }],
            model: 'gpt-4o',
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
        },
      };
    },
  };
});

describe('OpenAIProvider', () => {
  let provider: OpenAIProvider;
  const request: AIRequest = {
    messages: [{ role: 'user', content: 'Hello' }],
    model: 'gpt-4o',
    maxTokens: 1024,
  };

  beforeEach(() => {
    provider = new OpenAIProvider('sk-openai-test');
  });

  it('should have correct name', () => {
    expect(provider.name).toBe('openai');
  });

  it('should send a message and return AIResponse', async () => {
    const response = await provider.send(request);
    expect(response.text).toBe('Hello from OpenAI!');
    expect(response.model).toBe('gpt-4o');
    expect(response.stopReason).toBe('stop');
    expect(response.inputTokens).toBe(10);
    expect(response.outputTokens).toBe(5);
  });

  it('should stream responses', async () => {
    const mockStream = {
      async *[Symbol.asyncIterator]() {
        yield { choices: [{ delta: { content: 'Hello' } }] };
        yield { choices: [{ delta: { content: ' world' } }] };
        yield { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
      },
    };
    (provider as any).client.chat.completions.create = vi.fn().mockResolvedValue(mockStream);

    const chunks: any[] = [];
    for await (const chunk of provider.stream(request)) {
      chunks.push(chunk);
    }
    const textChunks = chunks.filter(c => c.type === 'text');
    expect(textChunks.length).toBe(2);
    expect(textChunks[0].text).toBe('Hello');
  });
});
