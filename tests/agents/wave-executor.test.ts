import { describe, it, expect, vi } from 'vitest';
import { WaveExecutor } from '../../src/agents/wave-executor.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import type { AIProvider, AIResponse } from '../../src/providers/types.js';
import type { Wave, AgentContext } from '../../src/agents/types.js';

function makeProvider(): AIProvider {
  return {
    name: 'mock',
    send: vi.fn().mockResolvedValue({
      text: 'Done. TASK_COMPLETE',
      inputTokens: 10,
      outputTokens: 5,
      model: 'mock',
      stopReason: 'end_turn',
    }),
    stream: vi.fn(),
  };
}

function makeContext(): AgentContext {
  return {
    workDir: '/project',
    featureId: 'feat-1',
    spec: '# Spec',
    stackProfile: 'TypeScript',
    learnings: [],
  };
}

describe('WaveExecutor', () => {
  it('should execute all tasks in a wave in parallel', async () => {
    const wave: Wave = {
      number: 1,
      tasks: [
        { id: 'task-1', description: 'Create types', files: { create: ['types.ts'] }, dependencies: [], status: 'pending' },
        { id: 'task-2', description: 'Create utils', files: { create: ['utils.ts'] }, dependencies: [], status: 'pending' },
      ],
      status: 'pending',
    };

    const provider = makeProvider();
    const registry = new ToolRegistry();
    const executor = new WaveExecutor();

    const result = await executor.executeWave(wave, provider, registry, makeContext());

    expect(result.success).toBe(true);
    expect(result.tasksCompleted).toBe(2);
    expect(result.tasksFailed).toBe(0);
    expect(wave.status).toBe('done');
    expect(wave.tasks[0].status).toBe('done');
    expect(wave.tasks[1].status).toBe('done');
  });

  it('should handle task failure without blocking others', async () => {
    // Provider that never says TASK_COMPLETE — all tasks will hit max iterations
    const provider: AIProvider = {
      name: 'mock',
      send: vi.fn().mockResolvedValue({
        text: 'Still working...',
        inputTokens: 10,
        outputTokens: 5,
        model: 'mock',
        stopReason: 'end_turn',
      }),
      stream: vi.fn(),
    };

    const wave: Wave = {
      number: 1,
      tasks: [
        { id: 'task-fail', description: 'Will fail', files: {}, dependencies: [], status: 'pending' },
      ],
      status: 'pending',
    };

    const executor = new WaveExecutor(2); // Low max iterations so test is fast
    const result = await executor.executeWave(wave, provider, new ToolRegistry(), makeContext());

    expect(result.tasksFailed).toBe(1);
    expect(result.tasksCompleted).toBe(0);
    expect(wave.status).toBe('failed');
  });

  it('should emit events during execution', async () => {
    const wave: Wave = {
      number: 1,
      tasks: [
        { id: 'task-1', description: 'Create types', files: {}, dependencies: [], status: 'pending' },
      ],
      status: 'pending',
    };

    const executor = new WaveExecutor();
    const events: string[] = [];
    executor.on('task_start', (data) => events.push(`start:${data.taskId}`));
    executor.on('task_complete', (data) => events.push(`done:${data.taskId}:${data.success}`));

    await executor.executeWave(wave, makeProvider(), new ToolRegistry(), makeContext());

    expect(events).toContain('start:task-1');
    expect(events).toContain('done:task-1:true');
  });
});
