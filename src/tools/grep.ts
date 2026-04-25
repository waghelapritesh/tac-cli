import fs from 'fs';
import path from 'path';
import fg from 'fast-glob';
import type { Tool, ToolResult } from './types.js';

export class GrepTool implements Tool {
  name = 'Grep';
  description = 'Search file contents for a regex pattern';
  parameters = {
    pattern: { type: 'string', description: 'Regex pattern to search for', required: true },
    path: { type: 'string', description: 'File or directory to search in', required: false },
    glob: { type: 'string', description: 'Glob pattern to filter files (e.g., "*.ts")', required: false },
    output_mode: {
      type: 'string',
      description: 'Output mode: files_with_matches, content, or count',
      required: false,
    },
    case_insensitive: { type: 'boolean', description: 'Case insensitive search', required: false },
    context: { type: 'number', description: 'Number of context lines before and after', required: false },
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const pattern = params.pattern as string;
    const searchPath = (params.path as string) ?? process.cwd();
    const globPattern = (params.glob as string) ?? '**/*';
    const outputMode = (params.output_mode as string) ?? 'files_with_matches';
    const caseInsensitive = (params.case_insensitive as boolean) ?? false;
    const contextLines = (params.context as number) ?? 0;

    try {
      const flags = caseInsensitive ? 'gi' : 'g';
      const regex = new RegExp(pattern, flags);

      // Get files to search
      let files: string[];
      const stat = fs.existsSync(searchPath) ? fs.statSync(searchPath) : null;

      if (stat?.isFile()) {
        files = [searchPath];
      } else {
        files = await fg(globPattern, {
          cwd: searchPath,
          absolute: true,
          onlyFiles: true,
          dot: false,
          ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**'],
        });
      }

      const results: string[] = [];
      let totalCount = 0;

      for (const file of files) {
        let content: string;
        try {
          content = fs.readFileSync(file, 'utf-8');
        } catch {
          continue; // Skip binary/unreadable files
        }

        const lines = content.split('\n');
        const matchingLineNums: number[] = [];

        for (let i = 0; i < lines.length; i++) {
          if (regex.test(lines[i])) {
            matchingLineNums.push(i);
            regex.lastIndex = 0; // Reset for 'g' flag
          }
        }

        if (matchingLineNums.length === 0) continue;
        totalCount += matchingLineNums.length;

        if (outputMode === 'files_with_matches') {
          results.push(file);
        } else if (outputMode === 'count') {
          results.push(`${file}:${matchingLineNums.length}`);
        } else if (outputMode === 'content') {
          for (const lineNum of matchingLineNums) {
            const start = Math.max(0, lineNum - contextLines);
            const end = Math.min(lines.length - 1, lineNum + contextLines);
            for (let i = start; i <= end; i++) {
              const prefix = i === lineNum ? '>' : ' ';
              results.push(`${file}:${i + 1}:${prefix} ${lines[i]}`);
            }
            if (contextLines > 0) results.push('--');
          }
        }
      }

      if (results.length === 0) {
        return { success: true, output: 'No matches found.' };
      }

      return { success: true, output: results.join('\n') };
    } catch (err: any) {
      return { success: false, output: '', error: err.message };
    }
  }
}
