import { describe, it, expect, vi } from 'vitest';
import { AgentRunner } from '../../src/agents/runner.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import type { AIProvider, AIRequest, AIResponse } from '../../src/providers/types.js';
import type { AgentTask, AgentContext } from '../../src/agents/types.js';
import type { Tool as ToolDef } from '../../src/tools/types.js';

function createMockTool(name: string, result: string): ToolDef {
  return {
    name,
    description: `Mock ${name} tool`,
    parameters: { path: { type: 'string', description: 'path', required: true } },
    execute: vi.fn().mockResolvedValue({ success: true, output: result }),
  };
}

function makeTask(overrides: Partial<AgentTask> = {}): AgentTask {
  return {
    id: 'task-1',
    description: 'Create a hello.ts file with a greet function',
    files: { create: ['src/hello.ts'], test: ['tests/hello.test.ts'] },
    dependencies: [],
    status: 'pending',
    ...overrides,
  };
}

function makeContext(overrides: Partial<AgentContext> = {}): AgentContext {
  return {
    workDir: '/project',
    featureId: 'add-hello',
    spec: '# Hello Feature\nCreate a greeting function.',
    stackProfile: 'TypeScript + Node.js',
    learnings: [],
    ...overrides,
  };
}

describe('AgentRunner', () => {
  it('should complete a simple task with TASK_COMPLETE response', async () => {
    // Provider returns TASK_COMPLETE immediately
    const provider: AIProvider = {
      name: 'mock',
      send: vi.fn().mockResolvedValue({
        text: 'I have completed the task. TASK_COMPLETE',
        inputTokens: 10,
        outputTokens: 20,
        model: 'mock',
        stopReason: 'end_turn',
      }),
      stream: vi.fn(),
    };

    const registry = new ToolRegistry();
    const runner = new AgentRunner();
    const task = makeTask();
    const ctx = makeContext();

    const result = await runner.run(task, provider, registry, ctx);

    expect(result.success).toBe(true);
    expect(result.output).toContain('TASK_COMPLETE');
    expect(task.status).toBe('done');
  });

  it('should execute tool calls in conversation loop', async () => {
    const callCount = { n: 0 };
    const provider: AIProvider = {
      name: 'mock',
      send: vi.fn().mockImplementation(async (req: AIRequest): Promise<AIResponse> => {
        callCount.n++;
        if (callCount.n === 1) {
          // First call: AI wants to use a tool
          return {
            text: '',
            inputTokens: 10,
            outputTokens: 20,
            model: 'mock',
            stopReason: 'tool_use',
            toolCalls: [{
              id: 'call-1',
              name: 'Read',
              arguments: { path: 'src/hello.ts' },
            }],
          };
        }
        // Second call: AI is done
        return {
          text: 'Done writing files. TASK_COMPLETE',
          inputTokens: 10,
          outputTokens: 20,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }),
      stream: vi.fn(),
    };

    const registry = new ToolRegistry();
    registry.register(createMockTool('Read', 'file contents here'));

    const runner = new AgentRunner();
    const task = makeTask();
    const result = await runner.run(task, provider, registry, makeContext());

    expect(result.success).toBe(true);
    expect(callCount.n).toBe(2);
    expect(task.status).toBe('done');
  });

  it('should stop at max iterations', async () => {
    // Provider never says TASK_COMPLETE
    const provider: AIProvider = {
      name: 'mock',
      send: vi.fn().mockResolvedValue({
        text: 'Still working on it...',
        inputTokens: 10,
        outputTokens: 5,
        model: 'mock',
        stopReason: 'end_turn',
      }),
      stream: vi.fn(),
    };

    const registry = new ToolRegistry();
    const runner = new AgentRunner(5); // maxIterations = 5
    const task = makeTask();
    const result = await runner.run(task, provider, registry, makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toContain('Max iterations');
    expect(task.status).toBe('failed');
  });

  it('should include TDD enforcement in system prompt', async () => {
    let capturedRequest: AIRequest | null = null;
    const provider: AIProvider = {
      name: 'mock',
      send: vi.fn().mockImplementation(async (req: AIRequest) => {
        capturedRequest = req;
        return {
          text: 'TASK_COMPLETE',
          inputTokens: 10,
          outputTokens: 5,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }),
      stream: vi.fn(),
    };

    const runner = new AgentRunner();
    await runner.run(makeTask(), provider, new ToolRegistry(), makeContext());

    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest!.system).toContain('TDD');
    expect(capturedRequest!.system).toContain('test');
  });

  it('should handle tool execution errors gracefully', async () => {
    const callCount = { n: 0 };
    const provider: AIProvider = {
      name: 'mock',
      send: vi.fn().mockImplementation(async (): Promise<AIResponse> => {
        callCount.n++;
        if (callCount.n === 1) {
          return {
            text: '',
            inputTokens: 10,
            outputTokens: 20,
            model: 'mock',
            stopReason: 'tool_use',
            toolCalls: [{
              id: 'call-1',
              name: 'UnknownTool',
              arguments: {},
            }],
          };
        }
        return {
          text: 'TASK_COMPLETE',
          inputTokens: 10,
          outputTokens: 5,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }),
      stream: vi.fn(),
    };

    const runner = new AgentRunner();
    const result = await runner.run(makeTask(), provider, new ToolRegistry(), makeContext());

    expect(result.success).toBe(true); // It recovered and completed
  });
});
