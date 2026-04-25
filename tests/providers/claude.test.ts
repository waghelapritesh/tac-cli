import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ClaudeProvider } from '../../src/providers/claude.js';
import type { AIRequest } from '../../src/providers/types.js';

// Mock the Anthropic SDK
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: class MockAnthropic {
      messages = {
        create: vi.fn().mockResolvedValue({
          content: [{ type: 'text', text: 'Hello from Claude!' }],
          model: 'claude-sonnet-4-20250514',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      };
    },
  };
});

describe('ClaudeProvider', () => {
  let provider: ClaudeProvider;
  const request: AIRequest = {
    messages: [{ role: 'user', content: 'Hello' }],
    model: 'claude-sonnet-4-20250514',
    system: 'You are helpful',
    maxTokens: 1024,
  };

  beforeEach(() => {
    provider = new ClaudeProvider('sk-ant-test-key');
  });

  it('should have correct name', () => {
    expect(provider.name).toBe('claude');
  });

  it('should send a message and return AIResponse', async () => {
    const response = await provider.send(request);
    expect(response.text).toBe('Hello from Claude!');
    expect(response.model).toBe('claude-sonnet-4-20250514');
    expect(response.stopReason).toBe('end_turn');
    expect(response.inputTokens).toBe(10);
    expect(response.outputTokens).toBe(5);
  });

  it('should stream responses', async () => {
    // Override the mock for streaming
    const mockStream = {
      async *[Symbol.asyncIterator]() {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello' } };
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: ' world' } };
        yield { type: 'message_delta', usage: { output_tokens: 5 } };
        yield { type: 'message_start', message: { usage: { input_tokens: 10 } } };
      },
    };
    (provider as any).client.messages.create = vi.fn().mockResolvedValue(mockStream);

    const chunks: any[] = [];
    for await (const chunk of provider.stream(request)) {
      chunks.push(chunk);
    }
    expect(chunks.length).toBeGreaterThan(0);
    const textChunks = chunks.filter(c => c.type === 'text');
    expect(textChunks.length).toBe(2);
    expect(textChunks[0].text).toBe('Hello');
  });
});
