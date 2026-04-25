import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { readTool } from '../src/read.js';

const TMP = join(import.meta.dirname, '__tmp_read__');
const FILE = join(TMP, 'sample.txt');

beforeAll(() => {
  mkdirSync(TMP, { recursive: true });
  writeFileSync(FILE, 'alpha\nbeta\ngamma\ndelta\n', 'utf-8');
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('readTool', () => {
  it('reads file with line numbers', async () => {
    const result = await readTool.execute({ file_path: FILE }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toContain('1\talpha');
    expect(result.output).toContain('2\tbeta');
    expect(result.output).toContain('3\tgamma');
  });

  it('reads with offset and limit', async () => {
    const result = await readTool.execute({ file_path: FILE, offset: 1, limit: 2 }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toContain('2\tbeta');
    expect(result.output).toContain('3\tgamma');
    expect(result.output).not.toContain('alpha');
    expect(result.output).not.toContain('delta');
  });

  it('returns error for non-existent file', async () => {
    const result = await readTool.execute({ file_path: join(TMP, 'nope.txt') }, TMP);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/not found/i);
  });
});
