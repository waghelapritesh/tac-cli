import { GoogleGenerativeAI } from '@google/generative-ai';
import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from './types.js';

export class GeminiProvider implements AIProvider {
  name = 'gemini';
  private genAI: GoogleGenerativeAI;

  constructor(apiKey: string) {
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async send(request: AIRequest): Promise<AIResponse> {
    const model = this.genAI.getGenerativeModel({ model: request.model });

    const contents = request.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const result = await model.generateContent({
      contents,
      systemInstruction: request.system
        ? { role: 'user', parts: [{ text: request.system }] }
        : undefined,
    } as any);

    const response = result.response;
    const usage = response.usageMetadata;

    return {
      text: response.text(),
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: usage?.candidatesTokenCount ?? 0,
      model: request.model,
      stopReason: 'stop',
    };
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    const model = this.genAI.getGenerativeModel({ model: request.model });

    const contents = request.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const result = await model.generateContentStream({
      contents,
      systemInstruction: request.system
        ? { role: 'user', parts: [{ text: request.system }] }
        : undefined,
    } as any);

    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) {
        yield { type: 'text', text };
      }
    }

    const response = await result.response;
    const usage = response.usageMetadata;

    yield {
      type: 'done',
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: usage?.candidatesTokenCount ?? 0,
    };
  }
}
