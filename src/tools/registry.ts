import type { Tool } from './types.js';

export class ToolRegistry {
  private tools = new Map<string, Tool>();

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  list(): Tool[] {
    return Array.from(this.tools.values());
  }

  /**
   * Convert all registered tools to the AI-provider tool format
   * used in AIRequest.tools
   */
  toAITools(): Array<{ name: string; description: string; parameters: Record<string, any> }> {
    return this.list().map(tool => ({
      name: tool.name,
      description: tool.description,
      parameters: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(tool.parameters).map(([key, def]) => [
            key,
            { type: def.type, description: def.description },
          ])
        ),
        required: Object.entries(tool.parameters)
          .filter(([_, def]) => def.required)
          .map(([key]) => key),
      },
    }));
  }
}
