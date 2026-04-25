import fs from 'fs';
import path from 'path';
import { Stage, type PipelineState, STAGE_ORDER, getStopStage } from './types.js';

export class PipelineEngine {
  private state: PipelineState;
  private stateDir: string;

  constructor(stateDir: string = '.tac') {
    this.stateDir = stateDir;
    this.state = {
      featureId: '',
      description: '',
      stage: Stage.IDLE,
      mode: 'full',
      stageData: {},
      startedAt: '',
      updatedAt: '',
    };
  }

  async start(description: string, mode: 'full' | 'think'): Promise<void> {
    const now = new Date().toISOString();
    const featureId = this.generateId(description);

    this.state = {
      featureId,
      description,
      stage: Stage.ASK,
      mode,
      stageData: {},
      startedAt: now,
      updatedAt: now,
    };

    await this.saveState();
  }

  async advanceTo(stage: Stage): Promise<void> {
    const currentIdx = STAGE_ORDER.indexOf(this.state.stage);
    const nextIdx = STAGE_ORDER.indexOf(stage);

    if (nextIdx <= currentIdx) {
      throw new Error(`Cannot advance from ${this.state.stage} to ${stage}`);
    }

    // DONE is always allowed from any stage
    if (stage !== Stage.DONE) {
      const stopStage = getStopStage(this.state.mode);
      const stopIdx = STAGE_ORDER.indexOf(stopStage);

      // Check if we've reached the stop point for this mode
      if (nextIdx > stopIdx + 1) {
        throw new Error(`Cannot advance past ${stopStage} in ${this.state.mode} mode`);
      }
    }

    this.state.stage = stage;
    this.state.updatedAt = new Date().toISOString();
    await this.saveState();
  }

  async fail(reason: string): Promise<void> {
    this.state.stage = Stage.FAILED;
    this.state.stageData.failReason = reason;
    this.state.updatedAt = new Date().toISOString();
    await this.saveState();
  }

  getState(): PipelineState {
    return { ...this.state };
  }

  setStageData(key: string, value: any): void {
    this.state.stageData[key] = value;
  }

  async saveState(): Promise<void> {
    fs.mkdirSync(this.stateDir, { recursive: true });
    const statePath = path.join(this.stateDir, 'state.json');
    fs.writeFileSync(statePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  async loadState(): Promise<PipelineState | null> {
    const statePath = path.join(this.stateDir, 'state.json');
    if (!fs.existsSync(statePath)) return null;

    try {
      const raw = fs.readFileSync(statePath, 'utf-8');
      this.state = JSON.parse(raw) as PipelineState;
      return this.getState();
    } catch {
      return null;
    }
  }

  private generateId(description: string): string {
    const slug = description
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    const ts = Date.now().toString(36);
    return `${slug}-${ts}`;
  }
}
