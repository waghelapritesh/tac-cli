import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { EditTool } from '../../src/tools/edit.js';

describe('EditTool', () => {
  const tool = new EditTool();
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-edit-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should replace a unique string', async () => {
    const filePath = path.join(tmpDir, 'test.txt');
    fs.writeFileSync(filePath, 'hello world');
    const result = await tool.execute({ file_path: filePath, old_string: 'world', new_string: 'TAC' });
    expect(result.success).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8')).toBe('hello TAC');
  });

  it('should replace all occurrences with replace_all', async () => {
    const filePath = path.join(tmpDir, 'test.txt');
    fs.writeFileSync(filePath, 'aaa bbb aaa');
    const result = await tool.execute({
      file_path: filePath,
      old_string: 'aaa',
      new_string: 'xxx',
      replace_all: true,
    });
    expect(result.success).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8')).toBe('xxx bbb xxx');
  });

  it('should error when old_string not found', async () => {
    const filePath = path.join(tmpDir, 'test.txt');
    fs.writeFileSync(filePath, 'hello world');
    const result = await tool.execute({ file_path: filePath, old_string: 'nope', new_string: 'x' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('should error when old_string is not unique', async () => {
    const filePath = path.join(tmpDir, 'test.txt');
    fs.writeFileSync(filePath, 'aaa bbb aaa');
    const result = await tool.execute({ file_path: filePath, old_string: 'aaa', new_string: 'xxx' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not unique');
  });

  it('should error on non-existent file', async () => {
    const result = await tool.execute({
      file_path: path.join(tmpDir, 'nope.txt'),
      old_string: 'a',
      new_string: 'b',
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });
});
