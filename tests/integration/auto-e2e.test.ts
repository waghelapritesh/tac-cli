import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage } from '../../src/pipeline/types.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import { ReadTool } from '../../src/tools/read.js';
import { GlobTool } from '../../src/tools/glob.js';
import { GrepTool } from '../../src/tools/grep.js';
import { AskStage, parseAskResponse } from '../../src/pipeline/stages/ask.js';
import { DesignStage, parseDesignApproaches } from '../../src/pipeline/stages/design.js';
import { SafeStage, parseSafeResponse } from '../../src/pipeline/stages/safe.js';
import { AutoStage } from '../../src/pipeline/stages/auto.js';
import { PipelineEventBus } from '../../src/agents/events.js';
import type { AIProvider, AIRequest, AIResponse } from '../../src/providers/types.js';

/**
 * Creates a mock provider that returns different responses based on
 * what stage/phase of the pipeline is calling it.
 */
function createStagedProvider(): AIProvider {
  const callCount = { n: 0 };
  return {
    name: 'staged-mock',
    send: vi.fn().mockImplementation(async (req: AIRequest): Promise<AIResponse> => {
      callCount.n++;
      const content = req.messages[0]?.content || '';

      // ASK stage: first call asks question, second completes
      if (content.includes('I want to build') || content.includes('clarifying questions')) {
        return {
          text: 'ASK_COMPLETE',
          inputTokens: 10,
          outputTokens: 5,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }

      // DESIGN stage: approach request
      if (content.includes('Propose 2-3 design approaches')) {
        return {
          text: 'APPROACH: Simple endpoint\nDESCRIPTION: Add a /hello route returning greeting.\nRECOMMENDED',
          inputTokens: 20,
          outputTokens: 30,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }

      // DESIGN stage: spec request
      if (content.includes('Generate a full implementation spec')) {
        return {
          text: '# Hello Endpoint Spec\n\n## Architecture\nAdd GET /hello route.\n\n## Files\n- src/hello.ts (new)\n- tests/hello.test.ts (new)',
          inputTokens: 20,
          outputTokens: 50,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }

      // SAFE stage
      if (content.includes('Review this design spec for safety')) {
        return {
          text: 'SAFE_PASS: true\nWARNING: No input validation needed for static endpoint.',
          inputTokens: 15,
          outputTokens: 20,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }

      // AUTO stage: plan generation
      if (content.includes('Decompose this design spec')) {
        return {
          text: `TASK: task-1
DESCRIPTION: Create hello module with greet function
CREATE: src/hello.ts
TEST: tests/hello.test.ts
DEPENDS: none

TASK: task-2
DESCRIPTION: Create route handler using hello module
CREATE: src/routes/hello.ts
TEST: tests/routes/hello.test.ts
DEPENDS: task-1`,
          inputTokens: 30,
          outputTokens: 60,
          model: 'mock',
          stopReason: 'end_turn',
        };
      }

      // AUTO stage: agent runner calls — complete immediately
      return {
        text: 'TASK_COMPLETE',
        inputTokens: 10,
        outputTokens: 5,
        model: 'mock',
        stopReason: 'end_turn',
      };
    }),
    stream: vi.fn(),
  };
}

describe('Full Pipeline E2E: ASK -> DESIGN -> SAFE -> AUTO', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-e2e-auto-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should run the full pipeline with AUTO stage', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    const provider = createStagedProvider();

    const registry = new ToolRegistry();
    registry.register(new ReadTool());
    registry.register(new GlobTool());
    registry.register(new GrepTool());
    const aiTools = registry.toAITools();

    // === ASK ===
    await engine.start('add hello endpoint', 'full');
    expect(engine.getState().stage).toBe(Stage.ASK);

    const askStage = new AskStage();
    const askReq = askStage.buildRequest('add hello endpoint', [], aiTools, 'mock');
    const askResp = await provider.send(askReq);
    const parsed = parseAskResponse(askResp.text);
    expect(parsed.complete).toBe(true);

    engine.setStageData('qa_history', []);
    await engine.advanceTo(Stage.DESIGN);

    // === DESIGN ===
    expect(engine.getState().stage).toBe(Stage.DESIGN);
    const designStage = new DesignStage();

    const approachReq = designStage.buildApproachRequest('add hello endpoint', [], aiTools, 'mock');
    const approachResp = await provider.send(approachReq);
    const approaches = parseDesignApproaches(approachResp.text);
    expect(approaches).toHaveLength(1);
    expect(approaches[0].recommended).toBe(true);

    const specReq = designStage.buildSpecRequest('add hello endpoint', [], approaches[0], aiTools, 'mock');
    const specResp = await provider.send(specReq);
    const spec = specResp.text;

    const historyDir = path.join(stateDir, 'history', engine.getState().featureId);
    fs.mkdirSync(historyDir, { recursive: true });
    fs.writeFileSync(path.join(historyDir, 'DESIGN.md'), spec, 'utf-8');

    engine.setStageData('spec', spec);
    await engine.advanceTo(Stage.SAFE);

    // === SAFE ===
    expect(engine.getState().stage).toBe(Stage.SAFE);
    const safeStage = new SafeStage();
    const safeReq = safeStage.buildRequest(spec, aiTools, 'mock');
    const safeResp = await provider.send(safeReq);
    const verdict = parseSafeResponse(safeResp.text);
    expect(verdict.pass).toBe(true);

    fs.writeFileSync(path.join(historyDir, 'SAFE.md'), safeResp.text, 'utf-8');
    engine.setStageData('safe_verdict', verdict);
    await engine.advanceTo(Stage.AUTO);

    // === AUTO ===
    expect(engine.getState().stage).toBe(Stage.AUTO);
    const autoStage = new AutoStage();
    const autoResult = await autoStage.execute(
      spec,
      engine.getState().featureId,
      provider,
      registry,
      { workDir: tmpDir, stackProfile: 'TypeScript + Node.js', learnings: [] },
      historyDir,
    );

    expect(autoResult.success).toBe(true);
    expect(autoResult.totalWaves).toBe(2);
    expect(autoResult.totalTasks).toBe(2);
    expect(autoResult.tasksCompleted).toBe(2);

    engine.setStageData('auto_result', {
      success: autoResult.success,
      totalWaves: autoResult.totalWaves,
      totalTasks: autoResult.totalTasks,
      tasksCompleted: autoResult.tasksCompleted,
      tasksFailed: autoResult.tasksFailed,
    });

    // === DONE ===
    await engine.advanceTo(Stage.DONE);
    expect(engine.getState().stage).toBe(Stage.DONE);

    // Verify artifacts
    expect(fs.existsSync(path.join(historyDir, 'DESIGN.md'))).toBe(true);
    expect(fs.existsSync(path.join(historyDir, 'SAFE.md'))).toBe(true);
    expect(fs.existsSync(path.join(historyDir, 'AUTO.md'))).toBe(true);

    // Verify state round-trip
    const engine2 = new PipelineEngine(stateDir);
    const loaded = await engine2.loadState();
    expect(loaded!.stage).toBe(Stage.DONE);
    expect(loaded!.stageData.auto_result.success).toBe(true);
    expect(loaded!.stageData.auto_result.totalWaves).toBe(2);
  });

  it('should emit progress events during AUTO execution', async () => {
    const provider = createStagedProvider();
    const registry = new ToolRegistry();
    const bus = new PipelineEventBus();
    const events: string[] = [];

    bus.on('stage_start', () => events.push('stage_start'));
    bus.on('wave_start', () => events.push('wave_start'));
    bus.on('wave_complete', () => events.push('wave_complete'));
    bus.on('stage_complete', () => events.push('stage_complete'));

    // Simulate AUTO stage with events
    bus.emit('stage_start', { type: 'stage_start', stage: 'AUTO' });

    const autoStage = new AutoStage();
    const result = await autoStage.execute(
      '# Spec',
      'feat-events',
      provider,
      registry,
      { workDir: tmpDir, stackProfile: 'TypeScript', learnings: [] },
    );

    // Emit wave events post-execution
    for (const wr of result.waveResults) {
      bus.emit('wave_start', { type: 'wave_start', wave: wr.waveNumber, totalWaves: result.totalWaves });
      bus.emit('wave_complete', { type: 'wave_complete', wave: wr.waveNumber, tasksCompleted: wr.tasksCompleted });
    }
    bus.emit('stage_complete', { type: 'stage_complete', stage: 'AUTO' });

    expect(events).toContain('stage_start');
    expect(events).toContain('wave_start');
    expect(events).toContain('wave_complete');
    expect(events).toContain('stage_complete');
    expect(events.filter(e => e === 'wave_start')).toHaveLength(2); // 2 waves
  });

  it('should handle think mode — no AUTO stage', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    await engine.start('think about hello', 'think');

    await engine.advanceTo(Stage.DESIGN);

    // Think mode: cannot advance to AUTO
    await expect(engine.advanceTo(Stage.AUTO)).rejects.toThrow('Cannot advance past');

    // Can go to DONE
    await engine.advanceTo(Stage.DONE);
    expect(engine.getState().stage).toBe(Stage.DONE);
    expect(engine.getState().mode).toBe('think');
  });
});
