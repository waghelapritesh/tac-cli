import Anthropic from '@anthropic-ai/sdk';
import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from './types.js';

export class ClaudeProvider implements AIProvider {
  name = 'claude';
  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async send(request: AIRequest): Promise<AIResponse> {
    const messages = request.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const params: any = {
      model: request.model,
      max_tokens: request.maxTokens ?? 4096,
      messages,
    };

    if (request.system) {
      params.system = request.system;
    }

    const systemFromMessages = request.messages.find(m => m.role === 'system');
    if (!request.system && systemFromMessages) {
      params.system = systemFromMessages.content;
    }

    const response = await this.client.messages.create(params);

    const text = response.content
      .filter((c: any) => c.type === 'text')
      .map((c: any) => c.text)
      .join('');

    return {
      text,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      model: response.model,
      stopReason: response.stop_reason ?? 'unknown',
    };
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    const messages = request.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const params: any = {
      model: request.model,
      max_tokens: request.maxTokens ?? 4096,
      messages,
      stream: true,
    };

    if (request.system) {
      params.system = request.system;
    }

    const systemFromMessages = request.messages.find(m => m.role === 'system');
    if (!request.system && systemFromMessages) {
      params.system = systemFromMessages.content;
    }

    const stream = await this.client.messages.create(params) as any;

    let inputTokens = 0;
    let outputTokens = 0;

    for await (const event of stream) {
      if (event.type === 'message_start' && event.message?.usage) {
        inputTokens = event.message.usage.input_tokens ?? 0;
      } else if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
        yield { type: 'text', text: event.delta.text };
      } else if (event.type === 'message_delta' && event.usage) {
        outputTokens = event.usage.output_tokens ?? 0;
      }
    }

    yield { type: 'done', inputTokens, outputTokens };
  }
}
