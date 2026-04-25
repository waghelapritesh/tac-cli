import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { GlobTool } from '../../src/tools/glob.js';

describe('GlobTool', () => {
  const tool = new GlobTool();
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-glob-'));
    // Create test files
    fs.writeFileSync(path.join(tmpDir, 'a.ts'), 'code');
    fs.writeFileSync(path.join(tmpDir, 'b.ts'), 'code');
    fs.writeFileSync(path.join(tmpDir, 'c.js'), 'code');
    fs.mkdirSync(path.join(tmpDir, 'sub'));
    fs.writeFileSync(path.join(tmpDir, 'sub', 'd.ts'), 'code');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should match files by pattern', async () => {
    const result = await tool.execute({ pattern: '**/*.ts', path: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('a.ts');
    expect(result.output).toContain('b.ts');
    expect(result.output).not.toContain('c.js');
  });

  it('should return no matches message', async () => {
    const result = await tool.execute({ pattern: '**/*.py', path: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('No files matched');
  });

  it('should find files in nested dirs', async () => {
    const result = await tool.execute({ pattern: '**/*.ts', path: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('d.ts');
  });
});
