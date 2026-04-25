import { simpleGit } from 'simple-git';
import type { ToolHandler, ToolResult } from './types.js';

export const gitTool: ToolHandler = {
  name: 'git',
  description: 'Run git commands (status, log, diff, branch)',
  inputSchema: {
    type: 'object',
    properties: {
      command: { type: 'string', description: 'Git subcommand and args (e.g. "status", "log --oneline -10")' },
    },
    required: ['command'],
  },
  async execute(input: Record<string, unknown>, projectRoot: string): Promise<ToolResult> {
    const command = input.command as string;
    const git = simpleGit(projectRoot);
    try {
      const result = await git.raw(command.split(/\s+/));
      return { success: true, output: result };
    } catch (err) {
      return { success: false, output: '', error: `Git error: ${(err as Error).message}` };
    }
  },
};
