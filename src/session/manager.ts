import fs from 'fs';
import path from 'path';
import type { FeatureContext, LockInfo, HeartbeatInfo } from './types.js';
import { TAC_DIRS, TAC_FILES } from './types.js';

export interface LockCheckResult {
  locked: boolean;
  stale: boolean;
  pid?: number;
}

export interface HeartbeatCheckResult {
  exists: boolean;
  stale: boolean;
  ageMs?: number;
}

const HEARTBEAT_STALE_MS = 60_000; // 60 seconds
const HEARTBEAT_INTERVAL_MS = 30_000; // 30 seconds

export class SessionManager {
  private projectPath: string;
  private tacDir: string;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    this.tacDir = path.join(projectPath, '.tac');
  }

  async init(): Promise<void> {
    // Create directories
    for (const dir of TAC_DIRS) {
      const dirPath = path.join(this.tacDir, dir);
      fs.mkdirSync(dirPath, { recursive: true });
    }

    // Create initial files (don't overwrite existing)
    for (const file of TAC_FILES) {
      const filePath = path.join(this.tacDir, file);
      if (!fs.existsSync(filePath)) {
        const initial = file === 'state.json'
          ? JSON.stringify({ stage: 'IDLE' }, null, 2)
          : JSON.stringify([], null, 2);
        fs.writeFileSync(filePath, initial, 'utf-8');
      }
    }
  }

  async saveContext(featureId: string, context: FeatureContext): Promise<void> {
    const contextDir = path.join(this.tacDir, 'context');
    fs.mkdirSync(contextDir, { recursive: true });

    // Save as markdown
    const md = this.contextToMarkdown(context);
    fs.writeFileSync(path.join(contextDir, `${featureId}.md`), md, 'utf-8');

    // Also save as JSON for reliable round-trip
    fs.writeFileSync(
      path.join(contextDir, `${featureId}.json`),
      JSON.stringify(context, null, 2),
      'utf-8',
    );
  }

  async loadContext(featureId: string): Promise<FeatureContext | null> {
    const jsonPath = path.join(this.tacDir, 'context', `${featureId}.json`);
    if (!fs.existsSync(jsonPath)) return null;

    try {
      const raw = fs.readFileSync(jsonPath, 'utf-8');
      return JSON.parse(raw) as FeatureContext;
    } catch {
      return null;
    }
  }

  async createLock(featureId?: string): Promise<void> {
    const lock: LockInfo = {
      pid: process.pid,
      timestamp: new Date().toISOString(),
      featureId,
    };
    const lockPath = path.join(this.tacDir, 'lock.json');
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2), 'utf-8');
  }

  async checkLock(): Promise<LockCheckResult> {
    const lockPath = path.join(this.tacDir, 'lock.json');
    if (!fs.existsSync(lockPath)) {
      return { locked: false, stale: false };
    }

    try {
      const raw = fs.readFileSync(lockPath, 'utf-8');
      const lock = JSON.parse(raw) as LockInfo;

      const isAlive = this.isProcessAlive(lock.pid);
      return {
        locked: true,
        stale: !isAlive,
        pid: lock.pid,
      };
    } catch {
      return { locked: false, stale: false };
    }
  }

  async releaseLock(): Promise<void> {
    const lockPath = path.join(this.tacDir, 'lock.json');
    if (fs.existsSync(lockPath)) {
      fs.unlinkSync(lockPath);
    }
  }

  writeHeartbeat(): void {
    const hb: HeartbeatInfo = {
      pid: process.pid,
      timestamp: new Date().toISOString(),
    };
    const hbPath = path.join(this.tacDir, 'heartbeat');
    fs.writeFileSync(hbPath, JSON.stringify(hb), 'utf-8');
  }

  startHeartbeat(): void {
    this.writeHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.writeHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);

    // Don't block process exit
    if (this.heartbeatTimer.unref) {
      this.heartbeatTimer.unref();
    }
  }

  stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  checkHeartbeat(): HeartbeatCheckResult {
    const hbPath = path.join(this.tacDir, 'heartbeat');
    if (!fs.existsSync(hbPath)) {
      return { exists: false, stale: false };
    }

    try {
      const raw = fs.readFileSync(hbPath, 'utf-8');
      const hb = JSON.parse(raw) as HeartbeatInfo;
      const ageMs = Date.now() - new Date(hb.timestamp).getTime();

      return {
        exists: true,
        stale: ageMs > HEARTBEAT_STALE_MS,
        ageMs,
      };
    } catch {
      return { exists: false, stale: false };
    }
  }

  removeHeartbeat(): void {
    const hbPath = path.join(this.tacDir, 'heartbeat');
    if (fs.existsSync(hbPath)) {
      fs.unlinkSync(hbPath);
    }
  }

  getTacDir(): string {
    return this.tacDir;
  }

  private contextToMarkdown(ctx: FeatureContext): string {
    const lines: string[] = [];
    lines.push(`# ${ctx.featureId}`);
    lines.push(`\nCreated: ${ctx.createdAt}`);
    lines.push(`Updated: ${ctx.updatedAt}`);

    if (ctx.decisions.length > 0) {
      lines.push('\n## Decisions');
      for (const d of ctx.decisions) {
        lines.push(`\n**Q:** ${d.question}`);
        lines.push(`**A:** ${d.answer}`);
      }
    }

    if (ctx.designChoices.length > 0) {
      lines.push('\n## Design Choices');
      for (const c of ctx.designChoices) {
        lines.push(`- **${c.name}**: ${c.reason}`);
      }
    }

    if (ctx.notes.length > 0) {
      lines.push('\n## Notes');
      for (const n of ctx.notes) {
        lines.push(`- ${n}`);
      }
    }

    return lines.join('\n') + '\n';
  }

  private isProcessAlive(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }
}
