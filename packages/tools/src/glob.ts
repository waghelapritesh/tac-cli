import fg from 'fast-glob';
import type { ToolHandler, ToolResult } from './types.js';

export const globTool: ToolHandler = {
  name: 'glob',
  description: 'Find files matching a glob pattern',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: { type: 'string', description: 'Glob pattern (e.g. "**/*.ts")' },
      path: { type: 'string', description: 'Directory to search in' },
    },
    required: ['pattern'],
  },
  async execute(input: Record<string, unknown>, projectRoot: string): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const searchPath = (input.path as string) ?? projectRoot;
    try {
      const files = await fg(pattern, { cwd: searchPath, ignore: ['node_modules/**', 'dist/**', '.git/**'], dot: false });
      if (files.length === 0) return { success: true, output: 'No files matched.' };
      return { success: true, output: files.sort().join('\n') };
    } catch (err) {
      return { success: false, output: '', error: `Glob failed: ${(err as Error).message}` };
    }
  },
};
