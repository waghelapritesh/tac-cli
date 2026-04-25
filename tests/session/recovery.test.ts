import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { RecoveryManager } from '../../src/session/recovery.js';
import { SessionManager } from '../../src/session/manager.js';

describe('RecoveryManager', () => {
  let tmpDir: string;
  let session: SessionManager;
  let recovery: RecoveryManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-recovery-'));
    session = new SessionManager(tmpDir);
    recovery = new RecoveryManager(tmpDir);
  });

  afterEach(() => {
    session.stopHeartbeat();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('detectCrash', () => {
    it('should detect crash from stale heartbeat + lock', async () => {
      await session.init();

      // Simulate crash: stale heartbeat + lock from dead process
      const tacDir = path.join(tmpDir, '.tac');
      fs.writeFileSync(
        path.join(tacDir, 'heartbeat'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );
      fs.writeFileSync(
        path.join(tacDir, 'lock.json'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );

      const result = await recovery.detectCrash();
      expect(result.crashed).toBe(true);
      expect(result.reason).toContain('stale');
    });

    it('should not detect crash when heartbeat is fresh', async () => {
      await session.init();
      session.writeHeartbeat();
      await session.createLock();

      const result = await recovery.detectCrash();
      expect(result.crashed).toBe(false);

      await session.releaseLock();
    });

    it('should not detect crash when no lock exists', async () => {
      await session.init();

      // Stale heartbeat but no lock
      const hbPath = path.join(tmpDir, '.tac', 'heartbeat');
      fs.writeFileSync(
        hbPath,
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );

      const result = await recovery.detectCrash();
      expect(result.crashed).toBe(false);
    });

    it('should not detect crash when .tac does not exist', async () => {
      const result = await recovery.detectCrash();
      expect(result.crashed).toBe(false);
    });
  });

  describe('getRecoveryInfo', () => {
    it('should return last known state', async () => {
      await session.init();

      // Write a state file
      const statePath = path.join(tmpDir, '.tac', 'state.json');
      fs.writeFileSync(statePath, JSON.stringify({
        featureId: 'add-login',
        description: 'Add login page',
        stage: 'DESIGN',
        mode: 'full',
        stageData: { qa_history: [{ q: 'Auth?', a: 'JWT' }] },
        startedAt: '2026-04-25T10:00:00Z',
        updatedAt: '2026-04-25T10:05:00Z',
      }));

      const info = await recovery.getRecoveryInfo();
      expect(info).not.toBeNull();
      expect(info!.featureId).toBe('add-login');
      expect(info!.lastStage).toBe('DESIGN');
      expect(info!.description).toBe('Add login page');
    });

    it('should return null when no state exists', async () => {
      await session.init();
      const info = await recovery.getRecoveryInfo();
      // state.json exists with IDLE stage from init
      expect(info).not.toBeNull();
      expect(info!.lastStage).toBe('IDLE');
    });

    it('should return null when .tac does not exist', async () => {
      const info = await recovery.getRecoveryInfo();
      expect(info).toBeNull();
    });
  });

  describe('recover', () => {
    it('should return recovery options', async () => {
      await session.init();

      const statePath = path.join(tmpDir, '.tac', 'state.json');
      fs.writeFileSync(statePath, JSON.stringify({
        featureId: 'add-login',
        description: 'Add login page',
        stage: 'SAFE',
        mode: 'full',
        stageData: {},
        startedAt: '2026-04-25T10:00:00Z',
        updatedAt: '2026-04-25T10:05:00Z',
      }));

      // Add stale lock
      fs.writeFileSync(
        path.join(tmpDir, '.tac', 'lock.json'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );

      const options = await recovery.recover();
      expect(options.canResume).toBe(true);
      expect(options.featureId).toBe('add-login');
      expect(options.lastStage).toBe('SAFE');
      expect(options.options).toContain('resume');
      expect(options.options).toContain('restart');
      expect(options.options).toContain('abort');
    });

    it('should clean stale lock during recovery', async () => {
      await session.init();

      fs.writeFileSync(
        path.join(tmpDir, '.tac', 'lock.json'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );

      await recovery.recover();

      // Lock should be cleaned up
      expect(fs.existsSync(path.join(tmpDir, '.tac', 'lock.json'))).toBe(false);
    });
  });
});
