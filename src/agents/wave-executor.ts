import { EventEmitter } from 'events';
import type { AIProvider } from '../providers/types.js';
import type { ToolRegistry } from '../tools/registry.js';
import type { Wave, AgentContext } from './types.js';
import { AgentRunner } from './runner.js';

export interface WaveResult {
  waveNumber: number;
  success: boolean;
  tasksCompleted: number;
  tasksFailed: number;
  totalIterations: number;
  tokensUsed: { input: number; output: number };
}

export class WaveExecutor extends EventEmitter {
  private maxIterationsPerTask: number;

  constructor(maxIterationsPerTask: number = 20) {
    super();
    this.maxIterationsPerTask = maxIterationsPerTask;
  }

  async executeWave(
    wave: Wave,
    provider: AIProvider,
    tools: ToolRegistry,
    context: AgentContext,
  ): Promise<WaveResult> {
    wave.status = 'running';

    const promises = wave.tasks.map(async (task) => {
      this.emit('task_start', { taskId: task.id, description: task.description });

      const runner = new AgentRunner(this.maxIterationsPerTask);
      const result = await runner.run(task, provider, tools, context);

      this.emit('task_complete', { taskId: task.id, success: result.success });

      return result;
    });

    const results = await Promise.all(promises);

    let tasksCompleted = 0;
    let tasksFailed = 0;
    let totalIterations = 0;
    let totalInput = 0;
    let totalOutput = 0;

    for (const r of results) {
      if (r.success) {
        tasksCompleted++;
      } else {
        tasksFailed++;
      }
      totalIterations += r.iterations;
      totalInput += r.tokensUsed.input;
      totalOutput += r.tokensUsed.output;
    }

    wave.status = tasksFailed > 0 ? 'failed' : 'done';

    return {
      waveNumber: wave.number,
      success: tasksFailed === 0,
      tasksCompleted,
      tasksFailed,
      totalIterations,
      tokensUsed: { input: totalInput, output: totalOutput },
    };
  }
}
