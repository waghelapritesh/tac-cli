import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { writeTool } from '../src/write.js';

const TMP = join(import.meta.dirname, '__tmp_write__');

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('writeTool', () => {
  it('writes content to a file', async () => {
    const file = join(TMP, 'out.txt');
    const result = await writeTool.execute({ file_path: file, content: 'hello write' }, TMP);
    expect(result.success).toBe(true);
    expect(readFileSync(file, 'utf-8')).toBe('hello write');
  });

  it('creates parent directories if needed', async () => {
    const file = join(TMP, 'nested', 'deep', 'file.txt');
    const result = await writeTool.execute({ file_path: file, content: 'deep content' }, TMP);
    expect(result.success).toBe(true);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf-8')).toBe('deep content');
  });

  it('reports byte count in output', async () => {
    const file = join(TMP, 'counted.txt');
    const content = 'abc123';
    const result = await writeTool.execute({ file_path: file, content }, TMP);
    expect(result.success).toBe(true);
    expect(result.output).toContain(`${content.length} bytes`);
  });
});
