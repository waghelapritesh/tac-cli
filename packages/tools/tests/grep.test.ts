import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { grepTool } from '../src/grep.js';

const TMP = join(import.meta.dirname, '__tmp_grep__');

beforeAll(() => {
  mkdirSync(TMP, { recursive: true });
  writeFileSync(join(TMP, 'alpha.txt'), 'hello world\nfoo bar\nbaz', 'utf-8');
  writeFileSync(join(TMP, 'beta.txt'), 'another hello\nno match here', 'utf-8');
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('grepTool', () => {
  it('finds lines matching pattern across files', async () => {
    const result = await grepTool.execute({ pattern: 'hello', path: TMP }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toContain('hello world');
    expect(result.output).toContain('another hello');
  });

  it('returns no matches message when pattern not found', async () => {
    const result = await grepTool.execute({ pattern: 'zzznomatch', path: TMP }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toMatch(/no matches found/i);
  });

  it('returns error for invalid regex', async () => {
    const result = await grepTool.execute({ pattern: '[invalid', path: TMP }, TMP);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/invalid regex/i);
  });

  it('searches a single file when path is a file', async () => {
    const result = await grepTool.execute({ pattern: 'foo', path: join(TMP, 'alpha.txt') }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toContain('foo bar');
  });
});
