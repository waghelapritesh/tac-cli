export interface FeatureContext {
  featureId: string;
  decisions: { question: string; answer: string }[];
  designChoices: { name: string; reason: string }[];
  notes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LockInfo {
  pid: number;
  timestamp: string;
  featureId?: string;
}

export interface HeartbeatInfo {
  pid: number;
  timestamp: string;
}

export const TAC_DIRS = [
  'history',
  'context',
  'sketches',
  'screenshots',
] as const;

export const TAC_FILES = [
  'state.json',
  'costs.json',
  'learnings.json',
  'seeds.json',
] as const;
