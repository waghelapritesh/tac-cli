import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { globTool } from '../src/glob.js';

const TMP = join(import.meta.dirname, '__tmp_glob__');

beforeAll(() => {
  mkdirSync(join(TMP, 'sub'), { recursive: true });
  writeFileSync(join(TMP, 'a.ts'), '', 'utf-8');
  writeFileSync(join(TMP, 'b.ts'), '', 'utf-8');
  writeFileSync(join(TMP, 'c.js'), '', 'utf-8');
  writeFileSync(join(TMP, 'sub', 'd.ts'), '', 'utf-8');
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('globTool', () => {
  it('finds matching files', async () => {
    const result = await globTool.execute({ pattern: '**/*.ts', path: TMP }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toContain('a.ts');
    expect(result.output).toContain('b.ts');
    expect(result.output).toContain('d.ts');
    expect(result.output).not.toContain('c.js');
  });

  it('returns no files matched message when nothing found', async () => {
    const result = await globTool.execute({ pattern: '**/*.xyz', path: TMP }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toMatch(/no files matched/i);
  });
});
