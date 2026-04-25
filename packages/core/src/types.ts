/** Pipeline stages */
export type Stage = 'INIT' | 'THINK' | 'SAFE' | 'AUTO' | 'SHIP';
export type ThinkSubstage = 'ASK' | 'DESIGN';

/** Feature state persisted to .tac/state.json */
export interface FeatureState {
  feature: string;
  stage: Stage;
  substage?: ThinkSubstage | string;
  checkpoint: {
    completedTasks: string[];
    pendingTasks: string[];
    failedTasks: string[];
    lastCommit?: string;
    costUsd: number;
    retryCount: number;
  };
  createdAt: string;
  updatedAt: string;
}

/** Project config persisted to .tac/project.json */
export interface ProjectConfig {
  name: string;
  stack: string;
  stackProfile: StackProfile;
  provider: string;
  modelProfile: ModelProfile;
  createdAt: string;
}

/** Stack profile loaded from stacks/*.json */
export interface StackProfile {
  name: string;
  extends?: string;
  scaffold: {
    appDir: string;
    templates?: string;
    deploy?: string;
  };
  safety: {
    frozenPaths: string[];
    corePages: string[];
    neverDo: string[];
  };
  deploy: {
    method: string;
    host?: string;
    port?: number;
    services: string[];
  };
  patterns: {
    apiStyle?: string;
    testStyle?: string;
    [key: string]: string | undefined;
  };
}

/** Model routing profile */
export type ModelProfile = 'quality' | 'balanced' | 'fast';

/** Parsed workflow definition from markdown frontmatter */
export interface WorkflowConfig {
  stage: string;
  description: string;
  tools: string[];
  maxTurns: number;
  output: string;
  next?: string;
  systemPrompt: string;
}
