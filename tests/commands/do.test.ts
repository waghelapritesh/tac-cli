import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { runDo, getActionList } from '../../src/commands/do.js';

describe('tac do Router', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-do-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should show action list when no args', async () => {
    const output = await runDo([], tmpDir);
    expect(output).toContain('TAC Do');
    expect(output).toContain('stats');
    expect(output).toContain('learn');
    expect(output).toContain('debug');
    expect(output).toContain('Usage:');
  });

  it('should route to stats command', async () => {
    const output = await runDo(['stats'], tmpDir);
    expect(output).toContain('TAC Stats');
  });

  it('should route to learn command', async () => {
    const output = await runDo(['learn'], tmpDir);
    expect(output).toContain('No learnings recorded yet');
  });

  it('should route to learn add', async () => {
    const output = await runDo(['learn', 'add', 'test', 'lesson'], tmpDir);
    expect(output).toContain('Added learning');
  });

  it('should show coming soon for stub commands', async () => {
    const output = await runDo(['debug'], tmpDir);
    expect(output).toContain('coming soon');
  });

  it('should handle unknown action', async () => {
    const output = await runDo(['nonexistent'], tmpDir);
    expect(output).toContain('Unknown action');
    expect(output).toContain('TAC Do');
  });

  it('should list all available actions', () => {
    const list = getActionList();
    expect(list).toContain('stats');
    expect(list).toContain('learn');
    expect(list).toContain('spike');
    expect(list).toContain('sketch');
    expect(list).toContain('roadmap');
    expect(list).toContain('todo');
    expect(list).toContain('undo');
    expect(list).toContain('health');
    expect(list).toContain('forensics');
    expect(list).toContain('review');
    expect(list).toContain('worktree');
  });
});
