import { spawn } from 'node:child_process';
import type { ToolHandler, ToolResult } from './types.js';

const DEFAULT_TIMEOUT = 120_000;
const MAX_TIMEOUT = 600_000;

export const bashTool: ToolHandler = {
  name: 'bash',
  description: 'Execute a shell command with timeout',
  inputSchema: {
    type: 'object',
    properties: {
      command: { type: 'string', description: 'Shell command to execute' },
      timeout: { type: 'number', description: 'Timeout in milliseconds (default 120000, max 600000)' },
    },
    required: ['command'],
  },
  async execute(input: Record<string, unknown>, projectRoot: string): Promise<ToolResult> {
    const command = input.command as string;
    const timeout = Math.min((input.timeout as number) ?? DEFAULT_TIMEOUT, MAX_TIMEOUT);
    return new Promise((resolve) => {
      // Use shell:true for cross-platform compatibility (handles quoted args on Windows)
      const proc = spawn(command, [], { shell: true, cwd: projectRoot, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } });
      let stdout = '', stderr = '', settled = false;
      const settle = (result: ToolResult) => { if (!settled) { settled = true; resolve(result); } };
      proc.stdout.on('data', (data: Buffer) => { stdout += data.toString(); });
      proc.stderr.on('data', (data: Buffer) => { stderr += data.toString(); });
      proc.on('close', (code, signal) => {
        // code===null means killed by signal (e.g. timeout SIGTERM)
        if (code === 0) settle({ success: true, output: stdout });
        else if (signal) settle({ success: false, output: stdout, error: `Command timed out after ${timeout}ms` });
        else settle({ success: false, output: stdout, error: stderr || `Exit code ${code}` });
      });
      proc.on('error', (err) => {
        settle({ success: false, output: stdout, error: err.message });
      });
      const timer = setTimeout(() => {
        try { proc.kill('SIGTERM'); } catch { /* ignore */ }
        // Give the process 200ms to close after SIGTERM before force-settling
        setTimeout(() => settle({ success: false, output: stdout, error: `Command timed out after ${timeout}ms` }), 200);
      }, timeout);
      // Unref timer so it doesn't keep the event loop alive
      if (timer.unref) timer.unref();
    });
  },
};
