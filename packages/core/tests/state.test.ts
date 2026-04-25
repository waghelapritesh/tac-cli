import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { StateManager } from '../src/state.js';

let tmpDir: string;
let manager: StateManager;

beforeEach(() => {
  tmpDir = join(tmpdir(), `tac-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(tmpDir, { recursive: true });
  manager = new StateManager(tmpDir);
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('StateManager', () => {
  it('init creates .tac/history and .tac/backups directories', () => {
    manager.init();
    expect(existsSync(join(tmpDir, '.tac', 'history'))).toBe(true);
    expect(existsSync(join(tmpDir, '.tac', 'backups'))).toBe(true);
  });

  it('isInitialized returns false before init', () => {
    expect(manager.isInitialized()).toBe(false);
  });

  it('isInitialized returns true after init', () => {
    manager.init();
    expect(manager.isInitialized()).toBe(true);
  });

  it('saveProject and loadProject round-trips project config', () => {
    manager.init();
    manager.saveProject({ name: 'my-app', stack: 'django', provider: 'anthropic' });
    const project = manager.loadProject();
    expect(project).not.toBeNull();
    expect(project!.name).toBe('my-app');
    expect(project!.stack).toBe('django');
    expect(project!.provider).toBe('anthropic');
    expect(project!.modelProfile).toBe('balanced');
    expect(project!.stackProfile.name).toBe('django');
  });

  it('loadProject returns null when no project.json exists', () => {
    manager.init();
    expect(manager.loadProject()).toBeNull();
  });

  it('createFeature writes state.json and creates history dir', () => {
    manager.init();
    manager.createFeature('my-feature');
    const state = manager.loadFeature();
    expect(state).not.toBeNull();
    expect(state!.feature).toBe('my-feature');
    expect(state!.stage).toBe('INIT');
    expect(existsSync(join(tmpDir, '.tac', 'history', 'my-feature'))).toBe(true);
  });

  it('loadFeature returns null when no state.json exists', () => {
    manager.init();
    expect(manager.loadFeature()).toBeNull();
  });

  it('updateStage changes stage in state.json', () => {
    manager.init();
    manager.createFeature('feat-1');
    manager.updateStage('THINK', 'ASK');
    const state = manager.loadFeature();
    expect(state!.stage).toBe('THINK');
    expect(state!.substage).toBe('ASK');
  });

  it('updateStage throws when no active feature', () => {
    manager.init();
    expect(() => manager.updateStage('THINK')).toThrow('No active feature');
  });

  it('saveStageOutput writes markdown file to history', () => {
    manager.init();
    manager.createFeature('feat-2');
    manager.saveStageOutput('feat-2', 'ASK', '# Requirements\n- Item 1');
    const content = readFileSync(join(tmpDir, '.tac', 'history', 'feat-2', 'ASK.md'), 'utf-8');
    expect(content).toBe('# Requirements\n- Item 1');
  });
});
