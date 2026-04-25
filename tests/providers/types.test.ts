import { describe, it, expect } from 'vitest';
import type { AIProvider, AIRequest, AIResponse, AIStreamChunk, Message, Tool, ToolCall } from '../../src/providers/types.js';

describe('AI Provider Types', () => {
  it('should define Message type correctly', () => {
    const msg: Message = { role: 'user', content: 'hello' };
    expect(msg.role).toBe('user');
    expect(msg.content).toBe('hello');
  });

  it('should define AIRequest type correctly', () => {
    const req: AIRequest = {
      messages: [{ role: 'user', content: 'test' }],
      model: 'claude-sonnet-4-20250514',
      system: 'You are helpful',
      maxTokens: 1024,
    };
    expect(req.model).toBe('claude-sonnet-4-20250514');
    expect(req.system).toBe('You are helpful');
  });

  it('should define AIResponse type correctly', () => {
    const res: AIResponse = {
      text: 'Hello!',
      inputTokens: 10,
      outputTokens: 5,
      model: 'claude-sonnet-4-20250514',
      stopReason: 'end_turn',
    };
    expect(res.text).toBe('Hello!');
    expect(res.stopReason).toBe('end_turn');
  });

  it('should define AIStreamChunk type correctly', () => {
    const textChunk: AIStreamChunk = { type: 'text', text: 'Hi' };
    const doneChunk: AIStreamChunk = { type: 'done', inputTokens: 10, outputTokens: 5 };
    expect(textChunk.type).toBe('text');
    expect(doneChunk.type).toBe('done');
  });

  it('should define Tool and ToolCall types', () => {
    const tool: Tool = {
      name: 'read_file',
      description: 'Read a file',
      parameters: { path: { type: 'string' } },
    };
    const call: ToolCall = {
      id: 'call_1',
      name: 'read_file',
      arguments: { path: '/tmp/test.txt' },
    };
    expect(tool.name).toBe('read_file');
    expect(call.arguments.path).toBe('/tmp/test.txt');
  });
});
