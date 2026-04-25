import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { GitTool } from '../../src/tools/git.js';

describe('GitTool', () => {
  const tool = new GitTool();
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-git-'));
    // Initialize a git repo
    const { execSync } = require('child_process');
    execSync('git init', { cwd: tmpDir });
    execSync('git config user.email "test@test.com"', { cwd: tmpDir });
    execSync('git config user.name "Test"', { cwd: tmpDir });
    fs.writeFileSync(path.join(tmpDir, 'test.txt'), 'hello');
    execSync('git add . && git commit -m "init"', { cwd: tmpDir });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should run git status', async () => {
    const result = await tool.execute({ subcommand: 'status', cwd: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('nothing to commit');
  });

  it('should run git log', async () => {
    const result = await tool.execute({ subcommand: 'log', args: '--oneline', cwd: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('init');
  });

  it('should run git diff', async () => {
    fs.writeFileSync(path.join(tmpDir, 'test.txt'), 'changed');
    const result = await tool.execute({ subcommand: 'diff', cwd: tmpDir });
    expect(result.success).toBe(true);
    expect(result.output).toContain('changed');
  });

  it('should reject disallowed subcommands', async () => {
    const result = await tool.execute({ subcommand: 'push', cwd: tmpDir });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not allowed');
  });
});
