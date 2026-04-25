import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OllamaProvider } from '../../src/providers/ollama.js';
import type { AIRequest } from '../../src/providers/types.js';

vi.mock('ollama', () => {
  return {
    Ollama: class MockOllama {
      chat = vi.fn().mockResolvedValue({
        message: { content: 'Hello from Ollama!' },
        model: 'llama3',
        eval_count: 5,
        prompt_eval_count: 10,
      });
    },
  };
});

describe('OllamaProvider', () => {
  let provider: OllamaProvider;
  const request: AIRequest = {
    messages: [{ role: 'user', content: 'Hello' }],
    model: 'llama3',
  };

  beforeEach(() => {
    provider = new OllamaProvider();
  });

  it('should have correct name', () => {
    expect(provider.name).toBe('ollama');
  });

  it('should send a message and return AIResponse', async () => {
    const response = await provider.send(request);
    expect(response.text).toBe('Hello from Ollama!');
    expect(response.model).toBe('llama3');
    expect(response.inputTokens).toBe(10);
    expect(response.outputTokens).toBe(5);
  });

  it('should stream responses', async () => {
    const mockStreamResponse = (async function* () {
      yield { message: { content: 'Hello' }, done: false };
      yield { message: { content: ' world' }, done: false };
      yield { message: { content: '' }, done: true, eval_count: 5, prompt_eval_count: 10 };
    })();
    (provider as any).client.chat = vi.fn().mockResolvedValue(mockStreamResponse);

    const chunks: any[] = [];
    for await (const chunk of provider.stream(request)) {
      chunks.push(chunk);
    }
    const textChunks = chunks.filter(c => c.type === 'text');
    expect(textChunks.length).toBe(2);
    expect(textChunks[0].text).toBe('Hello');
  });
});
