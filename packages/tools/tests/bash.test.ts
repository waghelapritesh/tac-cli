import { describe, it, expect } from 'vitest';
import { bashTool } from '../src/bash.js';

const PROJECT_ROOT = import.meta.dirname;

describe('bashTool', () => {
  it('executes a command and returns stdout', async () => {
    const result = await bashTool.execute({ command: 'node -e "console.log(42)"' }, PROJECT_ROOT);
    expect(result.success).toBe(true);
    expect(result.output.trim()).toBe('42');
  });

  it('returns failure for non-zero exit', async () => {
    const result = await bashTool.execute({ command: 'node -e "process.exit(1)"' }, PROJECT_ROOT);
    expect(result.success).toBe(false);
  });

  it('times out slow commands', async () => {
    const result = await bashTool.execute(
      { command: 'node -e "setTimeout(()=>{},30000)"', timeout: 500 },
      PROJECT_ROOT,
    );
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/timed out/i);
  }, 10_000);
});
