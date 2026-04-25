import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { GrepTool } from '../../src/tools/grep.js';

describe('GrepTool', () => {
  const tool = new GrepTool();
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-grep-'));
    fs.writeFileSync(path.join(tmpDir, 'hello.ts'), 'const greeting = "hello";\nconst name = "world";\nconsole.log(greeting);');
    fs.writeFileSync(path.join(tmpDir, 'bye.ts'), 'const farewell = "goodbye";\n');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should find files with matches', async () => {
    const result = await tool.execute({ pattern: 'hello', path: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('hello.ts');
    expect(result.output).not.toContain('bye.ts');
  });

  it('should search with regex', async () => {
    const result = await tool.execute({ pattern: 'const \\w+ =', path: tmpDir, output_mode: 'count' });
    expect(result.success).toBe(true);
    // hello.ts has 2 const, bye.ts has 1
    expect(result.output).toContain('hello.ts:2');
    expect(result.output).toContain('bye.ts:1');
  });

  it('should support case-insensitive search', async () => {
    const result = await tool.execute({ pattern: 'HELLO', path: tmpDir, case_insensitive: true });
    expect(result.success).toBe(true);
    expect(result.output).toContain('hello.ts');
  });

  it('should show content with context lines', async () => {
    const result = await tool.execute({
      pattern: 'name',
      path: tmpDir,
      output_mode: 'content',
      context: 1,
    });
    expect(result.success).toBe(true);
    // Should include the line before and after the match
    expect(result.output).toContain('greeting');
    expect(result.output).toContain('name');
    expect(result.output).toContain('console');
  });

  it('should return no matches message', async () => {
    const result = await tool.execute({ pattern: 'zzzzz', path: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('No matches');
  });
});
