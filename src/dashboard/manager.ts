import { TerminalDashboard, type DashboardState } from './components.js';
import type { PipelineEventBus, PipelineEvent } from '../agents/events.js';

type DashboardMode = 'dashboard' | 'repl';

export class DashboardManager {
  private dashboard: TerminalDashboard;
  private bus: PipelineEventBus;
  private mode: DashboardMode = 'dashboard';
  private write: (text: string) => void;
  private running = false;
  private listener: ((event: PipelineEvent) => void) | null = null;

  constructor(bus: PipelineEventBus, write?: (text: string) => void) {
    this.bus = bus;
    this.write = write || ((text) => process.stdout.write(text));
    this.dashboard = new TerminalDashboard(this.write);
  }

  start(): void {
    this.running = true;
    const eventTypes = [
      'stage_start', 'stage_complete',
      'wave_start', 'wave_complete',
      'task_start', 'task_complete',
      'tool_call', 'ai_response',
      'error',
    ];

    this.listener = (event: PipelineEvent) => {
      if (!this.running) return;
      this.dashboard.update(event);
      this.render();
    };

    for (const eventType of eventTypes) {
      this.bus.on(eventType, this.listener);
    }
  }

  stop(): void {
    this.running = false;
    // Remove listeners
    if (this.listener) {
      this.bus.removeAllListeners();
      this.listener = null;
    }
  }

  toggle(): void {
    this.mode = this.mode === 'dashboard' ? 'repl' : 'dashboard';
  }

  getMode(): DashboardMode {
    return this.mode;
  }

  getState(): DashboardState {
    return this.dashboard.getState();
  }

  setFeature(name: string): void {
    const state = this.dashboard.getState();
    state.feature = name;
    // Need to re-render with the updated feature name
    // We do this by updating internal state through a fresh render
    this.dashboard = new TerminalDashboard(this.write);
    // Replay the feature name
    const internalState = this.dashboard.getState();
    internalState.feature = name;
    // Actually, we need a way to set state. Let's use update events.
    // Simpler: expose setState
    (this.dashboard as any).state.feature = name;
  }

  private render(): void {
    if (this.mode === 'dashboard') {
      this.dashboard.render(this.dashboard.getState());
    } else {
      // REPL mode: simple inline output
      const state = this.dashboard.getState();
      const pct = state.progress.total > 0
        ? Math.round((state.progress.current / state.progress.total) * 100)
        : 0;
      this.write(`[${state.stage}] ${pct}% | ${state.cost.tokens} tokens`);
    }
  }
}
