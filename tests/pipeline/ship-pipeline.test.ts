import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage, getStopStage } from '../../src/pipeline/types.js';
import { ShipStage, parseReviewResponse } from '../../src/pipeline/stages/ship.js';
import { MockProvider } from '../../src/providers/mock.js';
import { ToolRegistry } from '../../src/tools/registry.js';

describe('SHIP Pipeline Wiring', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-ship-pipe-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should allow advancing from AUTO to SHIP in full mode', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    await engine.start('test feature', 'full');

    await engine.advanceTo(Stage.DESIGN);
    await engine.advanceTo(Stage.SAFE);
    await engine.advanceTo(Stage.AUTO);
    await engine.advanceTo(Stage.SHIP);

    expect(engine.getState().stage).toBe(Stage.SHIP);
  });

  it('should allow advancing from SHIP to DONE', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    await engine.start('test feature', 'full');

    await engine.advanceTo(Stage.DESIGN);
    await engine.advanceTo(Stage.SAFE);
    await engine.advanceTo(Stage.AUTO);
    await engine.advanceTo(Stage.SHIP);
    await engine.advanceTo(Stage.DONE);

    expect(engine.getState().stage).toBe(Stage.DONE);
  });

  it('should report SHIP as stop stage for full mode', () => {
    expect(getStopStage('full')).toBe(Stage.SHIP);
    expect(getStopStage('think')).toBe(Stage.DESIGN);
  });

  it('should run full pipeline: ASK -> DESIGN -> SAFE -> AUTO -> SHIP -> DONE', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    const provider = new MockProvider('REVIEW_PASS: true\nFINDING: MINOR: Looks good');
    const tools = new ToolRegistry();
    const historyDir = path.join(stateDir, 'history', 'feat-full');

    await engine.start('full lifecycle test', 'full');
    expect(engine.getState().stage).toBe(Stage.ASK);

    await engine.advanceTo(Stage.DESIGN);
    await engine.advanceTo(Stage.SAFE);
    await engine.advanceTo(Stage.AUTO);
    await engine.advanceTo(Stage.SHIP);

    // Execute SHIP stage
    const ship = new ShipStage();
    const result = await ship.execute('feat-full', provider, tools, historyDir, '+ hello world');

    expect(result.success).toBe(true);
    expect(result.reviewResult.pass).toBe(true);

    await engine.advanceTo(Stage.DONE);
    expect(engine.getState().stage).toBe(Stage.DONE);

    // Verify history artifact
    expect(fs.existsSync(path.join(historyDir, 'SHIP-REVIEW.md'))).toBe(true);
  });

  it('should not advance past SAFE in think mode (stop stage is DESIGN)', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine = new PipelineEngine(stateDir);
    await engine.start('think only', 'think');

    await engine.advanceTo(Stage.DESIGN);
    // Engine allows one step past stop stage, so SAFE is allowed but AUTO is not
    await engine.advanceTo(Stage.SAFE);
    await expect(engine.advanceTo(Stage.AUTO)).rejects.toThrow('Cannot advance past');
  });
});
