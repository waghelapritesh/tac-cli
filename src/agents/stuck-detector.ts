export interface ToolCallRecord {
  tool: string;
  params: any;
  timestamp: number;
}

export type StuckStatus = 'ok' | 'warning' | 'stuck';

export interface StuckStats {
  totalCalls: number;
  windowSize: number;
  lastCallTime?: number;
}

const WINDOW_SIZE = 5;
const REPEAT_THRESHOLD = 3;
const REPEAT_WARNING = 2;
const TIMEOUT_MS = 120_000; // 120 seconds
const MAX_TOOL_CALLS = 50;

export class StuckDetector {
  private window: ToolCallRecord[] = [];
  private totalCalls = 0;

  check(call: ToolCallRecord): StuckStatus {
    this.totalCalls++;

    // Check timeout: gap between last call and this one
    if (this.window.length > 0) {
      const lastCall = this.window[this.window.length - 1];
      const gap = call.timestamp - lastCall.timestamp;
      if (gap > TIMEOUT_MS) {
        this.window.push(call);
        this.trimWindow();
        return 'warning';
      }
    }

    // Add to sliding window
    this.window.push(call);
    this.trimWindow();

    // Check total call limit
    if (this.totalCalls > MAX_TOOL_CALLS) {
      return 'stuck';
    }

    // Check for repeated identical calls in the window
    const repeatCount = this.countIdenticalCalls(call);
    if (repeatCount >= REPEAT_THRESHOLD) {
      return 'stuck';
    }
    if (repeatCount >= REPEAT_WARNING) {
      return 'warning';
    }

    return 'ok';
  }

  reset(): void {
    this.window = [];
    this.totalCalls = 0;
  }

  getStats(): StuckStats {
    return {
      totalCalls: this.totalCalls,
      windowSize: this.window.length,
      lastCallTime: this.window.length > 0 ? this.window[this.window.length - 1].timestamp : undefined,
    };
  }

  private trimWindow(): void {
    while (this.window.length > WINDOW_SIZE) {
      this.window.shift();
    }
  }

  private countIdenticalCalls(call: ToolCallRecord): number {
    const paramStr = JSON.stringify(call.params);
    return this.window.filter(
      (c) => c.tool === call.tool && JSON.stringify(c.params) === paramStr,
    ).length;
  }
}
