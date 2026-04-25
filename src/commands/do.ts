import { runStats } from './stats.js';
import { runLearn } from './learn.js';

interface DoAction {
  name: string;
  description: string;
  handler?: (args: string[], stateDir: string) => Promise<string>;
}

const ACTIONS: DoAction[] = [
  { name: 'stats', description: 'Show cost and usage dashboard', handler: async (_args, stateDir) => runStats(stateDir) },
  { name: 'learn', description: 'Manage learnings (list, add, remove)', handler: async (args, stateDir) => runLearn(args, stateDir) },
  { name: 'debug', description: 'Systematic debugging with persistent state' },
  { name: 'spike', description: 'Spike an idea through experiential exploration' },
  { name: 'sketch', description: 'Sketch UI/design ideas with throwaway mockups' },
  { name: 'roadmap', description: 'View and manage project roadmap' },
  { name: 'todo', description: 'Capture and manage todo items' },
  { name: 'undo', description: 'Safe git revert for recent changes' },
  { name: 'health', description: 'Check project and pipeline health' },
  { name: 'forensics', description: 'Post-mortem investigation for failures' },
  { name: 'test-ui', description: 'Run UI tests and visual regression' },
  { name: 'review', description: 'Request code review on current changes' },
  { name: 'worktree', description: 'Manage isolated git worktrees' },
];

export function getActionList(): string {
  const lines = ['TAC Do — Available Actions', ''];
  for (const action of ACTIONS) {
    const status = action.handler ? '' : ' (coming soon)';
    lines.push(`  ${action.name.padEnd(12)} ${action.description}${status}`);
  }
  lines.push('');
  lines.push('Usage: tac do <action> [args...]');
  return lines.join('\n');
}

export async function runDo(args: string[], stateDir: string = '.tac'): Promise<string> {
  if (args.length === 0) {
    return getActionList();
  }

  const actionName = args[0];
  const actionArgs = args.slice(1);
  const action = ACTIONS.find(a => a.name === actionName);

  if (!action) {
    return `Unknown action: ${actionName}\n\n${getActionList()}`;
  }

  if (!action.handler) {
    return `"${actionName}" is coming soon. Use TAC v5 skills for now.`;
  }

  return action.handler(actionArgs, stateDir);
}
