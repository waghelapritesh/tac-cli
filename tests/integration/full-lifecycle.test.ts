import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage } from '../../src/pipeline/types.js';
import { AskStage, parseAskResponse } from '../../src/pipeline/stages/ask.js';
import { DesignStage, parseDesignApproaches } from '../../src/pipeline/stages/design.js';
import { SafeStage, parseSafeResponse } from '../../src/pipeline/stages/safe.js';
import { AutoStage } from '../../src/pipeline/stages/auto.js';
import { ShipStage, parseReviewResponse } from '../../src/pipeline/stages/ship.js';
import { CostTracker } from '../../src/costs/tracker.js';
import { TrackedRouter } from '../../src/costs/middleware.js';
import { LearningsEngine } from '../../src/learnings/engine.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import { ReadTool } from '../../src/tools/read.js';
import { GlobTool } from '../../src/tools/glob.js';
import { GrepTool } from '../../src/tools/grep.js';
import type { AIProvider, AIRequest, AIResponse } from '../../src/providers/types.js';

/**
 * Creates a staged mock provider that handles all pipeline stages.
 */
function createFullProvider(): AIProvider {
  return {
    name: 'full-mock',
    send: vi.fn().mockImplementation(async (req: AIRequest): Promise<AIResponse> => {
      const content = req.messages[0]?.content || '';

      // ASK stage
      if (content.includes('clarifying questions') || content.includes('I want to build')) {
        return {
          text: 'ASK_COMPLETE',
          inputTokens: 100,
          outputTokens: 50,
          model: 'claude-opus',
          stopReason: 'end_turn',
        };
      }

      // DESIGN: approaches
      if (content.includes('Propose 2-3 design approaches')) {
        return {
          text: 'APPROACH: Payment Module\nDESCRIPTION: Add payments with Stripe integration.\nRECOMMENDED',
          inputTokens: 200,
          outputTokens: 150,
          model: 'claude-opus',
          stopReason: 'end_turn',
        };
      }

      // DESIGN: spec
      if (content.includes('Generate a full implementation spec')) {
        return {
          text: '# Payment Module Spec\n\n## Architecture\nAdd payments.\n\n## Files\n- src/payments.ts (new)\n- tests/payments.test.ts (new)',
          inputTokens: 300,
          outputTokens: 200,
          model: 'claude-opus',
          stopReason: 'end_turn',
        };
      }

      // SAFE stage
      if (content.includes('Review this design spec for safety')) {
        return {
          text: 'SAFE_PASS: true\nWARNING: Consider rate limiting on payment endpoint.',
          inputTokens: 150,
          outputTokens: 80,
          model: 'claude-haiku',
          stopReason: 'end_turn',
        };
      }

      // AUTO: plan generation
      if (content.includes('Decompose this design spec')) {
        return {
          text: `TASK: task-1
DESCRIPTION: Create payment module
CREATE: src/payments.ts
TEST: tests/payments.test.ts
DEPENDS: none`,
          inputTokens: 200,
          outputTokens: 100,
          model: 'claude-opus',
          stopReason: 'end_turn',
        };
      }

      // SHIP: code review
      if (content.includes('Review this code diff')) {
        return {
          text: 'FINDING: MINOR: Consider adding JSDoc to payment functions\nREVIEW_PASS: true',
          inputTokens: 100,
          outputTokens: 60,
          model: 'claude-haiku',
          stopReason: 'end_turn',
        };
      }

      // Agent runner: TASK_COMPLETE
      return {
        text: 'TASK_COMPLETE',
        inputTokens: 50,
        outputTokens: 20,
        model: 'claude-opus',
        stopReason: 'end_turn',
      };
    }),
    stream: vi.fn(),
  };
}

