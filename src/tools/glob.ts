import fg from 'fast-glob';
import type { Tool, ToolResult } from './types.js';

export class GlobTool implements Tool {
  name = 'Glob';
  description = 'Find files matching a glob pattern';
  parameters = {
    pattern: { type: 'string', description: 'Glob pattern (e.g., "**/*.ts")', required: true },
    path: { type: 'string', description: 'Directory to search in', required: false },
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const pattern = params.pattern as string;
    const searchPath = (params.path as string) ?? process.cwd();

    try {
      const files = await fg(pattern, {
        cwd: searchPath,
        absolute: true,
        onlyFiles: true,
        dot: false,
        ignore: ['**/node_modules/**', '**/.git/**'],
      });

      files.sort();

      if (files.length === 0) {
        return { success: true, output: 'No files matched the pattern.' };
      }

      return { success: true, output: files.join('\n') };
    } catch (err: any) {
      return { success: false, output: '', error: err.message };
    }
  }
}
