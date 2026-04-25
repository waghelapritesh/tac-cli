import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { TrackedRouter } from '../../src/costs/middleware.js';
import { CostTracker } from '../../src/costs/tracker.js';
import { MockProvider } from '../../src/providers/mock.js';

describe('TrackedRouter', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-tracked-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should record costs after send()', async () => {
    const mock = new MockProvider('Hello response');
    const tracker = new CostTracker(tmpDir);
    const tracked = new TrackedRouter(mock, tracker, 'feat-1', 'ASK');

    await tracked.send({
      messages: [{ role: 'user', content: 'test' }],
      model: 'mock-model',
    });

    const records = tracker.getAllRecords();
    expect(records).toHaveLength(1);
    expect(records[0].featureId).toBe('feat-1');
    expect(records[0].stage).toBe('ASK');
    expect(records[0].usage.inputTokens).toBe(10);
    expect(records[0].usage.model).toBe('mock-model');
  });

  it('should delegate to inner provider', async () => {
    const mock = new MockProvider('Delegated response');
    const tracker = new CostTracker(tmpDir);
    const tracked = new TrackedRouter(mock, tracker, 'feat-1', 'DESIGN');

    const response = await tracked.send({
      messages: [{ role: 'user', content: 'test' }],
      model: 'mock-model',
    });

    expect(response.text).toBe('Delegated response');
  });

  it('should record costs after stream()', async () => {
    const mock = new MockProvider('stream test words');
    const tracker = new CostTracker(tmpDir);
    const tracked = new TrackedRouter(mock, tracker, 'feat-1', 'ASK');

    const chunks: string[] = [];
    for await (const chunk of tracked.stream({
      messages: [{ role: 'user', content: 'test' }],
      model: 'mock-model',
    })) {
      if (chunk.text) chunks.push(chunk.text);
    }

    expect(chunks.join('')).toBe('stream test words');
    const records = tracker.getAllRecords();
    expect(records).toHaveLength(1);
    expect(records[0].stage).toBe('ASK');
  });

  it('should track multiple calls across stages', async () => {
    const mock = new MockProvider('response');
    const tracker = new CostTracker(tmpDir);
    const tracked = new TrackedRouter(mock, tracker, 'feat-1', 'ASK');

    await tracked.send({ messages: [{ role: 'user', content: 'q1' }], model: 'mock' });

    tracked.setStage('DESIGN');
    await tracked.send({ messages: [{ role: 'user', content: 'q2' }], model: 'mock' });
    await tracked.send({ messages: [{ role: 'user', content: 'q3' }], model: 'mock' });

    const summary = tracker.getFeatureCost('feat-1');
    expect(summary.callCount).toBe(3);
    expect(summary.byStage['ASK'].callCount).toBe(1);
    expect(summary.byStage['DESIGN'].callCount).toBe(2);
  });

  it('should preserve provider name', () => {
    const mock = new MockProvider('test');
    const tracker = new CostTracker(tmpDir);
    const tracked = new TrackedRouter(mock, tracker, 'feat-1', 'ASK');
    expect(tracked.name).toBe('mock');
  });
});
