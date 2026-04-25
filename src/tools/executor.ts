import type { ToolCall } from '../providers/types.js';
import type { ToolResult } from './types.js';
import { ToolRegistry } from './registry.js';

export type PermissionCallback = (toolName: string, params: Record<string, any>) => Promise<boolean>;

// Tools that are safe to auto-approve (read-only operations)
const AUTO_APPROVE_TOOLS = new Set(['Read', 'Glob', 'Grep']);
const AUTO_APPROVE_GIT_SUBCOMMANDS = new Set(['status', 'log', 'diff', 'branch', 'show', 'rev-parse']);

export interface ExecutionResult {
  toolCallId: string;
  toolName: string;
  result: ToolResult;
}

export class ToolExecutor {
  private registry: ToolRegistry;
  private permissionCallback: PermissionCallback;

  constructor(registry: ToolRegistry, permissionCallback: PermissionCallback) {
    this.registry = registry;
    this.permissionCallback = permissionCallback;
  }

  async executeToolCalls(toolCalls: ToolCall[]): Promise<ExecutionResult[]> {
    const results: ExecutionResult[] = [];

    for (const call of toolCalls) {
      const tool = this.registry.get(call.name);
      if (!tool) {
        results.push({
          toolCallId: call.id,
          toolName: call.name,
          result: { success: false, output: '', error: `Unknown tool: ${call.name}` },
        });
        continue;
      }

      // Check permissions
      const autoApproved = this.isAutoApproved(call.name, call.arguments);
      if (!autoApproved) {
        const approved = await this.permissionCallback(call.name, call.arguments);
        if (!approved) {
          results.push({
            toolCallId: call.id,
            toolName: call.name,
            result: { success: false, output: '', error: 'Permission denied by user' },
          });
          continue;
        }
      }

      const result = await tool.execute(call.arguments);
      results.push({ toolCallId: call.id, toolName: call.name, result });
    }

    return results;
  }

  private isAutoApproved(toolName: string, params: Record<string, any>): boolean {
    if (AUTO_APPROVE_TOOLS.has(toolName)) return true;

    if (toolName === 'Git') {
      const sub = params.subcommand as string;
      return AUTO_APPROVE_GIT_SUBCOMMANDS.has(sub);
    }

    return false;
  }
}
