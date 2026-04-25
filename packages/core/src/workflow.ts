import matter from 'gray-matter';
import type { WorkflowConfig } from './types.js';

export function parseWorkflow(markdownContent: string): WorkflowConfig {
  const { data, content } = matter(markdownContent);
  return {
    stage: data.stage ?? 'unknown',
    description: data.description ?? '',
    tools: data.tools ?? [],
    maxTurns: data.maxTurns ?? 20,
    output: data.output ?? '',
    next: data.next,
    systemPrompt: content.trim(),
  };
}

export function renderWorkflow(config: WorkflowConfig, variables: Record<string, string>): WorkflowConfig {
  let prompt = config.systemPrompt;
  let output = config.output;
  for (const [key, value] of Object.entries(variables)) {
    const pattern = `{{${key}}}`;
    prompt = prompt.split(pattern).join(value);
    output = output.split(pattern).join(value);
  }
  return { ...config, systemPrompt: prompt, output };
}
