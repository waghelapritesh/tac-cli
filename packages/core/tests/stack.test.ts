import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { detectStack, loadStackProfile, findUpDir } from '../src/stack.js';

let tmpDir: string;

beforeEach(() => {
  tmpDir = join(tmpdir(), `tac-stack-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(tmpDir, { recursive: true });
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('detectStack', () => {
  it('detects django when manage.py is present', () => {
    writeFileSync(join(tmpDir, 'manage.py'), '');
    expect(detectStack(tmpDir)).toBe('django');
  });

  it('detects nextjs when next.config.js is present', () => {
    writeFileSync(join(tmpDir, 'next.config.js'), '');
    expect(detectStack(tmpDir)).toBe('nextjs');
  });

  it('detects nextjs when next.config.mjs is present', () => {
    writeFileSync(join(tmpDir, 'next.config.mjs'), '');
    expect(detectStack(tmpDir)).toBe('nextjs');
  });

  it('detects react from package.json dependencies', () => {
    writeFileSync(join(tmpDir, 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }));
    expect(detectStack(tmpDir)).toBe('react');
  });

  it('detects react from package.json devDependencies', () => {
    writeFileSync(join(tmpDir, 'package.json'), JSON.stringify({ devDependencies: { react: '^18.0.0' } }));
    expect(detectStack(tmpDir)).toBe('react');
  });

  it('detects go when go.mod is present', () => {
    writeFileSync(join(tmpDir, 'go.mod'), '');
    expect(detectStack(tmpDir)).toBe('go');
  });

  it('detects rust when Cargo.toml is present', () => {
    writeFileSync(join(tmpDir, 'Cargo.toml'), '');
    expect(detectStack(tmpDir)).toBe('rust');
  });

  it('falls back to generic when nothing recognized', () => {
    expect(detectStack(tmpDir)).toBe('generic');
  });

  it('prefers django over package.json (manage.py wins)', () => {
    writeFileSync(join(tmpDir, 'manage.py'), '');
    writeFileSync(join(tmpDir, 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }));
    expect(detectStack(tmpDir)).toBe('django');
  });
});

describe('loadStackProfile', () => {
  it('loads django profile from stacks/django.json', () => {
    const profile = loadStackProfile('django');
    expect(profile.name).toBe('django');
    expect(profile.patterns.apiStyle).toBe('DRF ViewSet');
    expect(profile.patterns.testStyle).toBe('pytest');
    expect(profile.deploy.method).toBe('ssh');
  });

  it('loads react profile from stacks/react.json', () => {
    const profile = loadStackProfile('react');
    expect(profile.name).toBe('react');
    expect(profile.patterns.testStyle).toBe('vitest');
  });

  it('falls back to generic profile for unknown stack', () => {
    const profile = loadStackProfile('unknown-stack-xyz');
    expect(profile.name).toBe('generic');
    expect(profile.deploy.method).toBe('manual');
  });
});

describe('findUpDir', () => {
  it('finds a directory that exists in the start dir', () => {
    const subDir = join(tmpDir, 'target-dir');
    mkdirSync(subDir);
    const result = findUpDir('target-dir', tmpDir);
    expect(result).toBe(subDir);
  });

  it('returns a path under startDir when not found anywhere', () => {
    const result = findUpDir('nonexistent-dir-xyz', tmpDir);
    expect(result).toBe(join(tmpDir, 'nonexistent-dir-xyz'));
  });
});
