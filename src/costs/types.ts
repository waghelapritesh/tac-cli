export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  model: string;
  costCents: number;
}

export interface CostRecord {
  featureId: string;
  stage: string;
  usage: TokenUsage;
  timestamp: string;
}

export interface BudgetConfig {
  perFeatureCents?: number;
  dailyCents?: number;
  monthlyCents?: number;
}

export interface BudgetResult {
  allowed: boolean;
  reason?: string;
  currentCents: number;
  limitCents: number;
}

export interface CostSummary {
  totalCents: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  callCount: number;
  byStage: Record<string, {
    totalCents: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    callCount: number;
    primaryModel: string;
  }>;
}

/**
 * Pricing table: cents per 1K tokens.
 */
export const MODEL_PRICING: Record<string, { inputPer1K: number; outputPer1K: number }> = {
  'claude-opus': { inputPer1K: 1.5, outputPer1K: 7.5 },
  'claude-sonnet': { inputPer1K: 0.3, outputPer1K: 1.5 },
  'claude-haiku': { inputPer1K: 0.08, outputPer1K: 0.4 },
  'gpt-4o': { inputPer1K: 0.25, outputPer1K: 1.0 },
  'gpt-4o-mini': { inputPer1K: 0.015, outputPer1K: 0.06 },
  'gemini-pro': { inputPer1K: 0.125, outputPer1K: 0.5 },
  'ollama': { inputPer1K: 0, outputPer1K: 0 },
};

/**
 * Calculate cost in cents for a given model and token counts.
 */
export function calculateCost(model: string, inputTokens: number, outputTokens: number): number {
  // Find the matching pricing key (prefix match)
  const pricingKey = Object.keys(MODEL_PRICING).find(key => model.toLowerCase().includes(key));
  if (!pricingKey) return 0;

  const pricing = MODEL_PRICING[pricingKey];
  const inputCost = (inputTokens / 1000) * pricing.inputPer1K;
  const outputCost = (outputTokens / 1000) * pricing.outputPer1K;
  return Math.round((inputCost + outputCost) * 100) / 100; // round to 2 decimals
}
