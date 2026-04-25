import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage } from '../../src/pipeline/types.js';

describe('PipelineEngine', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-pipe-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should start with ASK stage', async () => {
    const engine = new PipelineEngine(path.join(tmpDir, '.tac'));
    await engine.start('add login page', 'full');
    const state = engine.getState();
    expect(state.stage).toBe(Stage.ASK);
    expect(state.description).toBe('add login page');
    expect(state.mode).toBe('full');
    expect(state.featureId).toContain('add-login-page');
  });

  it('should advance through stages', async () => {
    const engine = new PipelineEngine(path.join(tmpDir, '.tac'));
    await engine.start('feature', 'full');
    expect(engine.getState().stage).toBe(Stage.ASK);

    await engine.advanceTo(Stage.DESIGN);
    expect(engine.getState().stage).toBe(Stage.DESIGN);

    await engine.advanceTo(Stage.SAFE);
    expect(engine.getState().stage).toBe(Stage.SAFE);
  });

  it('should not advance backwards', async () => {
    const engine = new PipelineEngine(path.join(tmpDir, '.tac'));
    await engine.start('feature', 'full');
    await engine.advanceTo(Stage.DESIGN);

    await expect(engine.advanceTo(Stage.ASK)).rejects.toThrow('Cannot advance');
  });

  it('should fail with reason', async () => {
    const engine = new PipelineEngine(path.join(tmpDir, '.tac'));
    await engine.start('feature', 'full');
    await engine.fail('something broke');

    const state = engine.getState();
    expect(state.stage).toBe(Stage.FAILED);
    expect(state.stageData.failReason).toBe('something broke');
  });

  it('should stop at DESIGN in think mode', async () => {
    const engine = new PipelineEngine(path.join(tmpDir, '.tac'));
    await engine.start('feature', 'think');
    await engine.advanceTo(Stage.DESIGN);

    // Should not be able to go past SAFE (DESIGN+1 is SAFE which is stop+1, allowed as DONE marker)
    // But going to AUTO should fail
    await expect(engine.advanceTo(Stage.AUTO)).rejects.toThrow('Cannot advance past');
  });

  it('should save and load state round-trip', async () => {
    const stateDir = path.join(tmpDir, '.tac');
    const engine1 = new PipelineEngine(stateDir);
    await engine1.start('my feature', 'full');
    await engine1.advanceTo(Stage.DESIGN);
    engine1.setStageData('qa_history', [{ q: 'color?', a: 'blue' }]);
    await engine1.saveState();

    const engine2 = new PipelineEngine(stateDir);
    const loaded = await engine2.loadState();

    expect(loaded).not.toBeNull();
    expect(loaded!.stage).toBe(Stage.DESIGN);
    expect(loaded!.description).toBe('my feature');
    expect(loaded!.stageData.qa_history).toEqual([{ q: 'color?', a: 'blue' }]);
  });

  it('should return null when no state file', async () => {
    const engine = new PipelineEngine(path.join(tmpDir, '.tac'));
    const loaded = await engine.loadState();
    expect(loaded).toBeNull();
  });
});
