/**
 * Raw terminal input handler for TUI.
 * Reads keystrokes in raw mode, supports history, backspace, etc.
 */

import { EventEmitter } from 'events';

export interface InputHandler extends EventEmitter {
  on(event: 'line', listener: (line: string) => void): this;
  on(event: 'redraw', listener: () => void): this;
  on(event: 'quit', listener: () => void): this;
}

export class RawInput extends EventEmitter implements InputHandler {
  private buffer = '';
  private history: string[] = [];
  private historyIndex = -1;
  private savedBuffer = '';
  private started = false;

  getBuffer(): string {
    return this.buffer;
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (data: string) => this.onData(data));
  }

  stop(): void {
    this.started = false;
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdin.pause();
    process.stdin.removeAllListeners('data');
  }

  setHistory(lines: string[]): void {
    this.history = [...lines];
  }

  getHistory(): string[] {
    return [...this.history];
  }

  private onData(data: string): void {
    for (let i = 0; i < data.length; i++) {
      const ch = data[i];
      const code = ch.charCodeAt(0);

      // Ctrl+C
      if (code === 3) {
        this.emit('quit');
        return;
      }

      // Ctrl+L — redraw
      if (code === 12) {
        this.emit('redraw');
        continue;
      }

      // Enter
      if (code === 13 || code === 10) {
        const line = this.buffer.trim();
        if (line) {
          this.history.push(line);
          if (this.history.length > 1000) {
            this.history = this.history.slice(-1000);
          }
        }
        this.buffer = '';
        this.historyIndex = -1;
        this.emit('line', line);
        continue;
      }

      // Backspace (127 or 8)
      if (code === 127 || code === 8) {
        if (this.buffer.length > 0) {
          this.buffer = this.buffer.slice(0, -1);
          this.emit('redraw');
        }
        continue;
      }

      // Escape sequences (arrows, etc.)
      if (code === 27) {
        // Read the rest of the escape sequence
        if (i + 2 < data.length && data[i + 1] === '[') {
          const arrow = data[i + 2];
          i += 2;

          if (arrow === 'A') {
            // Up arrow — history back
            this.navigateHistory(-1);
            continue;
          }
          if (arrow === 'B') {
            // Down arrow — history forward
            this.navigateHistory(1);
            continue;
          }
          // Left/Right arrows — ignore for now (simple line editing)
          if (arrow === 'C' || arrow === 'D') {
            continue;
          }
          // Skip other escape sequences
          continue;
        }
        // Bare escape — ignore
        continue;
      }

      // Tab — ignore
      if (code === 9) continue;

      // Printable character
      if (code >= 32) {
        this.buffer += ch;
        this.emit('redraw');
      }
    }
  }

  private navigateHistory(direction: number): void {
    if (this.history.length === 0) return;

    if (this.historyIndex === -1) {
      // Starting to navigate — save current buffer
      this.savedBuffer = this.buffer;
    }

    const newIndex = this.historyIndex + direction;

    if (direction < 0) {
      // Going back in history
      const histIdx = this.historyIndex === -1 ? this.history.length - 1 : this.historyIndex - 1;
      if (histIdx < 0) return;
      this.historyIndex = histIdx;
      this.buffer = this.history[histIdx];
    } else {
      // Going forward in history
      if (this.historyIndex === -1) return;
      const histIdx = this.historyIndex + 1;
      if (histIdx >= this.history.length) {
        // Back to current input
        this.historyIndex = -1;
        this.buffer = this.savedBuffer;
      } else {
        this.historyIndex = histIdx;
        this.buffer = this.history[histIdx];
      }
    }

    this.emit('redraw');
  }
}
