import { describe, it, expect } from 'vitest';
import { PlanGenerator, parsePlanResponse } from '../../src/agents/planner.js';
import { MockProvider } from '../../src/providers/mock.js';
import type { ExecutionPlan } from '../../src/agents/types.js';

describe('parsePlanResponse', () => {
  it('should parse a plan response with tasks and dependencies', () => {
    const response = `TASK: task-1
DESCRIPTION: Create user model and types
CREATE: src/models/user.ts
TEST: tests/models/user.test.ts
DEPENDS: none

TASK: task-2
DESCRIPTION: Create user service
CREATE: src/services/user.ts
MODIFY: src/index.ts
TEST: tests/services/user.test.ts
DEPENDS: task-1

TASK: task-3
DESCRIPTION: Create user API routes
CREATE: src/routes/users.ts
TEST: tests/routes/users.test.ts
DEPENDS: task-1`;

    const tasks = parsePlanResponse(response);
    expect(tasks).toHaveLength(3);

    expect(tasks[0].id).toBe('task-1');
    expect(tasks[0].description).toBe('Create user model and types');
    expect(tasks[0].files.create).toContain('src/models/user.ts');
    expect(tasks[0].files.test).toContain('tests/models/user.test.ts');
    expect(tasks[0].dependencies).toHaveLength(0);

    expect(tasks[1].id).toBe('task-2');
    expect(tasks[1].dependencies).toEqual(['task-1']);
    expect(tasks[1].files.modify).toContain('src/index.ts');

    expect(tasks[2].id).toBe('task-3');
    expect(tasks[2].dependencies).toEqual(['task-1']);
  });

  it('should handle empty response', () => {
    const tasks = parsePlanResponse('No structured tasks here.');
    expect(tasks).toHaveLength(0);
  });

  it('should handle multiple dependencies', () => {
    const response = `TASK: task-3
DESCRIPTION: Integration layer
CREATE: src/integration.ts
TEST: tests/integration.test.ts
DEPENDS: task-1, task-2`;

    const tasks = parsePlanResponse(response);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].dependencies).toEqual(['task-1', 'task-2']);
  });
});

describe('PlanGenerator', () => {
  it('should classify tasks into waves by dependency order', () => {
    const generator = new PlanGenerator();

    const tasks = [
      { id: 'task-1', description: 'Types', files: { create: ['types.ts'] }, dependencies: [], status: 'pending' as const },
      { id: 'task-2', description: 'Service', files: { create: ['svc.ts'] }, dependencies: ['task-1'], status: 'pending' as const },
      { id: 'task-3', description: 'Utils', files: { create: ['utils.ts'] }, dependencies: [], status: 'pending' as const },
      { id: 'task-4', description: 'API', files: { create: ['api.ts'] }, dependencies: ['task-2', 'task-3'], status: 'pending' as const },
    ];

    const waves = generator.classifyIntoWaves(tasks);
    expect(waves).toHaveLength(3);

    // Wave 1: task-1, task-3 (no deps)
    expect(waves[0].number).toBe(1);
    expect(waves[0].tasks.map(t => t.id).sort()).toEqual(['task-1', 'task-3']);

    // Wave 2: task-2 (depends on task-1)
    expect(waves[1].number).toBe(2);
    expect(waves[1].tasks.map(t => t.id)).toEqual(['task-2']);

    // Wave 3: task-4 (depends on task-2, task-3)
    expect(waves[2].number).toBe(3);
    expect(waves[2].tasks.map(t => t.id)).toEqual(['task-4']);
  });

  it('should generate a plan from AI response', async () => {
    const mockProvider = new MockProvider(`TASK: task-1
DESCRIPTION: Create types
CREATE: src/types.ts
TEST: tests/types.test.ts
DEPENDS: none

TASK: task-2
DESCRIPTION: Create service using types
CREATE: src/service.ts
TEST: tests/service.test.ts
DEPENDS: task-1`);

    const generator = new PlanGenerator();
    const plan = await generator.generatePlan('# Design Spec...', 'feature-123', mockProvider, 'mock-model');

    expect(plan.featureId).toBe('feature-123');
    expect(plan.totalTasks).toBe(2);
    expect(plan.waves).toHaveLength(2);
    expect(plan.waves[0].tasks[0].id).toBe('task-1');
    expect(plan.waves[1].tasks[0].id).toBe('task-2');
  });

  it('should put all tasks in wave 1 when no dependencies', async () => {
    const mockProvider = new MockProvider(`TASK: task-1
DESCRIPTION: Create types
CREATE: src/types.ts
TEST: tests/types.test.ts
DEPENDS: none

TASK: task-2
DESCRIPTION: Create utils
CREATE: src/utils.ts
TEST: tests/utils.test.ts
DEPENDS: none`);

    const generator = new PlanGenerator();
    const plan = await generator.generatePlan('spec', 'feat-1', mockProvider, 'mock');

    expect(plan.waves).toHaveLength(1);
    expect(plan.waves[0].tasks).toHaveLength(2);
  });
});
