import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import type { ToolHandler, ToolResult } from './types.js';

export const readTool: ToolHandler = {
  name: 'read',
  description: 'Read a file and return its contents with line numbers',
  inputSchema: {
    type: 'object',
    properties: {
      file_path: { type: 'string', description: 'Absolute path to the file' },
      offset: { type: 'number', description: 'Line number to start reading from (0-based)' },
      limit: { type: 'number', description: 'Number of lines to read' },
    },
    required: ['file_path'],
  },
  async execute(input: Record<string, unknown>, _projectRoot: string): Promise<ToolResult> {
    const filePath = input.file_path as string;
    const offset = (input.offset as number) ?? 0;
    const limit = input.limit as number | undefined;
    if (!existsSync(filePath)) {
      return { success: false, output: '', error: `File not found: ${filePath}` };
    }
    try {
      const content = await readFile(filePath, 'utf-8');
      const lines = content.split('\n');
      const start = offset;
      const end = limit !== undefined ? start + limit : lines.length;
      const sliced = lines.slice(start, end);
      const numbered = sliced.map((line, i) => `${start + i + 1}\t${line}`).join('\n');
      return { success: true, output: numbered };
    } catch (err) {
      return { success: false, output: '', error: `Failed to read ${filePath}: ${(err as Error).message}` };
    }
  },
};
