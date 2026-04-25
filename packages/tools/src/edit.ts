import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { ToolHandler, ToolResult } from './types.js';

export const editTool: ToolHandler = {
  name: 'edit',
  description: 'Replace exact string in a file. Fails if old_string not found (anti-hallucination).',
  inputSchema: {
    type: 'object',
    properties: {
      file_path: { type: 'string', description: 'Absolute path to the file' },
      old_string: { type: 'string', description: 'Exact text to find' },
      new_string: { type: 'string', description: 'Replacement text' },
      replace_all: { type: 'boolean', description: 'Replace all occurrences (default false)' },
    },
    required: ['file_path', 'old_string', 'new_string'],
  },
  async execute(input: Record<string, unknown>, _projectRoot: string): Promise<ToolResult> {
    const filePath = input.file_path as string;
    const oldString = input.old_string as string;
    const newString = input.new_string as string;
    const replaceAll = (input.replace_all as boolean) ?? false;
    if (!existsSync(filePath)) return { success: false, output: '', error: `File not found: ${filePath}` };
    const content = readFileSync(filePath, 'utf-8');
    if (!content.includes(oldString)) return { success: false, output: '', error: `old_string not found in file: "${oldString.slice(0, 80)}"` };
    const occurrences = content.split(oldString).length - 1;
    if (occurrences > 1 && !replaceAll) return { success: false, output: '', error: `old_string found ${occurrences} times (multiple matches). Use replace_all or provide more context.` };
    const updated = replaceAll ? content.split(oldString).join(newString) : content.replace(oldString, newString);
    writeFileSync(filePath, updated, 'utf-8');
    return { success: true, output: `Replaced ${replaceAll ? occurrences : 1} occurrence(s) in ${filePath}` };
  },
};
