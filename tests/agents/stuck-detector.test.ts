import { describe, it, expect, beforeEach } from 'vitest';
import { StuckDetector, type ToolCallRecord } from '../../src/agents/stuck-detector.js';

describe('StuckDetector', () => {
  let detector: StuckDetector;

  beforeEach(() => {
    detector = new StuckDetector();
  });

  describe('repeated tool calls', () => {
    it('should return ok for varied tool calls', () => {
      const result1 = detector.check({ tool: 'Read', params: { path: 'a.ts' }, timestamp: Date.now() });
      const result2 = detector.check({ tool: 'Write', params: { path: 'b.ts' }, timestamp: Date.now() });
      const result3 = detector.check({ tool: 'Read', params: { path: 'c.ts' }, timestamp: Date.now() });

      expect(result1).toBe('ok');
      expect(result2).toBe('ok');
      expect(result3).toBe('ok');
    });

    it('should detect same tool called 3+ times with identical params', () => {
      const call: ToolCallRecord = { tool: 'Read', params: { path: 'same.ts' }, timestamp: Date.now() };

      detector.check(call);
      detector.check(call);
      const result = detector.check(call);

      expect(result).toBe('stuck');
    });

    it('should warn on 2 identical calls', () => {
      const call: ToolCallRecord = { tool: 'Read', params: { path: 'same.ts' }, timestamp: Date.now() };

      detector.check(call);
      const result = detector.check(call);

      expect(result).toBe('warning');
    });

    it('should not flag same tool with different params', () => {
      detector.check({ tool: 'Read', params: { path: 'a.ts' }, timestamp: Date.now() });
      detector.check({ tool: 'Read', params: { path: 'b.ts' }, timestamp: Date.now() });
      const result = detector.check({ tool: 'Read', params: { path: 'c.ts' }, timestamp: Date.now() });

      expect(result).toBe('ok');
    });
  });

  describe('timeout detection', () => {
    it('should detect no progress for >120s', () => {
      const oldTime = Date.now() - 130_000;
      detector.check({ tool: 'Read', params: { path: 'a.ts' }, timestamp: oldTime });

      // Next call comes 130s later
      const result = detector.check({ tool: 'Write', params: { path: 'b.ts' }, timestamp: Date.now() });

      expect(result).toBe('warning');
    });
  });

  describe('tool call limit', () => {
    it('should detect >50 total tool calls', () => {
      let result: string = 'ok';

      for (let i = 0; i < 51; i++) {
        result = detector.check({ tool: `Tool${i}`, params: { n: i }, timestamp: Date.now() });
      }

      expect(result).toBe('stuck');
    });

    it('should not flag at exactly 50 calls', () => {
      let result: string = 'ok';

      for (let i = 0; i < 50; i++) {
        result = detector.check({ tool: `Tool${i}`, params: { n: i }, timestamp: Date.now() });
      }

      expect(result).toBe('ok');
    });
  });

  describe('reset', () => {
    it('should reset state', () => {
      for (let i = 0; i < 45; i++) {
        detector.check({ tool: `Tool${i}`, params: { n: i }, timestamp: Date.now() });
      }

      detector.reset();

      // After reset, should be clean
      const result = detector.check({ tool: 'Read', params: { path: 'a.ts' }, timestamp: Date.now() });
      expect(result).toBe('ok');
    });
  });

  describe('getStats', () => {
    it('should return tool call stats', () => {
      detector.check({ tool: 'Read', params: { path: 'a.ts' }, timestamp: Date.now() });
      detector.check({ tool: 'Write', params: { path: 'b.ts' }, timestamp: Date.now() });

      const stats = detector.getStats();
      expect(stats.totalCalls).toBe(2);
      expect(stats.windowSize).toBe(2);
    });
  });
});
