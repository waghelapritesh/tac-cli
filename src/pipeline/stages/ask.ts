import type { AIProvider, AIRequest, AIResponse, Tool as AITool } from '../../providers/types.js';

export interface QAPair {
  question: string;
  options?: string[];
  answer: string;
}

export interface AskResult {
  qaHistory: QAPair[];
  complete: boolean;
}

/**
 * Parse AI response to extract structured question or completion marker.
 *
 * Expected format in AI response:
 *   QUESTION: What framework do you want?
 *   OPTION: React
 *   OPTION: Vue
 *   OPTION: Svelte
 *
 * Or:
 *   ASK_COMPLETE
 *
 * Or open-ended:
 *   QUESTION: Describe the user flow you want.
 */
export function parseAskResponse(text: string): { complete: boolean; question?: string; options?: string[] } {
  const trimmed = text.trim();

  if (trimmed.includes('ASK_COMPLETE')) {
    return { complete: true };
  }

  const questionMatch = trimmed.match(/QUESTION:\s*(.+?)(?:\n|$)/);
  if (!questionMatch) {
    // No structured markers found - treat entire response as a question
    return { complete: false, question: trimmed };
  }

  const question = questionMatch[1].trim();
  const options: string[] = [];
  const optionRegex = /OPTION:\s*(.+?)(?:\n|$)/g;
  let match;
  while ((match = optionRegex.exec(trimmed)) !== null) {
    options.push(match[1].trim());
  }

  return {
    complete: false,
    question,
    options: options.length > 0 ? options : undefined,
  };
}

const ASK_SYSTEM_PROMPT = `You are a senior software architect helping plan a feature. Your job is to ask clarifying questions before design begins.

Rules:
1. Ask ONE question at a time using: QUESTION: <your question>
2. If the question has specific options, list them with: OPTION: <option text>
3. When you have enough context to design, respond with: ASK_COMPLETE
4. You have access to tools to read the codebase — use them to understand existing patterns before asking.
5. Keep questions focused and practical — avoid philosophical or obvious questions.
6. Typically 2-5 questions is enough. Don't over-ask.`;

export class AskStage {
  buildRequest(
    description: string,
    qaHistory: QAPair[],
    aiTools: AITool[],
    model: string,
  ): AIRequest {
    const messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [];

    // Initial user message with feature description
    messages.push({
      role: 'user',
      content: `I want to build: ${description}\n\nPlease ask me clarifying questions before we begin designing. When you have enough context, respond with ASK_COMPLETE.`,
    });

    // Add Q&A history as conversation turns
    for (const qa of qaHistory) {
      messages.push({
        role: 'assistant',
        content: qa.options
          ? `QUESTION: ${qa.question}\n${qa.options.map(o => `OPTION: ${o}`).join('\n')}`
          : `QUESTION: ${qa.question}`,
      });
      messages.push({ role: 'user', content: qa.answer });
    }

    return {
      messages,
      model,
      system: ASK_SYSTEM_PROMPT,
      tools: aiTools,
    };
  }
}
