import OpenAI from 'openai';
import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from './types.js';

export class OpenAIProvider implements AIProvider {
  name = 'openai';
  protected client: OpenAI;

  constructor(apiKey: string, baseURL?: string) {
    const opts: any = { apiKey };
    if (baseURL) opts.baseURL = baseURL;
    this.client = new OpenAI(opts);
  }

  async send(request: AIRequest): Promise<AIResponse> {
    const messages = request.messages.map(m => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    if (request.system) {
      messages.unshift({ role: 'system', content: request.system });
    }

    const params: any = {
      model: request.model,
      messages,
    };
    if (request.maxTokens) params.max_tokens = request.maxTokens;

    const response = await this.client.chat.completions.create(params);

    return {
      text: response.choices[0]?.message?.content ?? '',
      inputTokens: response.usage?.prompt_tokens ?? 0,
      outputTokens: response.usage?.completion_tokens ?? 0,
      model: response.model,
      stopReason: response.choices[0]?.finish_reason ?? 'unknown',
    };
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    const messages = request.messages.map(m => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    if (request.system) {
      messages.unshift({ role: 'system', content: request.system });
    }

    const params: any = {
      model: request.model,
      messages,
      stream: true,
    };
    if (request.maxTokens) params.max_tokens = request.maxTokens;

    const stream = await this.client.chat.completions.create(params) as any;

    let inputTokens = 0;
    let outputTokens = 0;

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.content) {
        yield { type: 'text', text: delta.content };
      }
      if (chunk.usage) {
        inputTokens = chunk.usage.prompt_tokens ?? 0;
        outputTokens = chunk.usage.completion_tokens ?? 0;
      }
    }

    yield { type: 'done', inputTokens, outputTokens };
  }
}
