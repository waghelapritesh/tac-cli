import { BashTool } from './bash.js';
import type { Tool, ToolResult } from './types.js';

export class GitTool implements Tool {
  name = 'Git';
  description = 'Execute git operations (status, diff, log, add, commit, branch, checkout)';
  parameters = {
    subcommand: {
      type: 'string',
      description: 'Git subcommand: status, diff, log, add, commit, branch, checkout',
      required: true,
    },
    args: { type: 'string', description: 'Additional arguments for the git command', required: false },
    cwd: { type: 'string', description: 'Working directory (defaults to cwd)', required: false },
  };

  private bash = new BashTool();

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const subcommand = params.subcommand as string;
    const args = (params.args as string) ?? '';
    const cwd = (params.cwd as string) ?? process.cwd();

    const allowed = ['status', 'diff', 'log', 'add', 'commit', 'branch', 'checkout', 'show', 'rev-parse'];
    if (!allowed.includes(subcommand)) {
      return {
        success: false,
        output: '',
        error: `Git subcommand "${subcommand}" is not allowed. Allowed: ${allowed.join(', ')}`,
      };
    }

    const command = `git ${subcommand} ${args}`.trim();
    return this.bash.execute({ command, cwd });
  }
}
