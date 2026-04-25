/**
 * Full-screen TUI for TAC.
 * Manages layout: header, chat area, status bar, input line.
 * Uses raw ANSI escape codes — no external TUI framework.
 */

import { cursor, screen as scr, box, style, fg, padToWidth, visibleLength } from './ansi.js';
import { ChatHistory } from './chat.js';
import type { ChatRole, Stage } from './chat.js';
import { StatusBar } from './status.js';
import type { PipelineStatus } from './status.js';
import { RawInput } from './input.js';

const MIN_WIDTH = 60;
const MIN_HEIGHT = 15;
const PROMPT_PREFIX = 'tac> ';

export interface TUIScreenOptions {
  version: string;
  provider: string;
  model: string;
  profile: string;
}

export class TUIScreen {
  private width: number;
  private height: number;
  private chat: ChatHistory;
  private status: StatusBar;
  private input: RawInput;
  private opts: TUIScreenOptions;
  private running = false;
  private tooSmall = false;

  // Callbacks
  private onLineCallback: ((line: string) => void) | null = null;
  private onQuitCallback: (() => void) | null = null;

  constructor(opts: TUIScreenOptions) {
    this.opts = opts;
    this.width = process.stdout.columns || 80;
    this.height = process.stdout.rows || 24;
    this.chat = new ChatHistory();
    this.status = new StatusBar();
    this.input = new RawInput();

    this.checkSize();
  }

  /** Access the chat history for adding messages. */
  getChat(): ChatHistory {
    return this.chat;
  }

  /** Access the status bar for updates. */
  getStatus(): StatusBar {
    return this.status;
  }

  /** Set callback for when user submits a line. */
  onLine(cb: (line: string) => void): void {
    this.onLineCallback = cb;
  }

  /** Set callback for quit signal. */
  onQuit(cb: () => void): void {
    this.onQuitCallback = cb;
  }

  /** Start the TUI — enter alt buffer, raw mode, render. */
  start(): void {
    if (this.running) return;
    this.running = true;

    // Setup cleanup handlers
    const cleanup = () => this.cleanup();
    process.on('exit', cleanup);
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
    process.on('uncaughtException', (err) => {
      cleanup();
      console.error(err);
      process.exit(1);
    });

    // Enter alt buffer, hide cursor
    process.stdout.write(scr.altBuffer + cursor.hide);

    // Listen for resize
    process.stdout.on('resize', () => {
      this.width = process.stdout.columns || 80;
      this.height = process.stdout.rows || 24;
      this.checkSize();
      this.render();
    });

    // Setup input
    this.input.on('line', (line: string) => {
      if (this.onLineCallback) this.onLineCallback(line);
    });
    this.input.on('redraw', () => this.render());
    this.input.on('quit', () => {
      if (this.onQuitCallback) this.onQuitCallback();
    });
    this.input.start();

    // Show welcome
    this.showWelcome();
    this.render();
  }

