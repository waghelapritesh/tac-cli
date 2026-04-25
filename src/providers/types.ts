export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, any>;
}

export interface AIRequest {
  messages: Message[];
  model: string;
  system?: string;
  maxTokens?: number;
  tools?: Tool[];
}

export interface AIResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
  stopReason: string;
  toolCalls?: ToolCall[];
}

export interface AIStreamChunk {
  type: 'text' | 'tool_call' | 'done';
  text?: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AIProvider {
  name: string;
  send(request: AIRequest): Promise<AIResponse>;
  stream(request: AIRequest): AsyncIterable<AIStreamChunk>;
}
