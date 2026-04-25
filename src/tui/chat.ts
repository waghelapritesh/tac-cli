/**
 * Chat history manager for TUI.
 * Tracks messages, wraps lines, manages scrollback buffer.
 */

import { fg, stripAnsi } from './ansi.js';

export type ChatRole = 'user' | 'assistant' | 'system' | 'error';

export type Stage = 'ASK' | 'DESIGN' | 'SAFE' | 'AUTO' | 'SHIP' | '';

export interface ChatMessage {
  role: ChatRole;
  text: string;
  stage: Stage;
  timestamp: number;
}

const STAGE_COLORS: Record<string, (s: string) => string> = {
  ASK: fg.blue,
  DESIGN: fg.magenta,
  SAFE: fg.green,
  AUTO: fg.cyan,
  SHIP: fg.green,
};

const MAX_SCROLLBACK = 500;

export class ChatHistory {
  private messages: ChatMessage[] = [];

  addMessage(role: ChatRole, text: string, stage: Stage = ''): void {
    this.messages.push({ role, text, stage, timestamp: Date.now() });
    if (this.messages.length > MAX_SCROLLBACK) {
      this.messages = this.messages.slice(-MAX_SCROLLBACK);
    }
  }

  /** Append text to the last assistant message (for streaming). */
  appendToLast(text: string): void {
    if (this.messages.length > 0 && this.messages[this.messages.length - 1].role === 'assistant') {
      this.messages[this.messages.length - 1].text += text;
    }
  }

  clear(): void {
    this.messages = [];
  }

  getMessageCount(): number {
    return this.messages.length;
  }

  /**
   * Render all messages into wrapped lines suitable for the chat area.
   * Each line is pre-colored with ANSI codes.
   */
  renderLines(maxWidth: number): string[] {
    const lines: string[] = [];

    for (const msg of this.messages) {
      const formatted = this.formatMessage(msg);
      // Wrap each formatted line
      for (const line of formatted) {
        const wrapped = this.wrapLine(line, maxWidth);
        lines.push(...wrapped);
      }
      // Blank line between messages
      lines.push('');
    }

    return lines;
  }

  private formatMessage(msg: ChatMessage): string[] {
    const lines: string[] = [];
    const textLines = msg.text.split('\n');

    switch (msg.role) {
      case 'user':
        lines.push(fg.cyan(`> ${textLines[0]}`));
        for (let i = 1; i < textLines.length; i++) {
          lines.push(fg.cyan(`  ${textLines[i]}`));
        }
        break;

      case 'assistant': {
        const stageLabel = msg.stage
          ? (STAGE_COLORS[msg.stage] || fg.white)(`[${msg.stage}] `)
          : '';
        if (stageLabel) {
          lines.push(stageLabel + textLines[0]);
        } else {
          lines.push(textLines[0]);
        }
        for (let i = 1; i < textLines.length; i++) {
          lines.push(textLines[i]);
        }
        break;
      }

      case 'system':
        for (const line of textLines) {
          lines.push(fg.yellow(line));
        }
        break;

      case 'error':
        for (const line of textLines) {
          lines.push(fg.red(line));
        }
        break;
    }

    return lines;
  }

  private wrapLine(line: string, maxWidth: number): string[] {
    const plain = stripAnsi(line);
    if (plain.length <= maxWidth) return [line];

    // Simple word-wrap on the plain text, then re-apply the original formatting
    // For simplicity with ANSI codes, we do character-level wrapping
    const wrapped: string[] = [];
    let current = '';
    let visCount = 0;
    let inEscape = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '\x1b') {
        inEscape = true;
        current += ch;
        continue;
      }
      if (inEscape) {
        current += ch;
        if (ch === 'm') inEscape = false;
        continue;
      }

      current += ch;
      visCount++;

      if (visCount >= maxWidth) {
        wrapped.push(current);
        current = '';
        visCount = 0;
      }
    }
    if (current) wrapped.push(current);
    return wrapped;
  }
}
