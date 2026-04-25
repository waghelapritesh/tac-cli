export type LearningType = 'pattern' | 'preference' | 'gotcha';

export interface Learning {
  id: string;
  type: LearningType;
  lesson: string;
  source: string;
  addedAt: string;
  appliedCount: number;
}
