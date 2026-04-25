import type { PipelineEvent } from '../agents/events.js';

export interface DashboardState {
  feature: string;
  stage: string;
  progress: { current: number; total: number };
  agents: { id: string; status: string; description: string }[];
  logs: string[];
  cost: { tokens: number; cents: number };
}

const MAX_LOGS = 10;
const COST_PER_TOKEN = 0.003 / 1000; // rough estimate: $3/1M tokens in cents

// ANSI codes
const CLEAR = '\x1b[2J';
const HOME = '\x1b[H';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';
const CYAN = '\x1b[36m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';

// Box drawing
const TL = '┌';
const TR = '┐';
const BL = '└';
const BR = '┘';
const H = '─';
const V = '│';

function box(title: string, content: string[], width: number): string[] {
  const inner = width - 4;
  const lines: string[] = [];
  const titleStr = ` ${title} `;
  const headerPad = inner - titleStr.length;
  lines.push(`${TL}${H}${BOLD}${CYAN}${titleStr}${RESET}${H.repeat(Math.max(0, headerPad))}${H}${TR}`);

  for (const line of content) {
    const stripped = stripAnsi(line);
    const pad = Math.max(0, inner - stripped.length);
    lines.push(`${V} ${line}${' '.repeat(pad)} ${V}`);
  }

  lines.push(`${BL}${H.repeat(width - 2)}${BR}`);
  return lines;
}

function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

function progressBar(current: number, total: number, width: number = 30): string {
  if (total === 0) return `[${'░'.repeat(width)}] 0%`;
  const pct = Math.round((current / total) * 100);
  const filled = Math.round((current / total) * width);
  const empty = width - filled;
  return `[${GREEN}${'█'.repeat(filled)}${RESET}${'░'.repeat(empty)}] ${pct}%`;
}

function statusIcon(status: string): string {
  switch (status) {
    case 'running': return `${YELLOW}●${RESET}`;
    case 'done': return `${GREEN}✓${RESET}`;
    case 'failed': return `${RED}✗${RESET}`;
    default: return `${DIM}○${RESET}`;
  }
}

export class TerminalDashboard {
  private state: DashboardState;
  private write: (text: string) => void;

  constructor(write?: (text: string) => void) {
    this.write = write || ((text) => process.stdout.write(text));
    this.state = {
      feature: '',
      stage: 'IDLE',
      progress: { current: 0, total: 0 },
      agents: [],
      logs: [],
      cost: { tokens: 0, cents: 0 },
    };
  }

  render(state: DashboardState): void {
    const W = 60;
    const lines: string[] = [];

    lines.push(`${CLEAR}${HOME}`);

    // Feature panel
    lines.push(...box('Feature', [
      `${BOLD}${state.feature}${RESET}`,
      `Stage: ${CYAN}${state.stage}${RESET}`,
    ], W));

    lines.push('');

    // Progress panel
    lines.push(...box('Progress', [
      progressBar(state.progress.current, state.progress.total),
      `${DIM}${state.progress.current}/${state.progress.total} waves${RESET}`,
    ], W));

    lines.push('');

    // Agents panel
    const agentLines = state.agents.map(
      (a) => `${statusIcon(a.status)} ${a.id}: ${a.description}`,
    );
    if (agentLines.length === 0) agentLines.push(`${DIM}No agents active${RESET}`);
    lines.push(...box('Agents', agentLines, W));

    lines.push('');

    // Logs panel
    const logLines = state.logs.length > 0
      ? state.logs.slice(-5).map((l) => `${DIM}${l}${RESET}`)
      : [`${DIM}No logs yet${RESET}`];
    lines.push(...box('Logs', logLines, W));

    lines.push('');

    // Cost panel
    const dollars = (state.cost.cents / 100).toFixed(2);
    lines.push(...box('Cost', [
      `Tokens: ${state.cost.tokens}  |  Cost: $${dollars}`,
    ], W));

    this.write(lines.join('\n'));
  }

  update(event: PipelineEvent): void {
    switch (event.type) {
      case 'stage_start':
        this.state.stage = event.stage;
        break;

      case 'stage_complete':
        this.state.stage = event.stage;
        break;

      case 'wave_start':
        this.state.progress.total = event.totalWaves;
        break;

      case 'wave_complete':
        this.state.progress.current = event.wave;
        break;

      case 'task_start':
        this.state.agents.push({
          id: event.taskId,
          status: 'running',
          description: event.description,
        });
        break;

      case 'task_complete': {
        const agent = this.state.agents.find((a) => a.id === event.taskId);
        if (agent) {
          agent.status = event.success ? 'done' : 'failed';
        }
        break;
      }

      case 'tool_call':
        this.addLog(`-> ${event.tool}`);
        break;

      case 'ai_response':
        this.state.cost.tokens += event.tokens;
        this.state.cost.cents = Math.round(this.state.cost.tokens * COST_PER_TOKEN * 100);
        break;

      case 'error':
        this.addLog(`ERROR: ${event.message}`);
        break;
    }
  }

  getState(): DashboardState {
    return { ...this.state, agents: [...this.state.agents], logs: [...this.state.logs] };
  }

  private addLog(message: string): void {
    this.state.logs.push(message);
    while (this.state.logs.length > MAX_LOGS) {
      this.state.logs.shift();
    }
  }
}
