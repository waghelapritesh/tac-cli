import fs from 'fs';
import type { Tool, ToolResult } from './types.js';

export class EditTool implements Tool {
  name = 'Edit';
  description = 'Replace old_string with new_string in a file';
  parameters = {
    file_path: { type: 'string', description: 'Absolute path to the file', required: true },
    old_string: { type: 'string', description: 'The text to find and replace', required: true },
    new_string: { type: 'string', description: 'The replacement text', required: true },
    replace_all: { type: 'boolean', description: 'Replace all occurrences (default false)', required: false },
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const filePath = params.file_path as string;
    const oldString = params.old_string as string;
    const newString = params.new_string as string;
    const replaceAll = (params.replace_all as boolean) ?? false;

    try {
      if (!fs.existsSync(filePath)) {
        return { success: false, output: '', error: `File not found: ${filePath}` };
      }

      let content = fs.readFileSync(filePath, 'utf-8');

      if (!content.includes(oldString)) {
        return { success: false, output: '', error: `old_string not found in file` };
      }

      if (!replaceAll) {
        // Check uniqueness
        const firstIdx = content.indexOf(oldString);
        const secondIdx = content.indexOf(oldString, firstIdx + 1);
        if (secondIdx !== -1) {
          return {
            success: false,
            output: '',
            error: `old_string is not unique in file (found multiple occurrences). Use replace_all or provide more context.`,
          };
        }
        content = content.replace(oldString, newString);
      } else {
        content = content.split(oldString).join(newString);
      }

      fs.writeFileSync(filePath, content, 'utf-8');
      return { success: true, output: `Edit applied to ${filePath}` };
    } catch (err: any) {
      return { success: false, output: '', error: err.message };
    }
  }
}
