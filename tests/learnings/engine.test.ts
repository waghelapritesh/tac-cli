import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { LearningsEngine } from '../../src/learnings/engine.js';

describe('LearningsEngine', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-learn-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should add and list learnings', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input', 'gotcha', 'SAFE stage');
    engine.add('Use TypeScript strict mode', 'preference', 'manual');

    const list = engine.list();
    expect(list).toHaveLength(2);
    expect(list[0].lesson).toBe('Always validate user input');
    expect(list[0].type).toBe('gotcha');
    expect(list[1].type).toBe('preference');
  });

  it('should remove learnings by ID', () => {
    const engine = new LearningsEngine(tmpDir);
    const learning = engine.add('temp learning', 'pattern', 'test');
    expect(engine.list()).toHaveLength(1);

    const removed = engine.remove(learning.id);
    expect(removed).toBe(true);
    expect(engine.list()).toHaveLength(0);
  });

  it('should return false when removing non-existent ID', () => {
    const engine = new LearningsEngine(tmpDir);
    expect(engine.remove('nonexistent')).toBe(false);
  });

  it('should filter learnings by keyword relevance', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input before database operations', 'gotcha', 'safe');
    engine.add('Use TypeScript strict mode for type safety', 'preference', 'manual');
    engine.add('API routes need authentication middleware', 'pattern', 'debug');

    const relevant = engine.getRelevant('validate input from user form');
    expect(relevant.length).toBeGreaterThan(0);
    expect(relevant[0].lesson).toContain('validate user input');
  });

  it('should return empty for irrelevant context', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input', 'gotcha', 'safe');

    const relevant = engine.getRelevant('deploy kubernetes cluster');
    expect(relevant).toHaveLength(0);
  });

  it('should return empty for blank context', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Some learning', 'pattern', 'test');
    expect(engine.getRelevant('')).toHaveLength(0);
    expect(engine.getRelevant('   ')).toHaveLength(0);
  });

  it('should inject relevant learnings into prompt', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input before saving', 'gotcha', 'safe');

    const original = 'You are a coding agent.';
    const result = engine.inject(original, 'validate user input in the form');

    expect(result).toContain('You are a coding agent.');
    expect(result).toContain('Learnings from Previous Tasks');
    expect(result).toContain('[gotcha] Always validate user input');
  });

  it('should increment appliedCount when injected', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input before saving', 'gotcha', 'safe');

    engine.inject('prompt', 'validate user input');
    const list = engine.list();
    expect(list[0].appliedCount).toBe(1);

    engine.inject('prompt', 'validate input from user');
    const list2 = engine.list();
    expect(list2[0].appliedCount).toBe(2);
  });

  it('should return original prompt when no relevant learnings', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Database optimization tips', 'pattern', 'test');

    const original = 'You are a coding agent.';
    const result = engine.inject(original, 'deploy kubernetes cluster');
    expect(result).toBe(original);
  });

  it('should persist and reload from disk', () => {
    const engine1 = new LearningsEngine(tmpDir);
    engine1.add('Persistent learning', 'pattern', 'test');

    const engine2 = new LearningsEngine(tmpDir);
    const list = engine2.list();
    expect(list).toHaveLength(1);
    expect(list[0].lesson).toBe('Persistent learning');
  });
});
