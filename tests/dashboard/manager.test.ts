import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DashboardManager } from '../../src/dashboard/manager.js';
import { PipelineEventBus } from '../../src/agents/events.js';

describe('DashboardManager', () => {
  let bus: PipelineEventBus;
  let manager: DashboardManager;
  let renderCalls: number;
  let lastOutput: string;

  beforeEach(() => {
    bus = new PipelineEventBus();
    renderCalls = 0;
    lastOutput = '';
    manager = new DashboardManager(bus, (text) => {
      renderCalls++;
      lastOutput = text;
    });
  });

  describe('event subscription', () => {
    it('should subscribe to pipeline events', () => {
      manager.start();
      bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });

      expect(renderCalls).toBeGreaterThan(0);
    });

    it('should update state from stage events', () => {
      manager.start();
      bus.emit('stage_start', { type: 'stage_start', stage: 'DESIGN' });

      const state = manager.getState();
      expect(state.stage).toBe('DESIGN');
    });

    it('should update state from task events', () => {
      manager.start();
      bus.emit('task_start', { type: 'task_start', taskId: 'task-1', description: 'Create model' });

      const state = manager.getState();
      expect(state.agents).toHaveLength(1);
      expect(state.agents[0].id).toBe('task-1');
    });

    it('should track cost from ai_response', () => {
      manager.start();
      bus.emit('ai_response', { type: 'ai_response', tokens: 1000 });
      bus.emit('ai_response', { type: 'ai_response', tokens: 500 });

      const state = manager.getState();
      expect(state.cost.tokens).toBe(1500);
    });
  });

  describe('toggle mode', () => {
    it('should start in dashboard mode', () => {
      expect(manager.getMode()).toBe('dashboard');
    });

    it('should toggle between dashboard and repl mode', () => {
      manager.toggle();
      expect(manager.getMode()).toBe('repl');

      manager.toggle();
      expect(manager.getMode()).toBe('dashboard');
    });

    it('should render differently in repl mode', () => {
      manager.start();
      manager.toggle(); // switch to repl

      bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });

      // In REPL mode, output should be simpler (inline)
      expect(lastOutput).not.toContain('\x1b[2J'); // no clear screen
    });

    it('should render full dashboard in dashboard mode', () => {
      manager.start();
      bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });

      expect(lastOutput).toContain('\x1b[2J'); // clear screen in dashboard mode
    });
  });

  describe('setFeature', () => {
    it('should set feature name', () => {
      manager.setFeature('Add user auth');
      const state = manager.getState();
      expect(state.feature).toBe('Add user auth');
    });
  });

  describe('stop', () => {
    it('should stop rendering on events after stop', () => {
      manager.start();
      bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });
      const callsBefore = renderCalls;

      manager.stop();
      bus.emit('stage_start', { type: 'stage_start', stage: 'DESIGN' });

      expect(renderCalls).toBe(callsBefore);
    });
  });
});
