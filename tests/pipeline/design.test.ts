import { describe, it, expect } from 'vitest';
import { parseDesignApproaches, DesignStage } from '../../src/pipeline/stages/design.js';

describe('parseDesignApproaches', () => {
  it('should parse multiple approaches', () => {
    const text = `APPROACH: Monorepo
DESCRIPTION: Single repo with shared types and tooling. Easier to manage.
RECOMMENDED

APPROACH: Separate repos
DESCRIPTION: Independent repos with API contract via OpenAPI spec.`;

    const approaches = parseDesignApproaches(text);
    expect(approaches).toHaveLength(2);
    expect(approaches[0].name).toBe('Monorepo');
    expect(approaches[0].recommended).toBe(true);
    expect(approaches[1].name).toBe('Separate repos');
    expect(approaches[1].recommended).toBe(false);
  });

  it('should parse recommended approach', () => {
    const text = `APPROACH: Simple REST API
DESCRIPTION: Standard RESTful endpoints with Express.
RECOMMENDED

APPROACH: GraphQL
DESCRIPTION: Flexible queries with Apollo Server.

APPROACH: tRPC
DESCRIPTION: End-to-end type safety with tRPC.`;

    const approaches = parseDesignApproaches(text);
    expect(approaches).toHaveLength(3);
    const recommended = approaches.filter(a => a.recommended);
    expect(recommended).toHaveLength(1);
    expect(recommended[0].name).toBe('Simple REST API');
  });

  it('should handle no approaches', () => {
    const text = 'Some random text without approaches.';
    const approaches = parseDesignApproaches(text);
    expect(approaches).toHaveLength(0);
  });
});

describe('DesignStage', () => {
  it('should build approach request with Q&A context', () => {
    const stage = new DesignStage();
    const request = stage.buildApproachRequest(
      'add login',
      [{ question: 'DB?', answer: 'Postgres' }],
      [],
      'mock-model',
    );
    expect(request.messages[0].content).toContain('add login');
    expect(request.messages[0].content).toContain('Postgres');
  });
});
