import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage } from '../../src/pipeline/types.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import { ReadTool } from '../../src/tools/read.js';
import { GlobTool } from '../../src/tools/glob.js';
import { GrepTool } from '../../src/tools/grep.js';
import { ToolExecutor } from '../../src/tools/executor.js';
import { AskStage, parseAskResponse } from '../../src/pipeline/stages/ask.js';
import { DesignStage, parseDesignApproaches } from '../../src/pipeline/stages/design.js';
import { SafeStage, parseSafeResponse } from '../../src/pipeline/stages/safe.js';
import { MockProvider } from '../../src/providers/mock.js';

describe('Pipeline Integration', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-integration-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should run full pipeline ASK→DESIGN→SAFE with MockProvider', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);

    // Setup tools
    const registry = new ToolRegistry();
    registry.register(new ReadTool());
    registry.register(new GlobTool());
    registry.register(new GrepTool());
    const aiTools = registry.toAITools();

    // === ASK Stage ===
    await engine.start('add user authentication', 'full');
    expect(engine.getState().stage).toBe(Stage.ASK);

    const askStage = new AskStage();

    // Simulate first response: a question
    const mockQ = new MockProvider('QUESTION: What auth method?\nOPTION: JWT\nOPTION: Session');
    const askReq1 = askStage.buildRequest('add user auth', [], aiTools, 'mock');
    const askResp1 = await mockQ.send(askReq1);
    const parsed1 = parseAskResponse(askResp1.text);
    expect(parsed1.complete).toBe(false);
    expect(parsed1.question).toBe('What auth method?');
    expect(parsed1.options).toEqual(['JWT', 'Session']);

    // Simulate second response: ASK_COMPLETE
    const mockComplete = new MockProvider('ASK_COMPLETE');
    const qaHistory = [{ question: 'What auth method?', options: ['JWT', 'Session'], answer: 'JWT' }];
    const askReq2 = askStage.buildRequest('add user auth', qaHistory, aiTools, 'mock');
    const askResp2 = await mockComplete.send(askReq2);
    const parsed2 = parseAskResponse(askResp2.text);
    expect(parsed2.complete).toBe(true);

    engine.setStageData('qa_history', qaHistory);
    await engine.advanceTo(Stage.DESIGN);

    // === DESIGN Stage ===
    expect(engine.getState().stage).toBe(Stage.DESIGN);

    const designStage = new DesignStage();
    const mockDesign = new MockProvider(
      'APPROACH: JWT with refresh tokens\nDESCRIPTION: Stateless auth with short-lived access tokens.\nRECOMMENDED\n\nAPPROACH: Session-based\nDESCRIPTION: Server-side sessions with cookies.'
    );
    const designReq = designStage.buildApproachRequest('add user auth', qaHistory, aiTools, 'mock');
    const designResp = await mockDesign.send(designReq);
    const approaches = parseDesignApproaches(designResp.text);
    expect(approaches).toHaveLength(2);
    expect(approaches[0].recommended).toBe(true);

    // Generate spec
    const mockSpec = new MockProvider('# Auth Design Spec\n\n## Architecture\nJWT-based auth with refresh tokens...');
    const specReq = designStage.buildSpecRequest('add user auth', qaHistory, approaches[0], aiTools, 'mock');
    const specResp = await mockSpec.send(specReq);
    const spec = specResp.text;

    // Save spec
    const historyDir = path.join(stateDir, 'history', engine.getState().featureId);
    fs.mkdirSync(historyDir, { recursive: true });
    fs.writeFileSync(path.join(historyDir, 'DESIGN.md'), spec, 'utf-8');

    engine.setStageData('spec', spec);
    await engine.advanceTo(Stage.SAFE);

    // === SAFE Stage ===
    expect(engine.getState().stage).toBe(Stage.SAFE);

    const safeStage = new SafeStage();
    const mockSafe = new MockProvider('SAFE_PASS: true\nWARNING: Add rate limiting to login endpoint.');
    const safeReq = safeStage.buildRequest(spec, aiTools, 'mock');
    const safeResp = await mockSafe.send(safeReq);
    const verdict = parseSafeResponse(safeResp.text);
    expect(verdict.pass).toBe(true);
    expect(verdict.warnings).toHaveLength(1);

    // Save safe result
    fs.writeFileSync(path.join(historyDir, 'SAFE.md'), safeResp.text, 'utf-8');
    engine.setStageData('safe_verdict', verdict);
    await engine.advanceTo(Stage.DONE);

    // === Verify state ===
    expect(engine.getState().stage).toBe(Stage.DONE);
    expect(fs.existsSync(path.join(stateDir, 'state.json'))).toBe(true);
    expect(fs.existsSync(path.join(historyDir, 'DESIGN.md'))).toBe(true);
    expect(fs.existsSync(path.join(historyDir, 'SAFE.md'))).toBe(true);

    // Verify round-trip
    const engine2 = new PipelineEngine(stateDir);
    const loaded = await engine2.loadState();
    expect(loaded!.stage).toBe(Stage.DONE);
    expect(loaded!.stageData.qa_history).toHaveLength(1);
    expect(loaded!.stageData.safe_verdict.pass).toBe(true);
  });

  it('should stop at DESIGN in think mode', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    await engine.start('think about auth', 'think');

    await engine.advanceTo(Stage.DESIGN);
    await engine.advanceTo(Stage.DONE);

    expect(engine.getState().stage).toBe(Stage.DONE);
    expect(engine.getState().mode).toBe('think');
  });

  it('should handle pipeline failure', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    await engine.start('broken feature', 'full');

    await engine.fail('AI provider connection error');
    expect(engine.getState().stage).toBe(Stage.FAILED);
    expect(engine.getState().stageData.failReason).toBe('AI provider connection error');
  });
});
