import { describe, it, expect, vi } from 'vitest';
import { ToolExecutor } from '../../src/tools/executor.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import type { Tool } from '../../src/tools/types.js';
import type { ToolCall } from '../../src/providers/types.js';

function makeTool(name: string, output: string = 'ok'): Tool {
  return {
    name,
    description: `${name} tool`,
    parameters: {},
    execute: vi.fn(async () => ({ success: true, output })),
  };
}

describe('ToolExecutor', () => {
  it('should auto-approve read-only tools', async () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('Read'));
    const permFn = vi.fn(async () => true);
    const executor = new ToolExecutor(registry, permFn);

    const calls: ToolCall[] = [{ id: '1', name: 'Read', arguments: { file_path: '/tmp/x' } }];
    const results = await executor.executeToolCalls(calls);

    expect(results[0].result.success).toBe(true);
    expect(permFn).not.toHaveBeenCalled(); // Auto-approved, no prompt
  });

  it('should prompt for write tools', async () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('Write'));
    const permFn = vi.fn(async () => true);
    const executor = new ToolExecutor(registry, permFn);

    const calls: ToolCall[] = [{ id: '1', name: 'Write', arguments: { file_path: '/tmp/x', content: 'hi' } }];
    const results = await executor.executeToolCalls(calls);

    expect(results[0].result.success).toBe(true);
    expect(permFn).toHaveBeenCalledOnce();
  });

  it('should deny when permission rejected', async () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('Bash'));
    const permFn = vi.fn(async () => false);
    const executor = new ToolExecutor(registry, permFn);

    const calls: ToolCall[] = [{ id: '1', name: 'Bash', arguments: { command: 'rm -rf /' } }];
    const results = await executor.executeToolCalls(calls);

    expect(results[0].result.success).toBe(false);
    expect(results[0].result.error).toContain('denied');
  });

  it('should handle unknown tools', async () => {
    const registry = new ToolRegistry();
    const permFn = vi.fn(async () => true);
    const executor = new ToolExecutor(registry, permFn);

    const calls: ToolCall[] = [{ id: '1', name: 'Unknown', arguments: {} }];
    const results = await executor.executeToolCalls(calls);

    expect(results[0].result.success).toBe(false);
    expect(results[0].result.error).toContain('Unknown tool');
  });

  it('should auto-approve Git read subcommands', async () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('Git'));
    const permFn = vi.fn(async () => true);
    const executor = new ToolExecutor(registry, permFn);

    const calls: ToolCall[] = [{ id: '1', name: 'Git', arguments: { subcommand: 'status' } }];
    await executor.executeToolCalls(calls);
    expect(permFn).not.toHaveBeenCalled();
  });

  it('should prompt for Git write subcommands', async () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('Git'));
    const permFn = vi.fn(async () => true);
    const executor = new ToolExecutor(registry, permFn);

    const calls: ToolCall[] = [{ id: '1', name: 'Git', arguments: { subcommand: 'commit' } }];
    await executor.executeToolCalls(calls);
    expect(permFn).toHaveBeenCalledOnce();
  });
});
