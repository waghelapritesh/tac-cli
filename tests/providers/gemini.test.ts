import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GeminiProvider } from '../../src/providers/gemini.js';
import type { AIRequest } from '../../src/providers/types.js';

vi.mock('@google/generative-ai', () => {
  const mockModel = {
    generateContent: vi.fn().mockResolvedValue({
      response: {
        text: () => 'Hello from Gemini!',
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      },
    }),
    generateContentStream: vi.fn().mockResolvedValue({
      stream: (async function* () {
        yield { text: () => 'Hello' };
        yield { text: () => ' world' };
      })(),
      response: Promise.resolve({
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      }),
    }),
  };
  return {
    GoogleGenerativeAI: class {
      getGenerativeModel() { return mockModel; }
    },
  };
});

describe('GeminiProvider', () => {
  let provider: GeminiProvider;
  const request: AIRequest = {
    messages: [{ role: 'user', content: 'Hello' }],
    model: 'gemini-2.0-flash',
    maxTokens: 1024,
  };

  beforeEach(() => {
    provider = new GeminiProvider('gemini-test-key');
  });

  it('should have correct name', () => {
    expect(provider.name).toBe('gemini');
  });

  it('should send a message and return AIResponse', async () => {
    const response = await provider.send(request);
    expect(response.text).toBe('Hello from Gemini!');
    expect(response.inputTokens).toBe(10);
    expect(response.outputTokens).toBe(5);
  });

  it('should stream responses', async () => {
    const chunks: any[] = [];
    for await (const chunk of provider.stream(request)) {
      chunks.push(chunk);
    }
    const textChunks = chunks.filter(c => c.type === 'text');
    expect(textChunks.length).toBe(2);
    expect(textChunks[0].text).toBe('Hello');
  });
});
