import type { ModelProfile } from '@tac/core';

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentBlock[];
}

export interface ContentBlock {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

export interface ChatOpts {
  model?: string;
  tools?: ToolDefinition[];
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface StreamChunk {
  type: 'text' | 'tool_use' | 'done' | 'error';
  text?: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolUseId?: string;
  error?: string;
}

export interface TacProvider {
  id: string;
  name: string;
  supportsTools: boolean;
  supportsStreaming: boolean;
  maxContextWindow: number;
  models: Record<ModelProfile, string>;
  chat(messages: Message[], opts: ChatOpts): AsyncGenerator<StreamChunk>;
}
