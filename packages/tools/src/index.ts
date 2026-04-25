export * from './types.js';
export { readTool } from './read.js';
export { editTool } from './edit.js';
export { writeTool } from './write.js';
export { globTool } from './glob.js';
export { grepTool } from './grep.js';
export { bashTool } from './bash.js';
export { gitTool } from './git.js';

import type { ToolHandler } from './types.js';
import { readTool } from './read.js';
import { editTool } from './edit.js';
import { writeTool } from './write.js';
import { globTool } from './glob.js';
import { grepTool } from './grep.js';
import { bashTool } from './bash.js';
import { gitTool } from './git.js';

const ALL_TOOLS: ToolHandler[] = [readTool, editTool, writeTool, globTool, grepTool, bashTool, gitTool];

export function getTools(names?: string[]): ToolHandler[] {
  if (!names) return ALL_TOOLS;
  return ALL_TOOLS.filter(t => names.includes(t.name));
}

export function getToolDefinitions(names?: string[]) {
  return getTools(names).map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
}
