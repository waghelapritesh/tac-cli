import { describe, it, expect, vi } from 'vitest';
import { PipelineEventBus, ConsoleRenderer, type PipelineEvent } from '../../src/agents/events.js';

describe('PipelineEventBus', () => {
  it('should emit and receive stage_start events', () => {
    const bus = new PipelineEventBus();
    const received: PipelineEvent[] = [];

    bus.on('stage_start', (event) => received.push(event));
    bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });

    expect(received).toHaveLength(1);
    expect(received[0].type).toBe('stage_start');
    expect((received[0] as any).stage).toBe('ASK');
  });

  it('should emit wave and task events', () => {
    const bus = new PipelineEventBus();
    const received: PipelineEvent[] = [];

    bus.on('wave_start', (event) => received.push(event));
    bus.on('wave_complete', (event) => received.push(event));
    bus.on('task_start', (event) => received.push(event));
    bus.on('task_complete', (event) => received.push(event));

    bus.emit('wave_start', { type: 'wave_start', wave: 1, totalWaves: 3 });
    bus.emit('task_start', { type: 'task_start', taskId: 'task-1', description: 'Create types' });
    bus.emit('task_complete', { type: 'task_complete', taskId: 'task-1', success: true });
    bus.emit('wave_complete', { type: 'wave_complete', wave: 1, tasksCompleted: 1 });

    expect(received).toHaveLength(4);
    expect(received[0].type).toBe('wave_start');
    expect(received[3].type).toBe('wave_complete');
  });

  it('should emit error events', () => {
    const bus = new PipelineEventBus();
    const errors: PipelineEvent[] = [];

    bus.on('error', (event) => errors.push(event));
    bus.emit('error', { type: 'error', message: 'Something broke' });

    expect(errors).toHaveLength(1);
    expect((errors[0] as any).message).toBe('Something broke');
  });

  it('should emit tool_call and ai_response events', () => {
    const bus = new PipelineEventBus();
    const received: PipelineEvent[] = [];

    bus.on('tool_call', (event) => received.push(event));
    bus.on('ai_response', (event) => received.push(event));

    bus.emit('tool_call', { type: 'tool_call', tool: 'Read', params: { path: 'foo.ts' } });
    bus.emit('ai_response', { type: 'ai_response', tokens: 150 });

    expect(received).toHaveLength(2);
  });
});

describe('ConsoleRenderer', () => {
  it('should format stage_start events', () => {
    const output: string[] = [];
    const renderer = new ConsoleRenderer((text) => output.push(text));
    const bus = new PipelineEventBus();

    renderer.subscribe(bus);
    bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });

    expect(output).toHaveLength(1);
    expect(output[0]).toContain('ASK');
  });

  it('should format wave progress', () => {
    const output: string[] = [];
    const renderer = new ConsoleRenderer((text) => output.push(text));
    const bus = new PipelineEventBus();

    renderer.subscribe(bus);
    bus.emit('wave_start', { type: 'wave_start', wave: 2, totalWaves: 3 });

    expect(output).toHaveLength(1);
    expect(output[0]).toContain('Wave 2/3');
  });

  it('should format task completion', () => {
    const output: string[] = [];
    const renderer = new ConsoleRenderer((text) => output.push(text));
    const bus = new PipelineEventBus();

    renderer.subscribe(bus);
    bus.emit('task_complete', { type: 'task_complete', taskId: 'task-1', success: true });

    expect(output).toHaveLength(1);
    expect(output[0]).toContain('task-1');
  });

  it('should format error events', () => {
    const output: string[] = [];
    const renderer = new ConsoleRenderer((text) => output.push(text));
    const bus = new PipelineEventBus();

    renderer.subscribe(bus);
    bus.emit('error', { type: 'error', message: 'Connection failed' });

    expect(output).toHaveLength(1);
    expect(output[0]).toContain('Connection failed');
  });
});
