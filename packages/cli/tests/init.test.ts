import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { initProject } from '../src/commands/init.js';
import { StateManager } from '@tac/core';

describe('initProject', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'tac-init-test-'));
  });

  it('initializes .tac/ directory in the project root', async () => {
    await initProject({ projectRoot: tmpDir, nonInteractive: true });
    expect(existsSync(join(tmpDir, '.tac'))).toBe(true);
  });

  it('creates project.json with detected stack', async () => {
    await initProject({ projectRoot: tmpDir, nonInteractive: true });
    const state = new StateManager(tmpDir);
    const project = state.loadProject();
    expect(project).not.toBeNull();
    expect(project?.name).toBeDefined();
    expect(project?.stack).toBeDefined();
    expect(project?.provider).toBe('anthropic');
  });

  it('uses provided stack override', async () => {
    await initProject({ projectRoot: tmpDir, stack: 'nextjs', nonInteractive: true });
    const state = new StateManager(tmpDir);
    const project = state.loadProject();
    expect(project?.stack).toBe('nextjs');
  });

  it('is idempotent — does not throw if already initialized', async () => {
    await initProject({ projectRoot: tmpDir, nonInteractive: true });
    await expect(initProject({ projectRoot: tmpDir, nonInteractive: true })).resolves.toBeUndefined();
  });

  it('creates history/ and backups/ subdirectories', async () => {
    await initProject({ projectRoot: tmpDir, nonInteractive: true });
    expect(existsSync(join(tmpDir, '.tac', 'history'))).toBe(true);
    expect(existsSync(join(tmpDir, '.tac', 'backups'))).toBe(true);
  });
});
