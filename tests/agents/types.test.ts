import { describe, it, expect } from 'vitest';
import type { AgentTask, Wave, ExecutionPlan, AgentContext } from '../../src/agents/types.js';

describe('Agent Types', () => {
  it('should create an AgentTask', () => {
    const task: AgentTask = {
      id: 'task-1',
      description: 'Create user model',
      files: {
        create: ['src/models/user.ts'],
        modify: [],
        test: ['tests/models/user.test.ts'],
      },
      dependencies: [],
      status: 'pending',
    };

    expect(task.id).toBe('task-1');
    expect(task.status).toBe('pending');
    expect(task.files.create).toContain('src/models/user.ts');
    expect(task.files.test).toHaveLength(1);
    expect(task.dependencies).toHaveLength(0);
    expect(task.output).toBeUndefined();
    expect(task.error).toBeUndefined();
  });

  it('should create an AgentTask with output and error', () => {
    const task: AgentTask = {
      id: 'task-2',
      description: 'Create API route',
      files: { create: ['src/routes/users.ts'], modify: [], test: [] },
      dependencies: ['task-1'],
      status: 'failed',
      output: 'Started creating route...',
      error: 'TypeScript compilation error',
    };

    expect(task.status).toBe('failed');
    expect(task.output).toBe('Started creating route...');
    expect(task.error).toBe('TypeScript compilation error');
    expect(task.dependencies).toEqual(['task-1']);
  });

  it('should create a Wave', () => {
    const wave: Wave = {
      number: 1,
      tasks: [
        {
          id: 'task-1',
          description: 'Create types',
          files: { create: ['src/types.ts'], modify: [], test: [] },
          dependencies: [],
          status: 'pending',
        },
        {
          id: 'task-2',
          description: 'Create utils',
          files: { create: ['src/utils.ts'], modify: [], test: [] },
          dependencies: [],
          status: 'pending',
        },
      ],
      status: 'pending',
    };

    expect(wave.number).toBe(1);
    expect(wave.tasks).toHaveLength(2);
    expect(wave.status).toBe('pending');
  });

  it('should create an ExecutionPlan', () => {
    const plan: ExecutionPlan = {
      featureId: 'add-auth-abc123',
      waves: [
        {
          number: 1,
          tasks: [{
            id: 'task-1',
            description: 'Create types',
            files: { create: ['src/types.ts'], modify: [], test: [] },
            dependencies: [],
            status: 'pending',
          }],
          status: 'pending',
        },
        {
          number: 2,
          tasks: [{
            id: 'task-2',
            description: 'Create service',
            files: { create: ['src/service.ts'], modify: [], test: [] },
            dependencies: ['task-1'],
            status: 'pending',
          }],
          status: 'pending',
        },
      ],
      totalTasks: 2,
    };

    expect(plan.featureId).toBe('add-auth-abc123');
    expect(plan.waves).toHaveLength(2);
    expect(plan.totalTasks).toBe(2);
    expect(plan.waves[0].number).toBe(1);
    expect(plan.waves[1].number).toBe(2);
  });

  it('should create an AgentContext', () => {
    const ctx: AgentContext = {
      workDir: '/project',
      featureId: 'add-auth',
      spec: '# Design Spec\n...',
      stackProfile: 'TypeScript + Node.js',
      learnings: ['Use vitest for testing', 'Follow existing patterns'],
    };

    expect(ctx.workDir).toBe('/project');
    expect(ctx.featureId).toBe('add-auth');
    expect(ctx.spec).toContain('Design Spec');
    expect(ctx.stackProfile).toBe('TypeScript + Node.js');
    expect(ctx.learnings).toHaveLength(2);
  });
});
