import { exec } from 'child_process';
import type { Tool, ToolResult } from './types.js';

export class BashTool implements Tool {
  name = 'Bash';
  description = 'Execute a shell command and return stdout/stderr';
  parameters = {
    command: { type: 'string', description: 'The shell command to execute', required: true },
    timeout: { type: 'number', description: 'Timeout in milliseconds (default 120000)', required: false },
    cwd: { type: 'string', description: 'Working directory for the command', required: false },
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const command = params.command as string;
    const timeout = (params.timeout as number) ?? 120000;
    const cwd = (params.cwd as string) ?? process.cwd();

    return new Promise(resolve => {
      exec(command, { timeout, cwd, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
        if (error) {
          // Timeout or other exec error
          if (error.killed) {
            resolve({
              success: false,
              output: stdout || '',
              error: `Command timed out after ${timeout}ms`,
            });
          } else {
            resolve({
              success: false,
              output: stdout || '',
              error: stderr || error.message,
            });
          }
          return;
        }
        resolve({
          success: true,
          output: stdout + (stderr ? `\n${stderr}` : ''),
        });
      });
    });
  }
}
