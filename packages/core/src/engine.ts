import type { Stage } from './types.js';

const VALID_TRANSITIONS: Record<Stage, Stage[]> = {
  INIT: ['THINK'],
  THINK: ['SAFE'],
  SAFE: ['AUTO', 'THINK'],
  AUTO: ['SHIP', 'SAFE'],
  SHIP: [],
};

export class PipelineEngine {
  private _stage: Stage = 'INIT';
  private _substage?: string;

  constructor(public readonly featureId: string) {}

  get currentStage(): Stage { return this._stage; }
  get currentSubstage(): string | undefined { return this._substage; }

  transitionTo(stage: Stage, substage?: string): void {
    if (stage === this._stage) { this._substage = substage; return; }
    const allowed = VALID_TRANSITIONS[this._stage];
    if (!allowed.includes(stage)) throw new Error(`Invalid transition: ${this._stage} → ${stage}. Allowed: ${allowed.join(', ')}`);
    this._stage = stage;
    this._substage = substage;
  }

  static stagesFor(command: 'new' | 'think' | 'build' | 'safe'): Stage[] {
    switch (command) {
      case 'new': return ['THINK', 'SAFE', 'AUTO', 'SHIP'];
      case 'think': return ['THINK'];
      case 'build': return ['THINK', 'SAFE', 'AUTO', 'SHIP'];
      case 'safe': return ['SAFE'];
    }
  }
}
