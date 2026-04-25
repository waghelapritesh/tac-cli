import fs from 'fs';
import path from 'path';
import type { AIProvider } from '../../providers/types.js';
import type { ToolRegistry } from '../../tools/registry.js';
import type { ExecutionPlan, AgentContext } from '../../agents/types.js';
import { PlanGenerator } from '../../agents/planner.js';
import { WaveExecutor, type WaveResult } from '../../agents/wave-executor.js';

export interface AutoResult {
  success: boolean;
  totalWaves: number;
  totalTasks: number;
  tasksCompleted: number;
  tasksFailed: number;
  tokensUsed: { input: number; output: number };
  plan: ExecutionPlan;
  waveResults: WaveResult[];
}

export interface AutoStageOptions {
  workDir: string;
  stackProfile: string;
  learnings: string[];
}

export function parseAutoSummary(result: Omit<AutoResult, 'plan' | 'waveResults'>): string {
  const status = result.success ? 'success' : 'failed';
  return [
    `# AUTO Stage Summary`,
    ``,
    `Status: ${status}`,
    `Waves: ${result.totalWaves} waves`,
    `Tasks: ${result.tasksCompleted}/${result.totalTasks} tasks completed`,
    `Failed: ${result.tasksFailed}`,
    `Tokens: ${result.tokensUsed.input} input, ${result.tokensUsed.output} output`,
  ].join('\n');
}

export class AutoStage {
  async execute(
    spec: string,
    featureId: string,
    provider: AIProvider,
    tools: ToolRegistry,
    options: AutoStageOptions,
    historyDir?: string,
  ): Promise<AutoResult> {
    // 1. Generate execution plan from spec
    const planner = new PlanGenerator();
    const plan = await planner.generatePlan(spec, featureId, provider, 'auto');

    // 2. Execute each wave
    const waveExecutor = new WaveExecutor();
    const context: AgentContext = {
      workDir: options.workDir,
      featureId,
      spec,
      stackProfile: options.stackProfile,
      learnings: options.learnings,
    };

    const waveResults: WaveResult[] = [];
    let totalCompleted = 0;
    let totalFailed = 0;
    let totalInput = 0;
    let totalOutput = 0;

    for (const wave of plan.waves) {
      const result = await waveExecutor.executeWave(wave, provider, tools, context);
      waveResults.push(result);

      totalCompleted += result.tasksCompleted;
      totalFailed += result.tasksFailed;
      totalInput += result.tokensUsed.input;
      totalOutput += result.tokensUsed.output;
    }

    const autoResult: AutoResult = {
      success: totalFailed === 0,
      totalWaves: plan.waves.length,
      totalTasks: plan.totalTasks,
      tasksCompleted: totalCompleted,
      tasksFailed: totalFailed,
      tokensUsed: { input: totalInput, output: totalOutput },
      plan,
      waveResults,
    };

    // 3. Save summary to history
    if (historyDir) {
      fs.mkdirSync(historyDir, { recursive: true });
      const summaryLines = [
        `# AUTO Stage Results`,
        ``,
        `Feature: ${featureId}`,
        `Status: ${autoResult.success ? 'success' : 'failed'}`,
        ``,
        `## Execution Plan`,
        `Total tasks: ${plan.totalTasks}`,
        `Total waves: ${plan.waves.length}`,
        ``,
      ];

      for (const wr of waveResults) {
        summaryLines.push(`## Wave ${wr.waveNumber}`);
        summaryLines.push(`Completed: ${wr.tasksCompleted}, Failed: ${wr.tasksFailed}`);
        summaryLines.push(``);
      }

      summaryLines.push(`## Summary`);
      summaryLines.push(`Tasks completed: ${totalCompleted}/${plan.totalTasks}`);
      summaryLines.push(`Tokens used: ${totalInput} input, ${totalOutput} output`);

      fs.writeFileSync(path.join(historyDir, 'AUTO.md'), summaryLines.join('\n'), 'utf-8');
    }

    return autoResult;
  }
}
