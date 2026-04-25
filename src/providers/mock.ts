import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from './types.js';

export class MockProvider implements AIProvider {
  name = 'mock';
  private cannedResponse: string;
  public lastRequest: AIRequest | null = null;

  constructor(cannedResponse: string = 'This is a mock response.') {
    this.cannedResponse = cannedResponse;
  }

  async send(request: AIRequest): Promise<AIResponse> {
    this.lastRequest = request;
    return {
      text: this.cannedResponse,
      inputTokens: 10,
      outputTokens: this.cannedResponse.split(' ').length,
      model: 'mock-model',
      stopReason: 'end_turn',
    };
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    this.lastRequest = request;
    const words = this.cannedResponse.split(' ');
    for (let i = 0; i < words.length; i++) {
      const text = (i > 0 ? ' ' : '') + words[i];
      yield { type: 'text', text };
    }
    yield {
      type: 'done',
      inputTokens: 10,
      outputTokens: words.length,
    };
  }
}
