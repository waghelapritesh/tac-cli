import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { SessionManager } from '../../src/session/manager.js';
import { RecoveryManager } from '../../src/session/recovery.js';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage } from '../../src/pipeline/types.js';

describe('Session + Pipeline Integration', () => {
  let tmpDir: string;
  let tacDir: string;
  let session: SessionManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-pipe-session-'));
    tacDir = path.join(tmpDir, '.tac');
    session = new SessionManager(tmpDir);
  });

  afterEach(() => {
    session.stopHeartbeat();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('lock lifecycle', () => {
    it('should acquire lock on pipeline start', async () => {
      await session.init();
      await session.createLock('test-feature');

      const check = await session.checkLock();
      expect(check.locked).toBe(true);
      expect(check.stale).toBe(false);
    });

    it('should release lock on pipeline completion', async () => {
      await session.init();
      await session.createLock('test-feature');
      session.startHeartbeat();

      // Simulate pipeline completion
      await session.releaseLock();
      session.stopHeartbeat();
      session.removeHeartbeat();

      const check = await session.checkLock();
      expect(check.locked).toBe(false);

      const hb = session.checkHeartbeat();
      expect(hb.exists).toBe(false);
    });

    it('should prevent concurrent instances', async () => {
      await session.init();
      await session.createLock('feature-1');

      // Another "instance" checks
      const check = await session.checkLock();
      expect(check.locked).toBe(true);
      // Since same PID, not stale
      expect(check.stale).toBe(false);

      await session.releaseLock();
    });
  });

  describe('context saved at stage transitions', () => {
    it('should save context when pipeline advances', async () => {
      await session.init();
      const engine = new PipelineEngine(tacDir);
      await engine.start('login feature', 'full');

      // Save context at ASK completion
      await session.saveContext('login-feature', {
        featureId: 'login-feature',
        decisions: [{ question: 'Framework?', answer: 'React' }],
        designChoices: [],
        notes: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      await engine.advanceTo(Stage.DESIGN);

      // Verify context persists
      const ctx = await session.loadContext('login-feature');
      expect(ctx).not.toBeNull();
      expect(ctx!.decisions[0].answer).toBe('React');
    });
  });

  describe('crash recovery flow', () => {
    it('should detect crash and recover state', async () => {
      await session.init();
      const engine = new PipelineEngine(tacDir);
      await engine.start('payment module', 'full');
      await engine.advanceTo(Stage.DESIGN);

      // Simulate crash: write stale heartbeat + lock from dead PID
      fs.writeFileSync(
        path.join(tacDir, 'heartbeat'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );
      fs.writeFileSync(
        path.join(tacDir, 'lock.json'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );

      // Recovery detects crash
      const recovery = new RecoveryManager(tmpDir);
      const crash = await recovery.detectCrash();
      expect(crash.crashed).toBe(true);

      // Get recovery info
      const info = await recovery.getRecoveryInfo();
      expect(info).not.toBeNull();
      expect(info!.lastStage).toBe('DESIGN');
      expect(info!.description).toContain('payment module');

      // Recover
      const options = await recovery.recover();
      expect(options.canResume).toBe(true);
      expect(options.lastStage).toBe('DESIGN');

      // Lock should be cleaned
      const lockCheck = await session.checkLock();
      expect(lockCheck.locked).toBe(false);
    });
  });

  describe('graceful shutdown', () => {
    it('should save checkpoint on graceful stop', async () => {
      await session.init();
      const engine = new PipelineEngine(tacDir);
      await engine.start('search feature', 'full');
      await engine.advanceTo(Stage.DESIGN);
      session.startHeartbeat();
      await session.createLock('search-feature');

      // Simulate graceful shutdown
      engine.setStageData('checkpoint', 'design-in-progress');
      await engine.saveState();
      session.stopHeartbeat();
      await session.releaseLock();

      // Verify state is saved
      const loaded = await engine.loadState();
      expect(loaded).not.toBeNull();
      expect(loaded!.stageData.checkpoint).toBe('design-in-progress');
    });
  });
});
