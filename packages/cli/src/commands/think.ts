import * as p from '@clack/prompts';
import { StateManager, PipelineEngine, parseWorkflow, renderWorkflow, findUpDir } from '@tac/core';
import { AnthropicProvider } from '@tac/providers';
import { getTools, getToolDefinitions } from '@tac/tools';
import { AuthManager } from '../auth.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Run a conversation loop: AI talks, user responds, tools execute */
async function runConversationLoop(
  provider: AnthropicProvider,
  messages: Array<{ role: string; content: string }>,
  tools: ReturnType<typeof getTools>,
  toolDefs: ReturnType<typeof getToolDefinitions>,
  projectRoot: string,
  maxTurns: number,
  stageName: string,
): Promise<string> {
  let turns = 0;
  let log = '';

  while (turns < maxTurns) {
    turns++;
    const spinner = p.spinner();
    spinner.start(`${stageName}...`);

    let fullResponse = '';
    const pendingToolCalls: Array<{ name: string; input: Record<string, unknown>; id: string }> = [];

    for await (const chunk of provider.chat(messages, { tools: toolDefs })) {
      if (chunk.type === 'text' && chunk.text) fullResponse += chunk.text;
      else if (chunk.type === 'tool_use' && chunk.toolName && chunk.toolInput) {
        pendingToolCalls.push({ name: chunk.toolName, input: chunk.toolInput, id: chunk.toolUseId ?? '' });
      }
    }
    spinner.stop('');

    if (pendingToolCalls.length > 0) {
      messages.push({ role: 'assistant', content: fullResponse || '[Using tools]' });
      for (const call of pendingToolCalls) {
        const tool = tools.find((t) => t.name === call.name);
        if (tool) {
          p.log.info(`Using ${call.name}...`);
          const result = await tool.execute(call.input, projectRoot);
          messages.push({ role: 'user', content: `[Tool: ${call.name}] ${result.output || result.error}` });
        }
      }
      continue;
    }

    if (fullResponse) {
      console.log('\n' + fullResponse + '\n');
      log += `**TAC:** ${fullResponse}\n\n`;
      messages.push({ role: 'assistant', content: fullResponse });
    }

    const userInput = await p.text({
      message: `Your response (type "done" to finish ${stageName})`,
      placeholder: 'Answer or ask a follow-up...',
    });
    if (p.isCancel(userInput)) { p.cancel('Session cancelled. Run tac go to resume.'); process.exit(0); }

    const input = userInput as string;
    log += `**User:** ${input}\n\n`;
    if (input.toLowerCase() === 'done') break;
    messages.push({ role: 'user', content: input });
  }
  return log;
}

export async function thinkCommand(idea: string): Promise<void> {
  const projectRoot = process.cwd();
  const state = new StateManager(projectRoot);
  const auth = new AuthManager();

  if (!state.isInitialized()) { p.log.error('Project not initialized. Run: tac init'); process.exit(1); }
  const project = state.loadProject();
  if (!project) { p.log.error('No project config found. Run: tac init'); process.exit(1); }

  const apiKey = auth.getKey('anthropic') ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) { p.log.error('No API key found. Run: tac login'); process.exit(1); }

  p.intro(`TAC · ${project.stack} · think`);

  const featureId = `f-${Date.now()}-${idea.slice(0, 30).replace(/\s+/g, '-').toLowerCase()}`;
  state.createFeature(featureId);

  // Load workflows — findUpDir walks up from dist/ to find workflows/
  const workflowsDir = findUpDir('workflows', dirname(fileURLToPath(import.meta.url)));
  const askContent = readFileSync(join(workflowsDir, 'ask.md'), 'utf-8');
  const workflow = parseWorkflow(askContent);
  const rendered = renderWorkflow(workflow, {
    feature_description: idea,
    stack_profile: JSON.stringify(project.stackProfile, null, 2),
    feature: featureId,
  });

  const provider = new AnthropicProvider(apiKey);
  const tools = getTools(rendered.tools);
  const toolDefs = getToolDefinitions(rendered.tools);

  const engine = new PipelineEngine(featureId);
  engine.transitionTo('THINK', 'ASK');
  state.updateStage('THINK', 'ASK');

  p.log.step('THINK · ASK');
  p.log.info(`Feature: ${featureId}`);

  const askMessages: Array<{ role: string; content: string }> = [
    { role: 'system', content: rendered.systemPrompt },
    { role: 'user', content: `I want to build: ${idea}\n\nPlease start by exploring the codebase, then ask me questions to understand the requirements.` },
  ];

  const askLog = await runConversationLoop(provider, askMessages, tools, toolDefs, projectRoot, rendered.maxTurns, 'ASK');
  const fullAskLog = `# ASK Stage Output\n\n**Feature:** ${idea}\n**ID:** ${featureId}\n\n---\n\n${askLog}`;
  state.saveStageOutput(featureId, 'ASK', fullAskLog);
  p.log.success('ASK stage complete.');

  engine.transitionTo('THINK', 'DESIGN');
  state.updateStage('THINK', 'DESIGN');
  p.log.step('THINK · DESIGN');

  const designContent = readFileSync(join(workflowsDir, 'design.md'), 'utf-8');
  const designWorkflow = parseWorkflow(designContent);
  const designRendered = renderWorkflow(designWorkflow, {
    feature_description: idea,
    stack_profile: JSON.stringify(project.stackProfile, null, 2),
    ask_output: fullAskLog,
    feature: featureId,
  });

  const designMessages: Array<{ role: string; content: string }> = [
    { role: 'system', content: designRendered.systemPrompt },
    { role: 'user', content: 'Based on the requirements gathered, please propose 2-3 approaches for implementing this feature.' },
  ];

  const designLog = await runConversationLoop(provider, designMessages, tools, toolDefs, projectRoot, designRendered.maxTurns, 'DESIGN');
  const fullDesignLog = `# DESIGN Stage Output\n\n**Feature:** ${idea}\n**ID:** ${featureId}\n\n---\n\n${designLog}`;
  state.saveStageOutput(featureId, 'DESIGN', fullDesignLog);
  p.log.success('DESIGN stage complete.');
  p.outro(`Feature ${featureId} — THINK stage complete. Spec saved to .tac/history/${featureId}/`);
}
