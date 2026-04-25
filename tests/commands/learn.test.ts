import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { LearningsEngine } from '../../src/learnings/engine.js';
import { formatLearningsList, addLearning, removeLearning, runLearn } from '../../src/commands/learn.js';

describe('Learn Command', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-learn-cmd-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should format empty learnings list', () => {
    const engine = new LearningsEngine(tmpDir);
    const output = formatLearningsList(engine);
    expect(output).toContain('No learnings recorded yet');
  });

  it('should format learnings grouped by type', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('validate input', 'gotcha', 'safe');
    engine.add('use strict mode', 'preference', 'manual');

    const output = formatLearningsList(engine);
    expect(output).toContain('GOTCHAS:');
    expect(output).toContain('PREFERENCES:');
    expect(output).toContain('validate input');
    expect(output).toContain('use strict mode');
  });

  it('should add a learning', () => {
    const engine = new LearningsEngine(tmpDir);
    const result = addLearning(engine, 'Test lesson');
    expect(result).toContain('Added learning');
    expect(engine.list()).toHaveLength(1);
  });

  it('should remove a learning', () => {
    const engine = new LearningsEngine(tmpDir);
    const learning = engine.add('temp', 'pattern', 'test');
    const result = removeLearning(engine, learning.id);
    expect(result).toContain('Removed');
    expect(engine.list()).toHaveLength(0);
  });

  it('should handle remove of non-existent ID', () => {
    const engine = new LearningsEngine(tmpDir);
    const result = removeLearning(engine, 'nonexistent');
    expect(result).toContain('not found');
  });

  it('should run learn list via runLearn', async () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('test lesson', 'pattern', 'test');

    const output = await runLearn(['list'], tmpDir);
    expect(output).toContain('test lesson');
  });

  it('should run learn add via runLearn', async () => {
    const output = await runLearn(['add', 'new', 'lesson', 'here'], tmpDir);
    expect(output).toContain('Added learning');

    const engine = new LearningsEngine(tmpDir);
    expect(engine.list()[0].lesson).toBe('new lesson here');
  });

  it('should run learn remove via runLearn', async () => {
    const engine = new LearningsEngine(tmpDir);
    const learning = engine.add('to remove', 'pattern', 'test');

    const output = await runLearn(['remove', learning.id], tmpDir);
    expect(output).toContain('Removed');
  });

  it('should default to list when no action', async () => {
    const output = await runLearn([], tmpDir);
    expect(output).toContain('No learnings recorded yet');
  });
});
