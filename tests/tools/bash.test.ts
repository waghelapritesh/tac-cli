import { describe, it, expect } from 'vitest';
import { BashTool } from '../../src/tools/bash.js';

describe('BashTool', () => {
  const tool = new BashTool();

  it('should execute a simple command', async () => {
    const result = await tool.execute({ command: 'echo hello' });
    expect(result.success).toBe(true);
    expect(result.output.trim()).toBe('hello');
  });

  it('should capture stderr on failure', async () => {
    const result = await tool.execute({ command: 'node -e "process.exit(1)"' });
    expect(result.success).toBe(false);
  });

  it('should timeout long commands', async () => {
    // Use a very short timeout
    const result = await tool.execute({ command: 'node -e "setTimeout(()=>{},10000)"', timeout: 100 });
    expect(result.success).toBe(false);
    expect(result.error).toContain('timed out');
  }, 5000);

  it('should capture stdout even with stderr', async () => {
    const result = await tool.execute({
      command: 'node -e "process.stdout.write(\'out\'); process.stderr.write(\'err\')"',
    });
    expect(result.success).toBe(true);
    expect(result.output).toContain('out');
    expect(result.output).toContain('err');
  });
});
