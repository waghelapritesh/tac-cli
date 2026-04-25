import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { editTool } from '../src/edit.js';

const TMP = join(import.meta.dirname, '__tmp_edit__');

beforeEach(() => {
  mkdirSync(TMP, { recursive: true });
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('editTool', () => {
  it('replaces a string in file', async () => {
    const file = join(TMP, 'a.txt');
    writeFileSync(file, 'hello world', 'utf-8');
    const result = await editTool.execute({ file_path: file, old_string: 'world', new_string: 'there' }, TMP);
    expect(result.success).toBe(true);
    expect(readFileSync(file, 'utf-8')).toBe('hello there');
  });

  it('fails if old_string not found', async () => {
    const file = join(TMP, 'b.txt');
    writeFileSync(file, 'hello world', 'utf-8');
    const result = await editTool.execute({ file_path: file, old_string: 'xyz', new_string: 'abc' }, TMP);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/not found/i);
  });

  it('fails on multiple matches without replace_all', async () => {
    const file = join(TMP, 'c.txt');
    writeFileSync(file, 'foo foo foo', 'utf-8');
    const result = await editTool.execute({ file_path: file, old_string: 'foo', new_string: 'bar' }, TMP);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/multiple matches|3 times/i);
  });

  it('replaces all with replace_all flag', async () => {
    const file = join(TMP, 'd.txt');
    writeFileSync(file, 'foo foo foo', 'utf-8');
    const result = await editTool.execute({ file_path: file, old_string: 'foo', new_string: 'bar', replace_all: true }, TMP);
    expect(result.success).toBe(true);
    expect(readFileSync(file, 'utf-8')).toBe('bar bar bar');
  });
});