describe('Full Lifecycle: ASK -> DESIGN -> SAFE -> AUTO -> SHIP -> DONE', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-full-lifecycle-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should run complete pipeline with cost tracking and learnings', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    const baseProvider = createFullProvider();
    const costTracker = new CostTracker(stateDir);
    const learningsEngine = new LearningsEngine(stateDir);

    // Add a learning that should be picked up
    learningsEngine.add('Always validate payment amounts before processing', 'gotcha', 'manual');

    const registry = new ToolRegistry();
    registry.register(new ReadTool());
    registry.register(new GlobTool());
    registry.register(new GrepTool());
    const aiTools = registry.toAITools();

    // === ASK ===
    await engine.start('add payments page', 'full');
    expect(engine.getState().stage).toBe(Stage.ASK);

    const trackedAsk = new TrackedRouter(baseProvider, costTracker, engine.getState().featureId, 'ASK');
    const askStage = new AskStage();
    const askReq = askStage.buildRequest('add payments page', [], aiTools, 'claude-opus');
    const askResp = await trackedAsk.send(askReq);
    const parsed = parseAskResponse(askResp.text);
    expect(parsed.complete).toBe(true);

    engine.setStageData('qa_history', []);
    await engine.advanceTo(Stage.DESIGN);

    // === DESIGN ===
    expect(engine.getState().stage).toBe(Stage.DESIGN);
    const trackedDesign = new TrackedRouter(baseProvider, costTracker, engine.getState().featureId, 'DESIGN');
    const designStage = new DesignStage();

    const approachReq = designStage.buildApproachRequest('add payments page', [], aiTools, 'claude-opus');
    const approachResp = await trackedDesign.send(approachReq);
    const approaches = parseDesignApproaches(approachResp.text);
    expect(approaches).toHaveLength(1);

    const specReq = designStage.buildSpecRequest('add payments page', [], approaches[0], aiTools, 'claude-opus');
    const specResp = await trackedDesign.send(specReq);
    const spec = specResp.text;

    const historyDir = path.join(stateDir, 'history', engine.getState().featureId);
    fs.mkdirSync(historyDir, { recursive: true });
    fs.writeFileSync(path.join(historyDir, 'DESIGN.md'), spec, 'utf-8');

    engine.setStageData('spec', spec);
    await engine.advanceTo(Stage.SAFE);

    // === SAFE ===
    expect(engine.getState().stage).toBe(Stage.SAFE);
    const trackedSafe = new TrackedRouter(baseProvider, costTracker, engine.getState().featureId, 'SAFE');
    const safeStage = new SafeStage();
    const safeReq = safeStage.buildRequest(spec, aiTools, 'claude-haiku');
    const safeResp = await trackedSafe.send(safeReq);
    const verdict = parseSafeResponse(safeResp.text);
    expect(verdict.pass).toBe(true);

    engine.setStageData('safe_verdict', verdict);
    await engine.advanceTo(Stage.AUTO);

    // === AUTO ===
    expect(engine.getState().stage).toBe(Stage.AUTO);

    // Inject learnings into context
    const relevant = learningsEngine.getRelevant('add payments page processing');
    const learningStrings = relevant.map(l => `[${l.type}] ${l.lesson}`);

    const autoStage = new AutoStage();
    const autoResult = await autoStage.execute(
      spec,
      engine.getState().featureId,
      baseProvider,
      registry,
      {
        workDir: tmpDir,
        stackProfile: 'TypeScript + Node.js',
        learnings: learningStrings,
      },
      historyDir,
    );

    expect(autoResult.success).toBe(true);
    engine.setStageData('auto_result', {
      success: autoResult.success,
      totalWaves: autoResult.totalWaves,
      tasksCompleted: autoResult.tasksCompleted,
    });

    await engine.advanceTo(Stage.SHIP);

    // === SHIP ===
    expect(engine.getState().stage).toBe(Stage.SHIP);
    const trackedShip = new TrackedRouter(baseProvider, costTracker, engine.getState().featureId, 'SHIP');
    const shipStage = new ShipStage();
    const shipResult = await shipStage.execute(
      engine.getState().featureId,
      trackedShip,
      registry,
      historyDir,
      '+ const processPayment = async () => {}',
    );

    expect(shipResult.success).toBe(true);
    expect(shipResult.reviewResult.pass).toBe(true);

    engine.setStageData('ship_result', {
      success: shipResult.success,
      prCreated: shipResult.prCreated,
    });

    await engine.advanceTo(Stage.DONE);

    // === VERIFY ===
    expect(engine.getState().stage).toBe(Stage.DONE);

    // Verify cost tracking
    const featureCost = costTracker.getFeatureCost(engine.getState().featureId);
    expect(featureCost.callCount).toBeGreaterThan(0);
    expect(featureCost.totalCents).toBeGreaterThanOrEqual(0);
    expect(Object.keys(featureCost.byStage)).toContain('ASK');
    expect(Object.keys(featureCost.byStage)).toContain('DESIGN');
    expect(Object.keys(featureCost.byStage)).toContain('SAFE');
    expect(Object.keys(featureCost.byStage)).toContain('SHIP');

    // Verify learnings were found
    expect(learningStrings.length).toBeGreaterThan(0);
    expect(learningStrings[0]).toContain('payment');

    // Verify history artifacts
    expect(fs.existsSync(path.join(historyDir, 'DESIGN.md'))).toBe(true);
    expect(fs.existsSync(path.join(historyDir, 'AUTO.md'))).toBe(true);
    expect(fs.existsSync(path.join(historyDir, 'SHIP-REVIEW.md'))).toBe(true);

    // Verify state persistence round-trip
    const engine2 = new PipelineEngine(stateDir);
    const loaded = await engine2.loadState();
    expect(loaded!.stage).toBe(Stage.DONE);
    expect(loaded!.stageData.auto_result.success).toBe(true);
    expect(loaded!.stageData.ship_result.success).toBe(true);

    // Verify cost persistence
    const tracker2 = new CostTracker(stateDir);
    const reloadedCost = tracker2.getFeatureCost(engine.getState().featureId);
    expect(reloadedCost.callCount).toBe(featureCost.callCount);
  });

  it('should block at SHIP when critical review findings', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);

    // Provider that returns critical review finding
    const criticalProvider: AIProvider = {
      name: 'critical-mock',
      send: vi.fn().mockResolvedValue({
        text: 'FINDING: CRITICAL: SQL injection in payment query\nREVIEW_PASS: false',
        inputTokens: 100,
        outputTokens: 50,
        model: 'claude-haiku',
        stopReason: 'end_turn',
      }),
      stream: vi.fn(),
    };

    await engine.start('risky feature', 'full');
    await engine.advanceTo(Stage.DESIGN);
    await engine.advanceTo(Stage.SAFE);
    await engine.advanceTo(Stage.AUTO);
    await engine.advanceTo(Stage.SHIP);

    const ship = new ShipStage();
    const result = await ship.execute(
      'risky-feat',
      criticalProvider,
      new ToolRegistry(),
      undefined,
      '+ db.query(`SELECT * FROM users WHERE id = ${userId}`)',
    );

    expect(result.success).toBe(false);
    expect(result.reviewResult.pass).toBe(false);
    expect(result.summary).toContain('blocked');
  });
});
