import Anthropic from '@anthropic-ai/sdk';
import type { TacProvider, Message, ChatOpts, StreamChunk } from './types.js';

export class AnthropicProvider implements TacProvider {
  id = 'anthropic';
  name = 'Claude';
  supportsTools = true;
  supportsStreaming = true;
  maxContextWindow = 200_000;
  models = {
    quality: 'claude-opus-4-6' as const,
    balanced: 'claude-sonnet-4-6' as const,
    fast: 'claude-haiku-4-5-20251001' as const,
  };

  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async *chat(messages: Message[], opts: ChatOpts): AsyncGenerator<StreamChunk> {
    const model = opts.model ?? this.models.balanced;
    const maxTokens = opts.maxTokens ?? 8192;

    const systemMsg = messages.find(m => m.role === 'system');
    const conversationMsgs = messages.filter(m => m.role !== 'system');

    try {
      const stream = this.client.messages.stream({
        model,
        max_tokens: maxTokens,
        system: typeof systemMsg?.content === 'string' ? systemMsg.content : undefined,
        messages: conversationMsgs.map(m => ({
          role: m.role as 'user' | 'assistant',
          content: m.content as string,
        })),
        tools: opts.tools?.map(t => ({
          name: t.name,
          description: t.description,
          input_schema: t.input_schema as Anthropic.Tool.InputSchema,
        })),
      });

      // Use finalMessage to get complete response (avoids double-done and partial tool inputs)
      const finalMessage = await stream.finalMessage();
      for (const block of finalMessage.content) {
        if (block.type === 'text') {
          yield { type: 'text', text: block.text };
        } else if (block.type === 'tool_use') {
          yield {
            type: 'tool_use',
            toolName: block.name,
            toolInput: block.input as Record<string, unknown>,
            toolUseId: block.id,
          };
        }
      }
      yield { type: 'done' };
    } catch (err) {
      yield { type: 'error', error: (err as Error).message };
    }
  }
}
