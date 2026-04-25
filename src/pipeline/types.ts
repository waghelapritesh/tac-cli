export enum Stage {
  IDLE = 'IDLE',
  ASK = 'ASK',
  DESIGN = 'DESIGN',
  SAFE = 'SAFE',
  AUTO = 'AUTO',
  SHIP = 'SHIP',
  DONE = 'DONE',
  FAILED = 'FAILED',
}

export interface PipelineState {
  featureId: string;
  description: string;
  stage: Stage;
  mode: 'full' | 'think';
  stageData: Record<string, any>;
  startedAt: string;
  updatedAt: string;
}

export const STAGE_ORDER: Stage[] = [
  Stage.IDLE,
  Stage.ASK,
  Stage.DESIGN,
  Stage.SAFE,
  Stage.AUTO,
  Stage.SHIP,
  Stage.DONE,
];

/**
 * For 'think' mode, pipeline stops after DESIGN.
 * For 'full' mode, pipeline runs through SAFE (AUTO/SHIP come in Plan 3).
 */
export function getStopStage(mode: 'full' | 'think'): Stage {
  return mode === 'think' ? Stage.DESIGN : Stage.SAFE;
}
