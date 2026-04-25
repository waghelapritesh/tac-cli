import { Ollama } from 'ollama';
import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from './types.js';

export class OllamaProvider implements AIProvider {
  name = 'ollama';
  private client: Ollama;

  constructor(host?: string) {
    this.client = new Ollama({ host: host ?? 'http://localhost:11434' });
  }

  async send(request: AIRequest): Promise<AIResponse> {
    const messages = request.messages.map(m => ({
      role: m.role,
      content: m.content,
    }));

    if (request.system) {
      messages.unshift({ role: 'system', content: request.system });
    }

    const response = await this.client.chat({
      model: request.model,
      messages,
      stream: false,
    });

    return {
      text: response.message.content,
      inputTokens: (response as any).prompt_eval_count ?? 0,
      outputTokens: (response as any).eval_count ?? 0,
      model: (response as any).model ?? request.model,
      stopReason: 'stop',
    };
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    const messages = request.messages.map(m => ({
      role: m.role,
      content: m.content,
    }));

    if (request.system) {
      messages.unshift({ role: 'system', content: request.system });
    }

    const stream = await this.client.chat({
      model: request.model,
      messages,
      stream: true,
    }) as any;

    let inputTokens = 0;
    let outputTokens = 0;

    for await (const chunk of stream) {
      if (chunk.message?.content) {
        yield { type: 'text', text: chunk.message.content };
      }
      if (chunk.done) {
        inputTokens = chunk.prompt_eval_count ?? 0;
        outputTokens = chunk.eval_count ?? 0;
      }
    }

    yield { type: 'done', inputTokens, outputTokens };
  }
}