  /** Stop the TUI and restore terminal. */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.input.stop();
    this.cleanup();
  }

  /** Force a re-render (e.g., after adding chat messages). */
  render(): void {
    if (!this.running) return;

    if (this.tooSmall) {
      process.stdout.write(scr.clear);
      process.stdout.write(cursor.moveTo(1, 1));
      process.stdout.write(fg.yellow('Terminal too small. Resize to at least 60x15.'));
      return;
    }

    const buf: string[] = [];

    // Row 1: top border + title
    buf.push(this.renderTopBorder());

    // Row 2: header info
    buf.push(this.renderHeader());

    // Row 3: separator after header
    buf.push(this.renderSeparator(' Chat '));

    // Rows 4 to (height - 4): chat area
    const chatAreaHeight = this.height - 6; // header(2) + sep(1) + status(1) + sep(1) + input(1)
    buf.push(...this.renderChatArea(chatAreaHeight));

    // Status separator
    buf.push(this.renderSeparator(' Status '));

    // Status bar content inside the box
    const statusContent = this.status.render(this.width - 4);
    buf.push(this.wrapInBorder(statusContent));

    // Bottom border with input
    buf.push(this.renderInputLine());

    // Write everything at once
    process.stdout.write(scr.clear);
    process.stdout.write(buf.join('\n'));

    // Position cursor at the input location
    const inputRow = this.height;
    const cursorCol = 3 + PROMPT_PREFIX.length + this.input.getBuffer().length;
    process.stdout.write(cursor.moveTo(inputRow, Math.min(cursorCol, this.width - 1)));
    process.stdout.write(cursor.show);
  }

  /** Add a message and re-render. */
  addMessage(role: ChatRole, text: string, stage: Stage = ''): void {
    this.chat.addMessage(role, text, stage);
    this.render();
  }

  /** Append to last assistant message (streaming) and re-render. */
  appendToAssistant(text: string): void {
    this.chat.appendToLast(text);
    this.render();
  }

  /** Update status and re-render. */
  updateStatus(partial: Partial<PipelineStatus>): void {
    this.status.update(partial);
    this.render();
  }

  // --- Private rendering helpers ---

  private checkSize(): void {
    this.tooSmall = this.width < MIN_WIDTH || this.height < MIN_HEIGHT;
  }

  private renderTopBorder(): string {
    const title = ` TAC v${this.opts.version} `;
    const innerWidth = this.width - 2;
    const titleLen = title.length;
    const restLen = innerWidth - titleLen;
    const border = fg.dim(box.topLeft + box.horizontal)
      + fg.bold(title)
      + fg.dim(box.horizontal.repeat(Math.max(0, restLen)) + box.topRight);
    return border;
  }

  private renderHeader(): string {
    const info = ` Provider: ${this.opts.provider} | Model: ${this.opts.model} | Profile: ${this.opts.profile}`;
    return this.wrapInBorder(style.headerBar(padToWidth(info, this.width - 4)));
  }

  private renderSeparator(label = ''): string {
    const innerWidth = this.width - 2;
    if (label) {
      const restLen = innerWidth - label.length;
      return fg.dim(box.teeLeft + label + box.horizontal.repeat(Math.max(0, restLen)) + box.teeRight);
    }
    return fg.dim(box.teeLeft + box.horizontal.repeat(innerWidth) + box.teeRight);
  }

  private renderChatArea(height: number): string[] {
    const contentWidth = this.width - 4; // borders + padding
    const allLines = this.chat.renderLines(contentWidth);

    // Take the last `height` lines (auto-scroll to bottom)
    const visibleLines = allLines.slice(-height);

    const rows: string[] = [];
    for (let i = 0; i < height; i++) {
      const line = i < visibleLines.length ? visibleLines[i] : '';
      rows.push(this.wrapInBorder(padToWidth(' ' + line, this.width - 4)));
    }
    return rows;
  }

  private renderInputLine(): string {
    const inputText = PROMPT_PREFIX + this.input.getBuffer();
    const padded = padToWidth(' ' + inputText, this.width - 4);
    const inner = style.prompt(PROMPT_PREFIX);
    const bufText = this.input.getBuffer();
    const totalUsed = 1 + PROMPT_PREFIX.length + bufText.length;
    const remaining = Math.max(0, this.width - 4 - totalUsed);
    const line = fg.dim(box.bottomLeft + box.horizontal)
      + ' ' + inner + bufText + ' '.repeat(remaining)
      + ' ' + fg.dim(box.bottomRight);
    return line;
  }

  private wrapInBorder(content: string): string {
    return fg.dim(box.vertical) + ' ' + content + ' ' + fg.dim(box.vertical);
  }

  private showWelcome(): void {
    this.chat.addMessage('system', 'Welcome to TAC - Think. Architect. Code.', '');
    this.chat.addMessage('system', [
      'Commands:',
      '  new <idea>     Full pipeline (ASK\u2192DESIGN\u2192SAFE\u2192AUTO\u2192SHIP)',
      '  build <feat>   Smart build',
      '  think <idea>   Explore only',
      '  go             Resume from checkpoint',
      '  ship           Safety + review + PR',
      '  do <action>    Advanced operations',
      '  settings       Configure provider + API key',
      '  status         Current progress',
      '  dashboard      Toggle dashboard view',
      '  help           Show commands',
      '  quit           Exit',
    ].join('\n'), '');
  }

  private cleanup(): void {
    // Restore terminal state
    process.stdout.write(cursor.show + scr.mainBuffer + '\x1b[0m');
    if (process.stdin.isTTY) {
      try { process.stdin.setRawMode(false); } catch {}
    }
  }
}
