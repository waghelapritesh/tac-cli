import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { WriteTool } from '../../src/tools/write.js';

describe('WriteTool', () => {
  const tool = new WriteTool();
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-write-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should write a new file', async () => {
    const filePath = path.join(tmpDir, 'out.txt');
    const result = await tool.execute({ file_path: filePath, content: 'hello world' });
    expect(result.success).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8')).toBe('hello world');
  });

  it('should overwrite existing file', async () => {
    const filePath = path.join(tmpDir, 'out.txt');
    fs.writeFileSync(filePath, 'old');
    const result = await tool.execute({ file_path: filePath, content: 'new' });
    expect(result.success).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8')).toBe('new');
  });

  it('should create nested directories', async () => {
    const filePath = path.join(tmpDir, 'a', 'b', 'c', 'deep.txt');
    const result = await tool.execute({ file_path: filePath, content: 'deep' });
    expect(result.success).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8')).toBe('deep');
  });
});
