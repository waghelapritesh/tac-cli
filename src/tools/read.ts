import fs from 'fs';
import path from 'path';
import type { Tool, ToolResult } from './types.js';

export class ReadTool implements Tool {
  name = 'Read';
  description = 'Read file contents with optional offset and limit';
  parameters = {
    file_path: { type: 'string', description: 'Absolute path to the file', required: true },
    offset: { type: 'number', description: 'Line number to start reading from (0-based)', required: false },
    limit: { type: 'number', description: 'Number of lines to read', required: false },
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const filePath = params.file_path as string;
    const offset = (params.offset as number) ?? 0;
    const limit = (params.limit as number) ?? undefined;

    try {
      if (!fs.existsSync(filePath)) {
        return { success: false, output: '', error: `File not found: ${filePath}` };
      }

      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        return { success: false, output: '', error: `Path is a directory: ${filePath}` };
      }

      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n');

      const startLine = Math.min(offset, lines.length);
      const endLine = limit !== undefined ? Math.min(startLine + limit, lines.length) : lines.length;
      const selectedLines = lines.slice(startLine, endLine);

      // Format with line numbers (1-based)
      const numbered = selectedLines.map((line, i) => `${startLine + i + 1}\t${line}`).join('\n');

      return { success: true, output: numbered };
    } catch (err: any) {
      return { success: false, output: '', error: err.message };
    }
  }
}
