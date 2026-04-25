import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { CostTracker } from '../../src/costs/tracker.js';
import { calculateCost } from '../../src/costs/types.js';

describe('CostTracker', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-cost-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should record and retrieve usage by feature', () => {
    const tracker = new CostTracker(tmpDir);
    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 5.25,
    });
    tracker.record('feat-1', 'DESIGN', {
      inputTokens: 2000,
      outputTokens: 1000,
      model: 'claude-opus',
      costCents: 10.5,
    });

    const summary = tracker.getFeatureCost('feat-1');
    expect(summary.totalCents).toBe(15.75);
    expect(summary.callCount).toBe(2);
    expect(summary.byStage['ASK'].callCount).toBe(1);
    expect(summary.byStage['DESIGN'].callCount).toBe(1);
    expect(summary.totalInputTokens).toBe(3000);
    expect(summary.totalOutputTokens).toBe(1500);
  });

  it('should aggregate daily costs', () => {
    const tracker = new CostTracker(tmpDir);
    const today = new Date().toISOString().slice(0, 10);

    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 5,
    });
    tracker.record('feat-2', 'ASK', {
      inputTokens: 2000,
      outputTokens: 1000,
      model: 'claude-sonnet',
      costCents: 2,
    });

    const daily = tracker.getDailyCost(today);
    expect(daily.totalCents).toBe(7);
    expect(daily.callCount).toBe(2);
  });

  it('should aggregate monthly costs', () => {
    const tracker = new CostTracker(tmpDir);
    const month = new Date().toISOString().slice(0, 7);

    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 10,
    });
    tracker.record('feat-1', 'DESIGN', {
      inputTokens: 500,
      outputTokens: 200,
      model: 'claude-haiku',
      costCents: 1,
    });

    const monthly = tracker.getMonthlyCost(month);
    expect(monthly.totalCents).toBe(11);
    expect(monthly.callCount).toBe(2);
  });

  it('should check per-feature budget', () => {
    const tracker = new CostTracker(tmpDir, { perFeatureCents: 10 });
    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 12,
    });

    const result = tracker.checkBudget('feat-1');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('Feature budget exceeded');
  });

  it('should check daily budget', () => {
    const tracker = new CostTracker(tmpDir, { dailyCents: 5 });
    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 6,
    });

    const result = tracker.checkBudget('feat-1');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('Daily budget exceeded');
  });

  it('should check monthly budget', () => {
    const tracker = new CostTracker(tmpDir, { monthlyCents: 3 });
    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 4,
    });

    const result = tracker.checkBudget('feat-1');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('Monthly budget exceeded');
  });

  it('should allow when within budget', () => {
    const tracker = new CostTracker(tmpDir, {
      perFeatureCents: 100,
      dailyCents: 500,
      monthlyCents: 5000,
    });
    tracker.record('feat-1', 'ASK', {
      inputTokens: 100,
      outputTokens: 50,
      model: 'claude-haiku',
      costCents: 0.5,
    });

    const result = tracker.checkBudget('feat-1');
    expect(result.allowed).toBe(true);
  });

  it('should persist and reload costs from disk', () => {
    const tracker1 = new CostTracker(tmpDir);
    tracker1.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 5,
    });

    // New instance should reload from disk
    const tracker2 = new CostTracker(tmpDir);
    const summary = tracker2.getFeatureCost('feat-1');
    expect(summary.totalCents).toBe(5);
    expect(summary.callCount).toBe(1);
  });

  it('should return empty summary for unknown feature', () => {
    const tracker = new CostTracker(tmpDir);
    const summary = tracker.getFeatureCost('nonexistent');
    expect(summary.totalCents).toBe(0);
    expect(summary.callCount).toBe(0);
    expect(Object.keys(summary.byStage)).toHaveLength(0);
  });
});

describe('calculateCost', () => {
  it('should calculate claude-opus cost', () => {
    const cost = calculateCost('claude-opus-4-20250514', 1000, 1000);
    // 1K * 1.5/1K + 1K * 7.5/1K = 1.5 + 7.5 = 9.0
    expect(cost).toBe(9);
  });

  it('should calculate claude-haiku cost', () => {
    const cost = calculateCost('claude-haiku-3-5-20241022', 10000, 5000);
    // 10K * 0.08/1K + 5K * 0.4/1K = 0.8 + 2.0 = 2.8
    expect(cost).toBe(2.8);
  });

  it('should return 0 for ollama', () => {
    const cost = calculateCost('ollama-llama3', 50000, 20000);
    expect(cost).toBe(0);
  });

  it('should return 0 for unknown model', () => {
    const cost = calculateCost('unknown-model-xyz', 1000, 1000);
    expect(cost).toBe(0);
  });

  it('should calculate gpt-4o cost', () => {
    const cost = calculateCost('gpt-4o', 2000, 1000);
    // 2K * 0.25/1K + 1K * 1.0/1K = 0.5 + 1.0 = 1.5
    expect(cost).toBe(1.5);
  });
});
