import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { SessionManager } from '../../src/session/manager.js';
import type { FeatureContext } from '../../src/session/types.js';

describe('SessionManager', () => {
  let tmpDir: string;
  let manager: SessionManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-session-'));
    manager = new SessionManager(tmpDir);
  });

  afterEach(() => {
    manager.stopHeartbeat();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('init', () => {
    it('should create .tac directory structure', async () => {
      await manager.init();

      const tacDir = path.join(tmpDir, '.tac');
      expect(fs.existsSync(tacDir)).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'history'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'context'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'sketches'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'screenshots'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'state.json'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'costs.json'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'learnings.json'))).toBe(true);
      expect(fs.existsSync(path.join(tacDir, 'seeds.json'))).toBe(true);
    });

    it('should not overwrite existing files on re-init', async () => {
      await manager.init();

      const costsPath = path.join(tmpDir, '.tac', 'costs.json');
      fs.writeFileSync(costsPath, JSON.stringify({ total: 42 }));

      await manager.init();
      const data = JSON.parse(fs.readFileSync(costsPath, 'utf-8'));
      expect(data.total).toBe(42);
    });
  });

  describe('saveContext / loadContext', () => {
    it('should save and load context round-trip', async () => {
      await manager.init();

      const ctx: FeatureContext = {
        featureId: 'add-login',
        decisions: [{ question: 'Auth method?', answer: 'JWT' }],
        designChoices: [{ name: 'React', reason: 'Team knows it' }],
        notes: ['Use shadcn/ui'],
        createdAt: '2026-04-25T10:00:00Z',
        updatedAt: '2026-04-25T10:00:00Z',
      };

      await manager.saveContext('add-login', ctx);
      const loaded = await manager.loadContext('add-login');

      expect(loaded).not.toBeNull();
      expect(loaded!.featureId).toBe('add-login');
      expect(loaded!.decisions).toHaveLength(1);
      expect(loaded!.decisions[0].answer).toBe('JWT');
      expect(loaded!.designChoices[0].name).toBe('React');
      expect(loaded!.notes[0]).toBe('Use shadcn/ui');
    });

    it('should return null for non-existent context', async () => {
      await manager.init();
      const loaded = await manager.loadContext('non-existent');
      expect(loaded).toBeNull();
    });

    it('should save context as markdown file', async () => {
      await manager.init();

      const ctx: FeatureContext = {
        featureId: 'add-login',
        decisions: [{ question: 'Auth?', answer: 'JWT' }],
        designChoices: [],
        notes: [],
        createdAt: '2026-04-25T10:00:00Z',
        updatedAt: '2026-04-25T10:00:00Z',
      };

      await manager.saveContext('add-login', ctx);

      const filePath = path.join(tmpDir, '.tac', 'context', 'add-login.md');
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('# add-login');
      expect(content).toContain('Auth?');
      expect(content).toContain('JWT');
    });
  });

  describe('lock management', () => {
    it('should create and release lock', async () => {
      await manager.init();

      await manager.createLock();
      const lockPath = path.join(tmpDir, '.tac', 'lock.json');
      expect(fs.existsSync(lockPath)).toBe(true);

      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf-8'));
      expect(lock.pid).toBe(process.pid);
      expect(lock.timestamp).toBeTruthy();

      await manager.releaseLock();
      expect(fs.existsSync(lockPath)).toBe(false);
    });

    it('should detect active lock from current process', async () => {
      await manager.init();
      await manager.createLock();

      const check = await manager.checkLock();
      expect(check.locked).toBe(true);
      expect(check.stale).toBe(false);
      expect(check.pid).toBe(process.pid);

      await manager.releaseLock();
    });

    it('should detect stale lock from dead process', async () => {
      await manager.init();

      // Write lock with a PID that doesn't exist
      const lockPath = path.join(tmpDir, '.tac', 'lock.json');
      fs.writeFileSync(lockPath, JSON.stringify({
        pid: 999999,
        timestamp: new Date().toISOString(),
      }));

      const check = await manager.checkLock();
      expect(check.locked).toBe(true);
      expect(check.stale).toBe(true);
    });

    it('should report no lock when none exists', async () => {
      await manager.init();
      const check = await manager.checkLock();
      expect(check.locked).toBe(false);
    });
  });

  describe('heartbeat', () => {
    it('should write heartbeat file', async () => {
      await manager.init();
      manager.writeHeartbeat();

      const hbPath = path.join(tmpDir, '.tac', 'heartbeat');
      expect(fs.existsSync(hbPath)).toBe(true);

      const hb = JSON.parse(fs.readFileSync(hbPath, 'utf-8'));
      expect(hb.pid).toBe(process.pid);
      expect(hb.timestamp).toBeTruthy();
    });

    it('should detect fresh heartbeat', async () => {
      await manager.init();
      manager.writeHeartbeat();

      const check = manager.checkHeartbeat();
      expect(check.exists).toBe(true);
      expect(check.stale).toBe(false);
    });

    it('should detect stale heartbeat (>60s old)', async () => {
      await manager.init();

      const hbPath = path.join(tmpDir, '.tac', 'heartbeat');
      const oldTime = new Date(Date.now() - 120_000).toISOString();
      fs.writeFileSync(hbPath, JSON.stringify({ pid: process.pid, timestamp: oldTime }));

      const check = manager.checkHeartbeat();
      expect(check.exists).toBe(true);
      expect(check.stale).toBe(true);
    });

    it('should report no heartbeat when file missing', async () => {
      await manager.init();
      const check = manager.checkHeartbeat();
      expect(check.exists).toBe(false);
    });
  });
});
