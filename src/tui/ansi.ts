/**
 * ANSI escape code helpers for TUI rendering.
 * No external dependencies — raw escape sequences only.
 */

// Cursor control
export const cursor = {
  hide: '\x1b[?25l',
  show: '\x1b[?25h',
  moveTo: (row: number, col: number) => `\x1b[${row};${col}H`,
  moveToCol: (col: number) => `\x1b[${col}G`,
  up: (n = 1) => `\x1b[${n}A`,
  down: (n = 1) => `\x1b[${n}B`,
  right: (n = 1) => `\x1b[${n}C`,
  left: (n = 1) => `\x1b[${n}D`,
  save: '\x1b[s',
  restore: '\x1b[u',
};

// Screen control
export const screen = {
  clear: '\x1b[2J\x1b[H',
  clearLine: '\x1b[2K',
  clearDown: '\x1b[J',
  altBuffer: '\x1b[?1049h',
  mainBuffer: '\x1b[?1049l',
};

// Colors (foreground)
export const fg = {
  black: (s: string) => `\x1b[30m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  blue: (s: string) => `\x1b[34m${s}\x1b[0m`,
  magenta: (s: string) => `\x1b[35m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
  white: (s: string) => `\x1b[37m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  brightWhite: (s: string) => `\x1b[97m${s}\x1b[0m`,
};

// Background colors
export const bg = {
  blue: (s: string) => `\x1b[44m${s}\x1b[0m`,
  green: (s: string) => `\x1b[42m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[46m${s}\x1b[0m`,
  red: (s: string) => `\x1b[41m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[43m${s}\x1b[0m`,
  magenta: (s: string) => `\x1b[45m${s}\x1b[0m`,
  white: (s: string) => `\x1b[47m${s}\x1b[0m`,
};

// Combined styles
export const style = {
  headerBar: (s: string) => `\x1b[1;97;44m${s}\x1b[0m`,  // bold white on blue
  statusBar: (s: string) => `\x1b[1;30;46m${s}\x1b[0m`,   // bold black on cyan
  border: (s: string) => `\x1b[2;37m${s}\x1b[0m`,         // dim white
  error: (s: string) => `\x1b[1;31m${s}\x1b[0m`,          // bold red
  success: (s: string) => `\x1b[1;32m${s}\x1b[0m`,        // bold green
  prompt: (s: string) => `\x1b[1;36m${s}\x1b[0m`,         // bold cyan
};

// Box drawing characters
export const box = {
  topLeft: '┌',
  topRight: '┐',
  bottomLeft: '└',
  bottomRight: '┘',
  horizontal: '─',
  vertical: '│',
  teeLeft: '├',
  teeRight: '┤',
  teeDown: '┬',
  teeUp: '┴',
  cross: '┼',
};

/**
 * Strip ANSI escape codes from a string to get visible length.
 */
export function stripAnsi(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

/**
 * Visible length of a string (excluding ANSI codes).
 */
export function visibleLength(s: string): number {
  return stripAnsi(s).length;
}

/**
 * Pad a string (that may contain ANSI codes) to a visible width.
 */
export function padToWidth(s: string, width: number, char = ' '): string {
  const visible = visibleLength(s);
  if (visible >= width) return s;
  return s + char.repeat(width - visible);
}

/**
 * Truncate a plain string to maxLen, adding ellipsis if needed.
 */
export function truncate(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + '\u2026';
}
