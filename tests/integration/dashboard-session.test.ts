import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PipelineEventBus } from '../../src/agents/events.js';
import { DashboardManager } from '../../src/dashboard/manager.js';
import { TerminalDashboard } from '../../src/dashboard/components.js';
import { SessionManager } from '../../src/session/manager.js';
import { RecoveryManager } from '../../src/session/recovery.js';
import { StuckDetector } from '../../src/agents/stuck-detector.js';
import { PipelineEngine } from '../../src/pipeline/engine.js';
import { Stage } from '../../src/pipeline/types.js';

describe('Dashboard + Session Integration', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-integ-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('dashboard event flow', () => {
    it('should update dashboard state from pipeline events end-to-end', () => {
      const bus = new PipelineEventBus();
      const outputs: string[] = [];
      const manager = new DashboardManager(bus, (text) => outputs.push(text));

      manager.setFeature('Payment Module');
      manager.start();

      // Simulate full pipeline event sequence
      bus.emit('stage_start', { type: 'stage_start', stage: 'ASK' });
      bus.emit('stage_complete', { type: 'stage_complete', stage: 'ASK' });
      bus.emit('stage_start', { type: 'stage_start', stage: 'DESIGN' });
      bus.emit('wave_start', { type: 'wave_start', wave: 1, totalWaves: 3 });
      bus.emit('task_start', { type: 'task_start', taskId: 'task-1', description: 'Create types' });
      bus.emit('tool_call', { type: 'tool_call', tool: 'Read', params: { path: 'src/types.ts' } });
      bus.emit('ai_response', { type: 'ai_response', tokens: 500 });
      bus.emit('task_complete', { type: 'task_complete', taskId: 'task-1', success: true });
      bus.emit('wave_complete', { type: 'wave_complete', wave: 1, tasksCompleted: 1 });

      const state = manager.getState();
      expect(state.feature).toBe('Payment Module');
      expect(state.stage).toBe('DESIGN');
      expect(state.progress.current).toBe(1);
      expect(state.progress.total).toBe(3);
      expect(state.agents).toHaveLength(1);
      expect(state.agents[0].status).toBe('done');
      expect(state.cost.tokens).toBe(500);
      expect(outputs.length).toBeGreaterThan(0);

      manager.stop();
    });

    it('should render error events in dashboard', () => {
      const bus = new PipelineEventBus();
      let lastOutput = '';
      const manager = new DashboardManager(bus, (text) => { lastOutput = text; });

      manager.start();
      bus.emit('error', { type: 'error', message: 'Agent timed out' });

      const state = manager.getState();
      expect(state.logs).toContain('ERROR: Agent timed out');

      manager.stop();
    });
  });

  describe('crash simulation', () => {
    it('should detect crash from stale heartbeat and recover', async () => {
      const session = new SessionManager(tmpDir);
      await session.init();

      // Start a pipeline
      const tacDir = path.join(tmpDir, '.tac');
      const engine = new PipelineEngine(tacDir);
      await engine.start('checkout flow', 'full');
      await engine.advanceTo(Stage.DESIGN);
      await engine.advanceTo(Stage.SAFE);

      // Simulate crash: write stale heartbeat + lock from dead PID
      fs.writeFileSync(
        path.join(tacDir, 'heartbeat'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );
      fs.writeFileSync(
        path.join(tacDir, 'lock.json'),
        JSON.stringify({ pid: 999999, timestamp: new Date(Date.now() - 120_000).toISOString() }),
      );

      // Detect crash
      const recovery = new RecoveryManager(tmpDir);
      const crash = await recovery.detectCrash();
      expect(crash.crashed).toBe(true);

      // Get recovery info
      const info = await recovery.getRecoveryInfo();
      expect(info).not.toBeNull();
      expect(info!.lastStage).toBe('SAFE');
      expect(info!.description).toContain('checkout flow');

      // Recover
      const options = await recovery.recover();
      expect(options.canResume).toBe(true);
      expect(options.lastStage).toBe('SAFE');
      expect(options.options).toContain('resume');

      // Verify lock cleaned
      const lockCheck = await session.checkLock();
      expect(lockCheck.locked).toBe(false);
    });

    it('should not false-positive on clean shutdown', async () => {
      const session = new SessionManager(tmpDir);
      await session.init();

      // Simulate clean shutdown (no lock, no heartbeat)
      const recovery = new RecoveryManager(tmpDir);
      const crash = await recovery.detectCrash();
      expect(crash.crashed).toBe(false);
    });
  });

  describe('stuck detector with dashboard', () => {
    it('should detect stuck agent and report via events', () => {
      const bus = new PipelineEventBus();
      const detector = new StuckDetector();
      const manager = new DashboardManager(bus, () => {});
      manager.start();

      // Simulate agent making repeated identical calls
      const call = { tool: 'Read', params: { path: 'same.ts' }, timestamp: Date.now() };
      detector.check(call);
      detector.check(call);
      const result = detector.check(call);

      expect(result).toBe('stuck');

      // Report via event bus
      bus.emit('error', { type: 'error', message: 'Agent stuck: repeated Read calls' });
      const state = manager.getState();
      expect(state.logs.some(l => l.includes('stuck'))).toBe(true);

      manager.stop();
    });
  });

  describe('session + pipeline lifecycle', () => {
    it('should complete full lifecycle: init, lock, heartbeat, release', async () => {
      const session = new SessionManager(tmpDir);
      await session.init();

      // Acquire lock
      await session.createLock('test-feature');
      let lockCheck = await session.checkLock();
      expect(lockCheck.locked).toBe(true);

      // Start heartbeat
      session.writeHeartbeat();
      const hbCheck = session.checkHeartbeat();
      expect(hbCheck.exists).toBe(true);
      expect(hbCheck.stale).toBe(false);

      // Save context
      await session.saveContext('test-feature', {
        featureId: 'test-feature',
        decisions: [{ question: 'DB?', answer: 'PostgreSQL' }],
        designChoices: [],
        notes: ['Use pgvector'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // Load context
      const ctx = await session.loadContext('test-feature');
      expect(ctx).not.toBeNull();
      expect(ctx!.decisions[0].answer).toBe('PostgreSQL');

      // Release
      session.stopHeartbeat();
      session.removeHeartbeat();
      await session.releaseLock();

      lockCheck = await session.checkLock();
      expect(lockCheck.locked).toBe(false);
    });
  });
});
