import { describe, it, expect } from 'vitest';
import { ToolRegistry } from '../../src/tools/registry.js';
import type { Tool, ToolResult } from '../../src/tools/types.js';

function makeTool(name: string): Tool {
  return {
    name,
    description: `${name} tool`,
    parameters: {
      path: { type: 'string', description: 'file path', required: true },
      flag: { type: 'boolean', description: 'a flag', required: false },
    },
    execute: async () => ({ success: true, output: 'ok' }),
  };
}

describe('ToolRegistry', () => {
  it('should register and get a tool', () => {
    const registry = new ToolRegistry();
    const tool = makeTool('read');
    registry.register(tool);
    expect(registry.get('read')).toBe(tool);
  });

  it('should return undefined for unknown tool', () => {
    const registry = new ToolRegistry();
    expect(registry.get('nope')).toBeUndefined();
  });

  it('should list all registered tools', () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('read'));
    registry.register(makeTool('write'));
    registry.register(makeTool('edit'));
    expect(registry.list()).toHaveLength(3);
    expect(registry.list().map(t => t.name)).toEqual(['read', 'write', 'edit']);
  });

  it('should convert to AI-provider tool format', () => {
    const registry = new ToolRegistry();
    registry.register(makeTool('read'));
    const aiTools = registry.toAITools();
    expect(aiTools).toHaveLength(1);
    expect(aiTools[0].name).toBe('read');
    expect(aiTools[0].parameters.type).toBe('object');
    expect(aiTools[0].parameters.properties.path.type).toBe('string');
    expect(aiTools[0].parameters.required).toEqual(['path']);
  });
});
