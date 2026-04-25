import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ToolHandler, ToolResult } from './types.js';

export const writeTool: ToolHandler = {
  name: 'write',
  description: 'Write content to a file. Creates parent directories if needed.',
  inputSchema: {
    type: 'object',
    properties: {
      file_path: { type: 'string', description: 'Absolute path to the file' },
      content: { type: 'string', description: 'Content to write' },
    },
    required: ['file_path', 'content'],
  },
  async execute(input: Record<string, unknown>, _projectRoot: string): Promise<ToolResult> {
    const filePath = input.file_path as string;
    const content = input.content as string;
    try {
      mkdirSync(dirname(filePath), { recursive: true });
      writeFileSync(filePath, content, 'utf-8');
      return { success: true, output: `Wrote ${content.length} bytes to ${filePath}` };
    } catch (err) {
      return { success: false, output: '', error: `Failed to write ${filePath}: ${(err as Error).message}` };
    }
  },
};
