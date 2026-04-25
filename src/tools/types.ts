export interface ParameterDef {
  type: string;
  description: string;
  required: boolean;
}

export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
}

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, ParameterDef>;
  execute(params: Record<string, any>): Promise<ToolResult>;
}
