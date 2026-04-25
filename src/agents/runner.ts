import type { AIProvider, AIRequest, Message } from '../providers/types.js';
import type { ToolRegistry } from '../tools/registry.js';
import type { AgentTask, AgentContext } from './types.js';

export interface RunResult {
  success: boolean;
  output: string;
  error?: string;
  iterations: number;
  tokensUsed: { input: number; output: number };
}

const AGENT_SYSTEM_PROMPT = `You are a coding agent implementing a specific task. Follow TDD (Test-Driven Development) strictly:

1. Write the TEST first — create test files that define expected behavior
2. Verify the test FAILS (it should, since implementation doesn't exist yet)
3. Write the IMPLEMENTATION — create/modify source files to make tests pass
4. Verify the tests PASS

Rules:
- Use the provided tools (Read, Write, Edit, Bash, Glob, Grep, Git) to read and modify files
- Follow existing code patterns and conventions in the project
- Write clean, well-typed TypeScript/JavaScript (or whatever the project uses)
- When done, respond with TASK_COMPLETE on its own line
- Do NOT say TASK_COMPLETE until you have written both tests and implementation
- Keep changes minimal and focused on the task description`;

function buildSystemPrompt(task: AgentTask, context: AgentContext): string {
  const parts = [AGENT_SYSTEM_PROMPT];

  parts.push(`\n## Task\n${task.description}`);

  if (task.files.create?.length) {
    parts.push(`\nFiles to create:\n${task.files.create.map(f => `- ${f}`).join('\n')}`);
  }
  if (task.files.modify?.length) {
    parts.push(`\nFiles to modify:\n${task.files.modify.map(f => `- ${f}`).join('\n')}`);
  }
  if (task.files.test?.length) {
    parts.push(`\nTest files:\n${task.files.test.map(f => `- ${f}`).join('\n')}`);
  }

  parts.push(`\n## Project Context\nWorking directory: ${context.workDir}`);
  parts.push(`Stack: ${context.stackProfile}`);

  if (context.learnings.length > 0) {
    parts.push(`\n## Learnings\n${context.learnings.map(l => `- ${l}`).join('\n')}`);
  }

  parts.push(`\n## Design Spec (excerpt)\n${context.spec.slice(0, 2000)}`);

  return parts.join('\n');
}

export class AgentRunner {
  private maxIterations: number;

  constructor(maxIterations: number = 20) {
    this.maxIterations = maxIterations;
  }

  async run(
    task: AgentTask,
    provider: AIProvider,
    tools: ToolRegistry,
    context: AgentContext,
  ): Promise<RunResult> {
    task.status = 'running';

    const systemPrompt = buildSystemPrompt(task, context);
    const aiTools = tools.toAITools();
    const messages: Message[] = [
      {
        role: 'user',
        content: `Implement this task using TDD. Write tests first, then implementation. When done, say TASK_COMPLETE.\n\nTask: ${task.description}`,
      },
    ];

    let totalInput = 0;
    let totalOutput = 0;
    const outputLog: string[] = [];

    for (let i = 0; i < this.maxIterations; i++) {
      const request: AIRequest = {
        messages: [...messages],
        model: 'mock',
        system: systemPrompt,
        tools: aiTools.length > 0 ? aiTools : undefined,
      };

      const response = await provider.send(request);
      totalInput += response.inputTokens;
      totalOutput += response.outputTokens;

      // Handle tool calls
      if (response.toolCalls && response.toolCalls.length > 0) {
        // Add assistant message with tool calls indicator
        messages.push({ role: 'assistant', content: response.text || '[tool calls]' });

        const toolResults: string[] = [];
        for (const call of response.toolCalls) {
          const tool = tools.get(call.name);
          if (tool) {
            try {
              const result = await tool.execute(call.arguments);
              toolResults.push(`[${call.name}] ${result.success ? result.output : `ERROR: ${result.error}`}`);
            } catch (err: any) {
              toolResults.push(`[${call.name}] ERROR: ${err.message}`);
            }
          } else {
            toolResults.push(`[${call.name}] ERROR: Unknown tool`);
          }
        }

        // Feed tool results back as user message
        messages.push({ role: 'user', content: `Tool results:\n${toolResults.join('\n')}` });
        outputLog.push(...toolResults);
        continue;
      }

      // Text-only response
      if (response.text) {
        outputLog.push(response.text);
        messages.push({ role: 'assistant', content: response.text });

        if (response.text.includes('TASK_COMPLETE')) {
          task.status = 'done';
          task.output = outputLog.join('\n');
          return {
            success: true,
            output: outputLog.join('\n'),
            iterations: i + 1,
            tokensUsed: { input: totalInput, output: totalOutput },
          };
        }

        // AI responded with text but no TASK_COMPLETE — prompt to continue
        messages.push({ role: 'user', content: 'Continue. When done, say TASK_COMPLETE.' });
      }
    }

    // Max iterations reached
    task.status = 'failed';
    task.error = `Max iterations (${this.maxIterations}) reached without TASK_COMPLETE`;
    task.output = outputLog.join('\n');
    return {
      success: false,
      output: outputLog.join('\n'),
      error: `Max iterations (${this.maxIterations}) reached without TASK_COMPLETE`,
      iterations: this.maxIterations,
      tokensUsed: { input: totalInput, output: totalOutput },
    };
  }
}
