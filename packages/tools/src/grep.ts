import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { ToolHandler, ToolResult } from './types.js';

const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', '.tac', 'coverage']);

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) results.push(...walkFiles(join(dir, entry.name)));
    } else {
      results.push(join(dir, entry.name));
    }
  }
  return results;
}

export const grepTool: ToolHandler = {
  name: 'grep',
  description: 'Search file contents for a regex pattern',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: { type: 'string', description: 'Regex pattern to search for' },
      path: { type: 'string', description: 'Directory or file to search' },
    },
    required: ['pattern'],
  },
  async execute(input: Record<string, unknown>, projectRoot: string): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const searchPath = (input.path as string) ?? projectRoot;
    let regex: RegExp;
    try { regex = new RegExp(pattern); } catch { return { success: false, output: '', error: `Invalid regex: ${pattern}` }; }
    try {
      const files = statSync(searchPath).isDirectory() ? walkFiles(searchPath) : [searchPath];
      const matches: string[] = [];
      for (const file of files) {
        try {
          const content = readFileSync(file, 'utf-8');
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            if (regex.test(lines[i])) matches.push(`${relative(searchPath, file)}:${i + 1}: ${lines[i]}`);
          }
        } catch { /* skip binary */ }
      }
      if (matches.length === 0) return { success: true, output: 'No matches found.' };
      return { success: true, output: matches.slice(0, 200).join('\n') };
    } catch (err) {
      return { success: false, output: '', error: `Grep failed: ${(err as Error).message}` };
    }
  },
};
