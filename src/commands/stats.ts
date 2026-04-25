import { CostTracker } from '../costs/tracker.js';
import type { CostSummary } from '../costs/types.js';

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatTokens(tokens: number): string {
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(0)}K`;
  return `${tokens}`;
}

function formatStageLine(stage: string, data: CostSummary['byStage'][string]): string {
  const cost = formatCents(data.totalCents);
  const tokens = formatTokens(data.totalInputTokens + data.totalOutputTokens);
  return `  ${stage.padEnd(8)} ${cost.padStart(7)} (${data.callCount} call${data.callCount !== 1 ? 's' : ''}, ${tokens} tokens, ${data.primaryModel})`;
}

export function formatStats(tracker: CostTracker): string {
  const lines: string[] = ['TAC Stats', ''];

  const featureIds = tracker.getUniqueFeatureIds();
  if (featureIds.length === 0) {
    lines.push('No cost data recorded yet.');
    return lines.join('\n');
  }

  // Per-feature breakdown
  for (const featureId of featureIds) {
    const summary = tracker.getFeatureCost(featureId);
    lines.push(`Feature: ${featureId}`);

    const stageOrder = ['ASK', 'DESIGN', 'SAFE', 'AUTO', 'SHIP'];
    for (const stage of stageOrder) {
      if (summary.byStage[stage]) {
        lines.push(formatStageLine(stage, summary.byStage[stage]));
      }
    }
    // Any stages not in the standard order
    for (const stage of Object.keys(summary.byStage)) {
      if (!stageOrder.includes(stage)) {
        lines.push(formatStageLine(stage, summary.byStage[stage]));
      }
    }

    lines.push(`  Total:   ${formatCents(summary.totalCents).padStart(7)}`);
    lines.push('');
  }

  // Daily summary
  const daily = tracker.getDailyCost();
  const dailyTokens = formatTokens(daily.totalInputTokens + daily.totalOutputTokens);
  const dailyFeatures = new Set(
    tracker.getAllRecords()
      .filter(r => r.timestamp.slice(0, 10) === new Date().toISOString().slice(0, 10))
      .map(r => r.featureId)
  ).size;
  lines.push(`Today:      ${formatCents(daily.totalCents)} (${dailyFeatures} feature${dailyFeatures !== 1 ? 's' : ''}, ${dailyTokens} tokens)`);

  // Monthly summary
  const monthly = tracker.getMonthlyCost();
  const monthlyTokens = formatTokens(monthly.totalInputTokens + monthly.totalOutputTokens);
  const monthlyFeatures = new Set(
    tracker.getAllRecords()
      .filter(r => r.timestamp.slice(0, 7) === new Date().toISOString().slice(0, 7))
      .map(r => r.featureId)
  ).size;
  lines.push(`This month: ${formatCents(monthly.totalCents)} (${monthlyFeatures} feature${monthlyFeatures !== 1 ? 's' : ''}, ${monthlyTokens} tokens)`);

  // Feature counts
  const allRecords = tracker.getAllRecords();
  const features = [...new Set(allRecords.map(r => r.featureId))];
  lines.push('');
  lines.push(`Features: ${features.length} total`);

  return lines.join('\n');
}

export async function runStats(stateDir: string = '.tac'): Promise<string> {
  const tracker = new CostTracker(stateDir);
  return formatStats(tracker);
}
