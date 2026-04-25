import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AutoStage, parseAutoSummary } from '../../src/pipeline/stages/auto.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import type { AIProvider, AIResponse } from '../../src/providers/types.js';

function makeProvider(planResponse?: string): AIProvider {
  const callCount = { n: 0 };
  return {
    name: 'mock',
    send: vi.fn().mockImplementation(async () => {
      callCount.n++;
      if (callCount.n === 1) {
        // First call is for plan generation
        return {
          text: planResponse || `TASK: task-1
DESCRIPTION: Create types file
CREATE: src/types.ts
TEST: tests/types.test.ts
DEPENDS: none

TASK: task-2
DESCRIPTION: Create service using types
CREATE: src/service.ts
TEST: tests/service.test.ts
DEPENDS: task-1`,
          inputTokens: 100,
          outputTokens: 200,
          model: 'mock',
          stopReason: 'end_turn',
        } as AIResponse;
      }
      // All subsequent calls are agent runner calls — complete immediately
      return {
        text: 'TASK_COMPLETE',
        inputTokens: 10,
        outputTokens: 5,
        model: 'mock',
        stopReason: 'end_turn',
      } as AIResponse;
    }),
    stream: vi.fn(),
  };
}

describe('AutoStage', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-auto-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should execute a full AUTO stage with plan + waves', async () => {
    const provider = makeProvider();
    const registry = new ToolRegistry();
    const stage = new AutoStage();

    const result = await stage.execute(
      '# Design Spec\nBuild a user service',
      'add-user-svc',
      provider,
      registry,
      { workDir: tmpDir, stackProfile: 'TypeScript', learnings: [] },
    );

    expect(result.success).toBe(true);
    expect(result.totalWaves).toBe(2); // task-1 in wave 1, task-2 in wave 2
    expect(result.totalTasks).toBe(2);
    expect(result.plan).toBeDefined();
    expect(result.plan.waves).toHaveLength(2);
  });

  it('should save AUTO summary to history dir', async () => {
    const provider = makeProvider();
    const registry = new ToolRegistry();
    const stage = new AutoStage();
    const historyDir = path.join(tmpDir, '.tac', 'history', 'feat-1');

    const result = await stage.execute(
      '# Spec',
      'feat-1',
      provider,
      registry,
      { workDir: tmpDir, stackProfile: 'TypeScript', learnings: [] },
      historyDir,
    );

    expect(result.success).toBe(true);
    const autoMd = path.join(historyDir, 'AUTO.md');
    expect(fs.existsSync(autoMd)).toBe(true);

    const content = fs.readFileSync(autoMd, 'utf-8');
    expect(content).toContain('AUTO Stage');
    expect(content).toContain('Wave 1');
  });

  it('should handle single-wave plan (no dependencies)', async () => {
    const provider = makeProvider(`TASK: task-1
DESCRIPTION: Create types
CREATE: src/types.ts
TEST: tests/types.test.ts
DEPENDS: none

TASK: task-2
DESCRIPTION: Create utils
CREATE: src/utils.ts
TEST: tests/utils.test.ts
DEPENDS: none`);

    const stage = new AutoStage();
    const result = await stage.execute(
      '# Spec',
      'feat-1',
      provider,
      new ToolRegistry(),
      { workDir: tmpDir, stackProfile: 'TypeScript', learnings: [] },
    );

    expect(result.totalWaves).toBe(1);
    expect(result.totalTasks).toBe(2);
  });
});

describe('parseAutoSummary', () => {
  it('should format a summary string', () => {
    const summary = parseAutoSummary({
      success: true,
      totalWaves: 2,
      totalTasks: 3,
      tasksCompleted: 3,
      tasksFailed: 0,
      tokensUsed: { input: 500, output: 300 },
    });

    expect(summary).toContain('2 waves');
    expect(summary).toContain('3/3 tasks');
    expect(summary).toContain('success');
  });
});
