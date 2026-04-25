import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { ShipStage, parseReviewResponse } from '../../src/pipeline/stages/ship.js';
import { MockProvider } from '../../src/providers/mock.js';
import { ToolRegistry } from '../../src/tools/registry.js';

describe('parseReviewResponse', () => {
  it('should parse passing review', () => {
    const text = `FINDING: MINOR: Consider adding comments
FINDING: INFO: Good test coverage
REVIEW_PASS: true`;

    const result = parseReviewResponse(text);
    expect(result.pass).toBe(true);
    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].severity).toBe('MINOR');
    expect(result.findings[1].severity).toBe('INFO');
  });

  it('should parse failing review with critical findings', () => {
    const text = `FINDING: CRITICAL: SQL injection vulnerability in query builder
FINDING: MAJOR: Missing input validation
REVIEW_PASS: false`;

    const result = parseReviewResponse(text);
    expect(result.pass).toBe(false);
    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].severity).toBe('CRITICAL');
  });

  it('should default to pass when no REVIEW_PASS and no CRITICAL', () => {
    const text = `FINDING: MINOR: Small style issue
Some additional notes.`;

    const result = parseReviewResponse(text);
    expect(result.pass).toBe(true);
  });

  it('should default to fail when no REVIEW_PASS but has CRITICAL', () => {
    const text = `FINDING: CRITICAL: Leaked API key in source`;

    const result = parseReviewResponse(text);
    expect(result.pass).toBe(false);
  });

  it('should handle empty review', () => {
    const result = parseReviewResponse('Looks good, no issues found.\nREVIEW_PASS: true');
    expect(result.pass).toBe(true);
    expect(result.findings).toHaveLength(0);
  });
});

describe('ShipStage', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-ship-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should pass review and ship successfully', async () => {
    const provider = new MockProvider(
      'FINDING: MINOR: Consider adding JSDoc\nREVIEW_PASS: true'
    );
    const tools = new ToolRegistry();
    const historyDir = path.join(tmpDir, 'history');
    const ship = new ShipStage();

    const result = await ship.execute(
      'feat-hello',
      provider,
      tools,
      historyDir,
      '+ const hello = "world";',
    );

    expect(result.success).toBe(true);
    expect(result.reviewResult.pass).toBe(true);
    expect(result.reviewResult.findings).toHaveLength(1);
    expect(fs.existsSync(path.join(historyDir, 'SHIP-REVIEW.md'))).toBe(true);
  });

  it('should block on critical findings', async () => {
    const provider = new MockProvider(
      'FINDING: CRITICAL: Hardcoded credentials in source\nREVIEW_PASS: false'
    );
    const tools = new ToolRegistry();
    const ship = new ShipStage();

    const result = await ship.execute(
      'feat-bad',
      provider,
      tools,
      undefined,
      '+ const API_KEY = "sk-secret-123";',
    );

    expect(result.success).toBe(false);
    expect(result.reviewResult.pass).toBe(false);
    expect(result.prCreated).toBe(false);
    expect(result.summary).toContain('blocked');
    expect(result.summary).toContain('critical');
  });

  it('should handle no gh fallback gracefully', async () => {
    const provider = new MockProvider('REVIEW_PASS: true');
    const tools = new ToolRegistry();
    const ship = new ShipStage();

    const result = await ship.execute(
      'feat-no-gh',
      provider,
      tools,
      undefined,
      '+ console.log("hello");',
    );

    expect(result.success).toBe(true);
    // PR may or may not be created depending on gh availability
    // But should not throw
    expect(result.summary).toBeTruthy();
  });

  it('should save review to history dir', async () => {
    const provider = new MockProvider('FINDING: INFO: Clean code\nREVIEW_PASS: true');
    const tools = new ToolRegistry();
    const historyDir = path.join(tmpDir, 'history', 'feat-save');
    const ship = new ShipStage();

    await ship.execute('feat-save', provider, tools, historyDir, '+ // clean');

    expect(fs.existsSync(path.join(historyDir, 'SHIP-REVIEW.md'))).toBe(true);
    const content = fs.readFileSync(path.join(historyDir, 'SHIP-REVIEW.md'), 'utf-8');
    expect(content).toContain('REVIEW_PASS: true');
  });
});
