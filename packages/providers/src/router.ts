import type { ModelProfile } from '@tac/core';

const MODEL_MAP: Record<string, Record<ModelProfile, string>> = {
  anthropic: {
    quality: 'claude-opus-4-6',
    balanced: 'claude-sonnet-4-6',
    fast: 'claude-haiku-4-5-20251001',
  },
};

export function resolveModel(providerId: string, profile: ModelProfile | string): string {
  const providerModels = MODEL_MAP[providerId];
  if (!providerModels) return profile;
  return providerModels[profile as ModelProfile] ?? providerModels.balanced;
}

export function stageProfile(stage: string): ModelProfile {
  switch (stage) {
    case 'DESIGN':
    case 'SAFE':
      return 'quality';
    case 'ASK':
    case 'AUTO':
    case 'SHIP':
    default:
      return 'balanced';
  }
}
