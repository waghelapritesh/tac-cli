import fs from 'fs';
import path from 'path';
import { SessionManager } from './manager.js';
import type { PipelineState } from '../pipeline/types.js';

export interface CrashDetectResult {
  crashed: boolean;
  reason?: string;
}

export interface RecoveryInfo {
  featureId: string;
  description: string;
  lastStage: string;
  mode: string;
  stageData: Record<string, any>;
  startedAt: string;
  updatedAt: string;
}

export interface RecoveryOptions {
  canResume: boolean;
  featureId?: string;
  lastStage?: string;
  options: ('resume' | 'restart' | 'abort')[];
}

export class RecoveryManager {
  private projectPath: string;
  private tacDir: string;
  private session: SessionManager;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    this.tacDir = path.join(projectPath, '.tac');
    this.session = new SessionManager(projectPath);
  }

  async detectCrash(): Promise<CrashDetectResult> {
    if (!fs.existsSync(this.tacDir)) {
      return { crashed: false };
    }

    const lockCheck = await this.session.checkLock();
    if (!lockCheck.locked) {
      return { crashed: false };
    }

    const hbCheck = this.session.checkHeartbeat();

    // Crash = stale heartbeat + existing lock (from dead process)
    if (hbCheck.exists && hbCheck.stale && lockCheck.stale) {
      return {
        crashed: true,
        reason: `Stale heartbeat detected (${Math.round((hbCheck.ageMs || 0) / 1000)}s old) with stale lock from PID ${lockCheck.pid}`,
      };
    }

    // Lock exists but heartbeat missing + process dead = crash
    if (!hbCheck.exists && lockCheck.stale) {
      return {
        crashed: true,
        reason: `No heartbeat found with stale lock from PID ${lockCheck.pid}`,
      };
    }

    return { crashed: false };
  }

  async getRecoveryInfo(): Promise<RecoveryInfo | null> {
    const statePath = path.join(this.tacDir, 'state.json');
    if (!fs.existsSync(statePath)) return null;

    try {
      const raw = fs.readFileSync(statePath, 'utf-8');
      const state = JSON.parse(raw) as PipelineState;
      return {
        featureId: state.featureId || '',
        description: state.description || '',
        lastStage: state.stage,
        mode: state.mode || 'full',
        stageData: state.stageData || {},
        startedAt: state.startedAt || '',
        updatedAt: state.updatedAt || '',
      };
    } catch {
      return null;
    }
  }

  async recover(): Promise<RecoveryOptions> {
    const info = await this.getRecoveryInfo();

    // Clean stale lock
    const lockCheck = await this.session.checkLock();
    if (lockCheck.locked && lockCheck.stale) {
      await this.session.releaseLock();
    }

    // Clean stale heartbeat
    this.session.removeHeartbeat();

    if (!info || info.lastStage === 'IDLE' || info.lastStage === 'DONE') {
      return {
        canResume: false,
        options: ['restart', 'abort'],
      };
    }

    return {
      canResume: true,
      featureId: info.featureId,
      lastStage: info.lastStage,
      options: ['resume', 'restart', 'abort'],
    };
  }
}
