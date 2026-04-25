import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { ReadTool } from '../../src/tools/read.js';

describe('ReadTool', () => {
  const tool = new ReadTool();
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-read-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should read an existing file', async () => {
    const filePath = path.join(tmpDir, 'test.txt');
    fs.writeFileSync(filePath, 'line1\nline2\nline3');
    const result = await tool.execute({ file_path: filePath });
    expect(result.success).toBe(true);
    expect(result.output).toContain('1\tline1');
    expect(result.output).toContain('2\tline2');
    expect(result.output).toContain('3\tline3');
  });

  it('should read with offset and limit', async () => {
    const filePath = path.join(tmpDir, 'test.txt');
    fs.writeFileSync(filePath, 'a\nb\nc\nd\ne');
    const result = await tool.execute({ file_path: filePath, offset: 1, limit: 2 });
    expect(result.success).toBe(true);
    expect(result.output).toContain('2\tb');
    expect(result.output).toContain('3\tc');
    expect(result.output).not.toContain('1\ta');
    expect(result.output).not.toContain('4\td');
  });

  it('should error on non-existent file', async () => {
    const result = await tool.execute({ file_path: path.join(tmpDir, 'nope.txt') });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });
});
