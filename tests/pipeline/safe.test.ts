import { describe, it, expect } from 'vitest';
import { parseSafeResponse, SafeStage } from '../../src/pipeline/stages/safe.js';

describe('parseSafeResponse', () => {
  it('should parse a passing verdict', () => {
    const text = `SAFE_PASS: true
WARNING: Consider adding rate limiting to the login endpoint.`;

    const verdict = parseSafeResponse(text);
    expect(verdict.pass).toBe(true);
    expect(verdict.issues).toHaveLength(0);
    expect(verdict.warnings).toHaveLength(1);
    expect(verdict.warnings[0]).toContain('rate limiting');
  });

  it('should parse a failing verdict with issues', () => {
    const text = `SAFE_PASS: false
ISSUE: SQL injection vulnerability in user search query
ISSUE: No authentication check on admin endpoint
WARNING: Missing input validation on email field`;

    const verdict = parseSafeResponse(text);
    expect(verdict.pass).toBe(false);
    expect(verdict.issues).toHaveLength(2);
    expect(verdict.issues[0]).toContain('SQL injection');
    expect(verdict.issues[1]).toContain('authentication');
    expect(verdict.warnings).toHaveLength(1);
  });

  it('should default to fail when no SAFE_PASS found', () => {
    const text = 'Some text without markers.';
    const verdict = parseSafeResponse(text);
    expect(verdict.pass).toBe(false);
  });
});

describe('SafeStage', () => {
  it('should build request with spec', () => {
    const stage = new SafeStage();
    const request = stage.buildRequest('# Design Spec\n...', [], 'mock-model');
    expect(request.messages[0].content).toContain('Design Spec');
    expect(request.system).toBeTruthy();
  });
});
