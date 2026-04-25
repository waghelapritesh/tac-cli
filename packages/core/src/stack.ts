import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StackProfile } from './types.js';

/** Walk up from startDir looking for a directory named `name` */
export function findUpDir(name: string, startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 10; i++) {
    const candidate = join(dir, name);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return join(startDir, name);
}

export function detectStack(projectRoot: string): string {
  if (existsSync(join(projectRoot, 'manage.py'))) return 'django';
  if (existsSync(join(projectRoot, 'next.config.js')) || existsSync(join(projectRoot, 'next.config.mjs')) || existsSync(join(projectRoot, 'next.config.ts'))) return 'nextjs';
  if (existsSync(join(projectRoot, 'package.json'))) {
    try {
      const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf-8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps.react) return 'react';
    } catch {}
  }
  if (existsSync(join(projectRoot, 'go.mod'))) return 'go';
  if (existsSync(join(projectRoot, 'Cargo.toml'))) return 'rust';
  return 'generic';
}

export function loadStackProfile(stackName: string): StackProfile {
  const stacksDir = findUpDir('stacks', dirname(fileURLToPath(import.meta.url)));
  const profilePath = join(stacksDir, `${stackName}.json`);
  if (existsSync(profilePath)) return JSON.parse(readFileSync(profilePath, 'utf-8'));
  const genericPath = join(stacksDir, 'generic.json');
  if (existsSync(genericPath)) return JSON.parse(readFileSync(genericPath, 'utf-8'));
  return { name: 'generic', scaffold: { appDir: 'src/' }, safety: { frozenPaths: [], corePages: [], neverDo: [] }, deploy: { method: 'manual', services: [] }, patterns: {} };
}
