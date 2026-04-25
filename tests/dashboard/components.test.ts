import { describe, it, expect, beforeEach } from 'vitest';
import { TerminalDashboard, type DashboardState } from '../../src/dashboard/components.js';

function makeState(overrides?: Partial<DashboardState>): DashboardState {
  return {
    feature: 'Add login page',
    stage: 'DESIGN',
    progress: { current: 3, total: 10 },
    agents: [
      { id: 'agent-1', status: 'running', description: 'Create types' },
      { id: 'agent-2', status: 'done', description: 'Write tests' },
    ],
    logs: ['Starting task...', 'Reading files...'],
    cost: { tokens: 15000, cents: 45 },
    ...overrides,
  };
}

describe('TerminalDashboard', () => {
  let dashboard: TerminalDashboard;
  let output: string;

  beforeEach(() => {
    output = '';
    dashboard = new TerminalDashboard((text) => { output = text; });
  });

  describe('render', () => {
    it('should render feature name', () => {
      dashboard.render(makeState());
      expect(output).toContain('Add login page');
    });

    it('should render current stage', () => {
      dashboard.render(makeState());
      expect(output).toContain('DESIGN');
    });

    it('should render progress bar', () => {
      dashboard.render(makeState({ progress: { current: 5, total: 10 } }));
      expect(output).toContain('50%');
    });

    it('should render 0% progress', () => {
      dashboard.render(makeState({ progress: { current: 0, total: 10 } }));
      expect(output).toContain('0%');
    });

    it('should render 100% progress', () => {
      dashboard.render(makeState({ progress: { current: 10, total: 10 } }));
      expect(output).toContain('100%');
    });

    it('should render agent list with status', () => {
      dashboard.render(makeState());
      expect(output).toContain('agent-1');
      expect(output).toContain('Create types');
      expect(output).toContain('agent-2');
    });

    it('should render log lines', () => {
      dashboard.render(makeState({ logs: ['Hello world', 'Task done'] }));
      expect(output).toContain('Hello world');
      expect(output).toContain('Task done');
    });

    it('should render cost info', () => {
      dashboard.render(makeState({ cost: { tokens: 25000, cents: 75 } }));
      expect(output).toContain('25000');
      expect(output).toContain('$0.75');
    });

    it('should use box-drawing characters', () => {
      dashboard.render(makeState());
      // Should contain some box drawing
      expect(output).toMatch(/[┌┐└┘│─╔╗╚╝║═]/);
    });

    it('should contain ANSI escape codes for styling', () => {
      dashboard.render(makeState());
      // Bold or color codes
      expect(output).toContain('\x1b[');
    });
  });

  describe('update', () => {
    it('should update feature name from state', () => {
      dashboard.update({ type: 'stage_start', stage: 'ASK' });
      const state = dashboard.getState();
      expect(state.stage).toBe('ASK');
    });

    it('should update progress from wave events', () => {
      dashboard.update({ type: 'wave_start', wave: 2, totalWaves: 5 });
      const state = dashboard.getState();
      expect(state.progress.total).toBe(5);
    });

    it('should update progress from wave_complete', () => {
      dashboard.update({ type: 'wave_start', wave: 1, totalWaves: 3 });
      dashboard.update({ type: 'wave_complete', wave: 1, tasksCompleted: 2 });
      const state = dashboard.getState();
      expect(state.progress.current).toBe(1);
    });

    it('should add agent on task_start', () => {
      dashboard.update({ type: 'task_start', taskId: 'task-1', description: 'Build API' });
      const state = dashboard.getState();
      expect(state.agents).toHaveLength(1);
      expect(state.agents[0].id).toBe('task-1');
      expect(state.agents[0].status).toBe('running');
    });

    it('should update agent on task_complete', () => {
      dashboard.update({ type: 'task_start', taskId: 'task-1', description: 'Build API' });
      dashboard.update({ type: 'task_complete', taskId: 'task-1', success: true });
      const state = dashboard.getState();
      expect(state.agents[0].status).toBe('done');
    });

    it('should track cost from ai_response', () => {
      dashboard.update({ type: 'ai_response', tokens: 500 });
      dashboard.update({ type: 'ai_response', tokens: 300 });
      const state = dashboard.getState();
      expect(state.cost.tokens).toBe(800);
    });

    it('should add log entries from tool_call', () => {
      dashboard.update({ type: 'tool_call', tool: 'Read', params: { path: 'foo.ts' } });
      const state = dashboard.getState();
      expect(state.logs.length).toBeGreaterThan(0);
      expect(state.logs[state.logs.length - 1]).toContain('Read');
    });

    it('should add error to logs', () => {
      dashboard.update({ type: 'error', message: 'Something broke' });
      const state = dashboard.getState();
      expect(state.logs[state.logs.length - 1]).toContain('Something broke');
    });

    it('should limit logs to 10 lines', () => {
      for (let i = 0; i < 15; i++) {
        dashboard.update({ type: 'tool_call', tool: `Tool${i}`, params: {} });
      }
      const state = dashboard.getState();
      expect(state.logs.length).toBeLessThanOrEqual(10);
    });
  });
});
