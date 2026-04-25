import { EventEmitter } from 'events';

export type PipelineEvent =
  | { type: 'stage_start'; stage: string }
  | { type: 'stage_complete'; stage: string }
  | { type: 'wave_start'; wave: number; totalWaves: number }
  | { type: 'wave_complete'; wave: number; tasksCompleted: number }
  | { type: 'task_start'; taskId: string; description: string }
  | { type: 'task_complete'; taskId: string; success: boolean }
  | { type: 'tool_call'; tool: string; params: any }
  | { type: 'ai_response'; tokens: number }
  | { type: 'error'; message: string };

export class PipelineEventBus extends EventEmitter {
  emit(event: string, data: PipelineEvent): boolean {
    return super.emit(event, data);
  }

  on(event: string, listener: (data: PipelineEvent) => void): this {
    return super.on(event, listener);
  }
}

export class ConsoleRenderer {
  private write: (text: string) => void;

  constructor(write?: (text: string) => void) {
    this.write = write || ((text) => console.log(text));
  }

  subscribe(bus: PipelineEventBus): void {
    bus.on('stage_start', (event) => {
      const e = event as { type: 'stage_start'; stage: string };
      this.write(`[${e.stage}] Starting...`);
    });

    bus.on('stage_complete', (event) => {
      const e = event as { type: 'stage_complete'; stage: string };
      this.write(`[${e.stage}] Complete`);
    });

    bus.on('wave_start', (event) => {
      const e = event as { type: 'wave_start'; wave: number; totalWaves: number };
      this.write(`  Wave ${e.wave}/${e.totalWaves} starting...`);
    });

    bus.on('wave_complete', (event) => {
      const e = event as { type: 'wave_complete'; wave: number; tasksCompleted: number };
      this.write(`  Wave ${e.wave} complete (${e.tasksCompleted} tasks)`);
    });

    bus.on('task_start', (event) => {
      const e = event as { type: 'task_start'; taskId: string; description: string };
      this.write(`    [${e.taskId}] ${e.description}`);
    });

    bus.on('task_complete', (event) => {
      const e = event as { type: 'task_complete'; taskId: string; success: boolean };
      const icon = e.success ? 'OK' : 'FAIL';
      this.write(`    [${e.taskId}] ${icon}`);
    });

    bus.on('tool_call', (event) => {
      const e = event as { type: 'tool_call'; tool: string; params: any };
      this.write(`      -> ${e.tool}`);
    });

    bus.on('ai_response', (event) => {
      const e = event as { type: 'ai_response'; tokens: number };
      this.write(`      <- ${e.tokens} tokens`);
    });

    bus.on('error', (event) => {
      const e = event as { type: 'error'; message: string };
      this.write(`  ERROR: ${e.message}`);
    });
  }
}
