import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FeatureState, ProjectConfig, Stage } from './types.js';

export class StateManager {
  private tacDir: string;
  constructor(private projectRoot: string) { this.tacDir = join(projectRoot, '.tac'); }

  init(): void {
    mkdirSync(join(this.tacDir, 'history'), { recursive: true });
    mkdirSync(join(this.tacDir, 'backups'), { recursive: true });
  }

  isInitialized(): boolean { return existsSync(this.tacDir); }

  saveProject(partial: { name: string; stack: string; provider: string }): void {
    const config: ProjectConfig = {
      ...partial,
      stackProfile: { name: partial.stack, scaffold: { appDir: '' }, safety: { frozenPaths: [], corePages: [], neverDo: [] }, deploy: { method: '', services: [] }, patterns: {} },
      modelProfile: 'balanced',
      createdAt: new Date().toISOString(),
    };
    writeFileSync(join(this.tacDir, 'project.json'), JSON.stringify(config, null, 2));
  }

  loadProject(): ProjectConfig | null {
    const path = join(this.tacDir, 'project.json');
    if (!existsSync(path)) return null;
    return JSON.parse(readFileSync(path, 'utf-8'));
  }

  createFeature(featureId: string): void {
    const state: FeatureState = {
      feature: featureId, stage: 'INIT',
      checkpoint: { completedTasks: [], pendingTasks: [], failedTasks: [], costUsd: 0, retryCount: 0 },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    writeFileSync(join(this.tacDir, 'state.json'), JSON.stringify(state, null, 2));
    mkdirSync(join(this.tacDir, 'history', featureId), { recursive: true });
  }

  loadFeature(): FeatureState | null {
    const path = join(this.tacDir, 'state.json');
    if (!existsSync(path)) return null;
    return JSON.parse(readFileSync(path, 'utf-8'));
  }

  updateStage(stage: Stage, substage?: string): void {
    const state = this.loadFeature();
    if (!state) throw new Error('No active feature');
    state.stage = stage;
    state.substage = substage;
    state.updatedAt = new Date().toISOString();
    writeFileSync(join(this.tacDir, 'state.json'), JSON.stringify(state, null, 2));
  }

  saveStageOutput(featureId: string, stageName: string, content: string): void {
    const dir = join(this.tacDir, 'history', featureId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${stageName}.md`), content);
  }
}
