import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { CostTracker } from '../../src/costs/tracker.js';
import { formatStats, runStats } from '../../src/commands/stats.js';

describe('Stats Command', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-stats-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should format stats with feature breakdown', () => {
    const tracker = new CostTracker(tmpDir);
    tracker.record('add-payments', 'ASK', {
      inputTokens: 3000,
      outputTokens: 3000,
      model: 'claude-opus',
      costCents: 12,
    });
    tracker.record('add-payments', 'DESIGN', {
      inputTokens: 10000,
      outputTokens: 4000,
      model: 'claude-opus',
      costCents: 28,
    });

    const output = formatStats(tracker);
    expect(output).toContain('TAC Stats');
    expect(output).toContain('Feature: add-payments');
    expect(output).toContain('ASK');
    expect(output).toContain('DESIGN');
    expect(output).toContain('$0.40'); // Total: 12 + 28 = 40 cents
    expect(output).toContain('Today:');
    expect(output).toContain('This month:');
  });

  it('should handle empty cost data', () => {
    const tracker = new CostTracker(tmpDir);
    const output = formatStats(tracker);
    expect(output).toContain('TAC Stats');
    expect(output).toContain('No cost data recorded yet.');
  });

  it('should run stats from stateDir', async () => {
    const tracker = new CostTracker(tmpDir);
    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-haiku',
      costCents: 1,
    });

    const output = await runStats(tmpDir);
    expect(output).toContain('feat-1');
    expect(output).toContain('ASK');
  });

  it('should show multiple features', () => {
    const tracker = new CostTracker(tmpDir);
    tracker.record('feat-1', 'ASK', {
      inputTokens: 1000,
      outputTokens: 500,
      model: 'claude-opus',
      costCents: 5,
    });
    tracker.record('feat-2', 'DESIGN', {
      inputTokens: 2000,
      outputTokens: 1000,
      model: 'gpt-4o',
      costCents: 3,
    });

    const output = formatStats(tracker);
    expect(output).toContain('Feature: feat-1');
    expect(output).toContain('Feature: feat-2');
    expect(output).toContain('Features: 2 total');
  });
});
