import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AgentRunner } from '../../src/agents/runner.js';
import { LearningsEngine } from '../../src/learnings/engine.js';
import { MockProvider } from '../../src/providers/mock.js';
import { ToolRegistry } from '../../src/tools/registry.js';
import type { AgentTask, AgentContext } from '../../src/agents/types.js';

describe('Agent Learnings Injection', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-agent-learn-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should inject relevant learnings into agent context', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input before database save', 'gotcha', 'SAFE stage');

    const context: AgentContext = {
      workDir: tmpDir,
      featureId: 'feat-1',
      spec: 'Build user registration form',
      stackProfile: 'TypeScript',
      learnings: [],
    };

    // Inject learnings into context
    const relevant = engine.getRelevant('validate user input form');
    context.learnings = relevant.map(l => `[${l.type}] ${l.lesson}`);

    expect(context.learnings.length).toBeGreaterThan(0);
    expect(context.learnings[0]).toContain('[gotcha]');
    expect(context.learnings[0]).toContain('validate user input');
  });

  it('should pass learnings through to agent runner via context', async () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Use strict TypeScript types for API responses', 'pattern', 'debug');

    const provider = new MockProvider('TASK_COMPLETE');
    const tools = new ToolRegistry();
    const runner = new AgentRunner(5);

    const task: AgentTask = {
      id: 'task-1',
      description: 'Create API endpoint with TypeScript types',
      files: { create: ['src/api.ts'] },
      dependencies: [],
      status: 'pending',
    };

    const relevant = engine.getRelevant(task.description);
    const learningStrings = relevant.map(l => `[${l.type}] ${l.lesson}`);

    const context: AgentContext = {
      workDir: tmpDir,
      featureId: 'feat-1',
      spec: 'Build API endpoint',
      stackProfile: 'TypeScript + Node.js',
      learnings: learningStrings,
    };

    const result = await runner.run(task, provider, tools, context);
    expect(result.success).toBe(true);

    // Verify the system prompt sent to provider contains the learnings
    const lastReq = provider.lastRequest;
    expect(lastReq).not.toBeNull();
    expect(lastReq!.system).toContain('[pattern] Use strict TypeScript types');
  });

  it('should increment appliedCount after injection', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Always validate user input before saving', 'gotcha', 'safe');

    expect(engine.list()[0].appliedCount).toBe(0);

    engine.inject('System prompt', 'validate user input');
    expect(engine.list()[0].appliedCount).toBe(1);
  });

  it('should not inject irrelevant learnings', () => {
    const engine = new LearningsEngine(tmpDir);
    engine.add('Database connection pooling is important', 'pattern', 'debug');

    const relevant = engine.getRelevant('Create a CSS animation for button hover');
    expect(relevant).toHaveLength(0);
  });
});
