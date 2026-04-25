import fs from 'fs';
import path from 'path';
import type { Tool, ToolResult } from './types.js';

export class WriteTool implements Tool {
  name = 'Write';
  description = 'Write content to a file, creating parent directories if needed';
  parameters = {
    file_path: { type: 'string', description: 'Absolute path to the file', required: true },
    content: { type: 'string', description: 'Content to write', required: true },
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const filePath = params.file_path as string;
    const content = params.content as string;

    try {
      const dir = path.dirname(filePath);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(filePath, content, 'utf-8');
      return { success: true, output: `Written ${content.length} bytes to ${filePath}` };
    } catch (err: any) {
      return { success: false, output: '', error: err.message };
    }
  }
}
