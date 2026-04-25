import fs from 'fs';
import path from 'path';
import type { TokenUsage, CostRecord, BudgetConfig, BudgetResult, CostSummary } from './types.js';

export class CostTracker {
  private records: CostRecord[] = [];
  private costsPath: string;
  private budget: BudgetConfig;

  constructor(stateDir: string = '.tac', budget: BudgetConfig = {}) {
    this.costsPath = path.join(stateDir, 'costs.json');
    this.budget = budget;
    this.load();
  }

  record(featureId: string, stage: string, usage: TokenUsage): void {
    const record: CostRecord = {
      featureId,
      stage,
      usage,
      timestamp: new Date().toISOString(),
    };
    this.records.push(record);
    this.save();
  }

  getFeatureCost(featureId: string): CostSummary {
    const featureRecords = this.records.filter(r => r.featureId === featureId);
    return this.summarize(featureRecords);
  }

  getDailyCost(date?: string): CostSummary {
    const targetDate = date ?? new Date().toISOString().slice(0, 10);
    const dailyRecords = this.records.filter(r => r.timestamp.slice(0, 10) === targetDate);
    return this.summarize(dailyRecords);
  }

  getMonthlyCost(month?: string): CostSummary {
    const targetMonth = month ?? new Date().toISOString().slice(0, 7);
    const monthlyRecords = this.records.filter(r => r.timestamp.slice(0, 7) === targetMonth);
    return this.summarize(monthlyRecords);
  }

  checkBudget(featureId: string): BudgetResult {
    // Check per-feature budget
    if (this.budget.perFeatureCents !== undefined) {
      const featureCost = this.getFeatureCost(featureId);
      if (featureCost.totalCents >= this.budget.perFeatureCents) {
        return {
          allowed: false,
          reason: `Feature budget exceeded: $${(featureCost.totalCents / 100).toFixed(2)} >= $${(this.budget.perFeatureCents / 100).toFixed(2)}`,
          currentCents: featureCost.totalCents,
          limitCents: this.budget.perFeatureCents,
        };
      }
    }

    // Check daily budget
    if (this.budget.dailyCents !== undefined) {
      const dailyCost = this.getDailyCost();
      if (dailyCost.totalCents >= this.budget.dailyCents) {
        return {
          allowed: false,
          reason: `Daily budget exceeded: $${(dailyCost.totalCents / 100).toFixed(2)} >= $${(this.budget.dailyCents / 100).toFixed(2)}`,
          currentCents: dailyCost.totalCents,
          limitCents: this.budget.dailyCents,
        };
      }
    }

    // Check monthly budget
    if (this.budget.monthlyCents !== undefined) {
      const monthlyCost = this.getMonthlyCost();
      if (monthlyCost.totalCents >= this.budget.monthlyCents) {
        return {
          allowed: false,
          reason: `Monthly budget exceeded: $${(monthlyCost.totalCents / 100).toFixed(2)} >= $${(this.budget.monthlyCents / 100).toFixed(2)}`,
          currentCents: monthlyCost.totalCents,
          limitCents: this.budget.monthlyCents,
        };
      }
    }

    return { allowed: true, currentCents: 0, limitCents: 0 };
  }

  getAllRecords(): CostRecord[] {
    return [...this.records];
  }

  getUniqueFeatureIds(): string[] {
    return [...new Set(this.records.map(r => r.featureId))];
  }

  private summarize(records: CostRecord[]): CostSummary {
    const byStage: CostSummary['byStage'] = {};

    let totalCents = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    for (const r of records) {
      totalCents += r.usage.costCents;
      totalInputTokens += r.usage.inputTokens;
      totalOutputTokens += r.usage.outputTokens;

      if (!byStage[r.stage]) {
        byStage[r.stage] = {
          totalCents: 0,
          totalInputTokens: 0,
          totalOutputTokens: 0,
          callCount: 0,
          primaryModel: r.usage.model,
        };
      }
      const s = byStage[r.stage];
      s.totalCents += r.usage.costCents;
      s.totalInputTokens += r.usage.inputTokens;
      s.totalOutputTokens += r.usage.outputTokens;
      s.callCount++;
    }

    return {
      totalCents,
      totalInputTokens,
      totalOutputTokens,
      callCount: records.length,
      byStage,
    };
  }

  private load(): void {
    try {
      if (fs.existsSync(this.costsPath)) {
        const raw = fs.readFileSync(this.costsPath, 'utf-8');
        this.records = JSON.parse(raw);
      }
    } catch {
      this.records = [];
    }
  }

  private save(): void {
    const dir = path.dirname(this.costsPath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.costsPath, JSON.stringify(this.records, null, 2), 'utf-8');
  }
}
