import readline from 'readline';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AIRouter } from '../providers/router.js';
import { Settings } from '../config/settings.js';
import { AuthManager } from '../config/auth.js';
import type { Message } from '../providers/types.js';
import { TUIScreen } from '../tui/screen.js';

const COMMANDS = ['quit', 'exit', 'help', 'clear', 'model', 'status', 'settings'];

interface ParsedCommand {
  name: string;
  args: string;
}

export class TacRepl {
  private messages: Message[] = [];
  private router: AIRouter;
  private settings: Settings;
  private auth: AuthManager;
  private historyFile: string;

  constructor(router: AIRouter, settings: Settings, auth: AuthManager) {
    this.router = router;
    this.settings = settings;
    this.auth = auth;
    this.historyFile = path.join(os.homedir(), '.tac', 'repl_history');
  }

  isCommand(input: string): boolean {
    if (!input.startsWith('/')) return false;
    const name = input.slice(1).split(/\s+/)[0].toLowerCase();
    return COMMANDS.includes(name);
  }

  parseCommand(input: string): ParsedCommand {
    const parts = input.slice(1).split(/\s+/);
    return {
      name: parts[0].toLowerCase(),
      args: parts.slice(1).join(' '),
    };
  }

  handleCommand(name: string, args: string = ''): string | null {
    switch (name) {
      case 'quit':
      case 'exit':
        return '__QUIT__';
      case 'help':
        return [
          'Available commands:',
          '  /help     - Show this help',
          '  /clear    - Clear conversation history',
          '  /model    - Show or set current model',
          '  /status   - Show current status',
          '  /settings - Open settings',
          '  /quit     - Exit REPL',
        ].join('\n');
      case 'clear':
        this.messages = [];
        return 'Conversation cleared.';
      case 'model':
        if (args) {
          this.settings.defaultModel = args;
          return `Model set to: ${args}`;
        }
        return `Current model: ${this.settings.defaultModel} (profile: ${this.settings.profile})`;
      case 'status':
        return `Provider: ${this.settings.defaultProvider} | Model: ${this.settings.defaultModel} | Profile: ${this.settings.profile} | Messages: ${this.messages.length}`;
      case 'settings':
        return 'Use `tac settings` to configure. (Not available inside REPL)';
      default:
        return `Unknown command: /${name}. Type /help for available commands.`;
    }
  }

  addMessage(msg: Message): void {
    this.messages.push(msg);
  }

  getMessages(): Message[] {
    return [...this.messages];
  }

  async processInput(input: string, onText: (text: string) => void): Promise<void> {
    this.messages.push({ role: 'user', content: input });

    try {
      const { provider, model } = this.router.getProvider();
      const request = {
        messages: this.messages,
        model,
        maxTokens: 4096,
      };

      let fullResponse = '';
      for await (const chunk of provider.stream(request)) {
        if (chunk.type === 'text' && chunk.text) {
          fullResponse += chunk.text;
          onText(chunk.text);
        } else if (chunk.type === 'done') {
          onText(`\n\n[tokens: ${chunk.inputTokens ?? '?'}in/${chunk.outputTokens ?? '?'}out]`);
        }
      }

      this.messages.push({ role: 'assistant', content: fullResponse });
    } catch (err: any) {
      const errMsg = err.message ?? String(err);
      onText(`\nError: ${errMsg}`);
      // Remove the failed user message
      this.messages.pop();
    }
  }

  /**
   * Check if we can use full-screen TUI (TTY + large enough terminal).
   */
  private canUseTUI(): boolean {
    if (!process.stdin.isTTY || !process.stdout.isTTY) return false;
    const cols = process.stdout.columns || 0;
    const rows = process.stdout.rows || 0;
    return cols >= 60 && rows >= 15;
  }

  async start(): Promise<void> {
    if (this.canUseTUI()) {
      await this.startTUI();
    } else {
      await this.startClassicRepl();
    }
  }

  /**
   * Full-screen TUI mode.
   */
  private async startTUI(): Promise<void> {
    // Read version
    let version = '6.0.0';
    try {
      const pkgPath = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..', '..', 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        version = pkg.version;
      }
    } catch {}

    const tui = new TUIScreen({
      version,
      provider: this.settings.defaultProvider,
      model: this.settings.defaultModel,
      profile: this.settings.profile,
    });

    // Load history
    try {
      if (fs.existsSync(this.historyFile)) {
        const lines = fs.readFileSync(this.historyFile, 'utf-8').split('\n').filter(Boolean);
        // Input handler will use this for up/down arrow
        (tui as any).input?.setHistory?.(lines.slice(-1000));
      }
    } catch {}

    return new Promise<void>((resolve) => {
      tui.onQuit(() => {
        tui.stop();
        resolve();
      });

      tui.onLine(async (line: string) => {
        if (!line) {
          tui.render();
          return;
        }

        // Save to history file
        this.appendHistory(line);

        // Handle slash commands
        if (this.isCommand(line)) {
          const { name, args } = this.parseCommand(line);
          const result = this.handleCommand(name, args);
          if (result === '__QUIT__') {
            tui.stop();
            resolve();
            return;
          }
          if (result) {
            tui.addMessage('system', result);
          }
          tui.render();
          return;
        }

        // Handle TAC commands (non-slash)
        const parts = line.split(/\s+/);
        const cmd = parts[0].toLowerCase();
        const cmdArgs = parts.slice(1).join(' ');

        if (cmd === 'quit' || cmd === 'exit') {
          tui.stop();
          resolve();
          return;
        }

        if (cmd === 'help') {
          tui.addMessage('system', [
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
            '  /help          Slash commands',
            '  quit           Exit',
          ].join('\n'));
          return;
        }

        if (cmd === 'status') {
          const result = this.handleCommand('status');
          if (result) tui.addMessage('system', result);
          return;
        }

        if (cmd === 'settings') {
          tui.addMessage('system', 'Use `tac settings` from command line to configure.');
          return;
        }

        // Chat input — send to AI
        tui.addMessage('user', line);

        // Start streaming assistant response
        tui.getChat().addMessage('assistant', '', '');
        await this.processInput(line, (text) => {
          tui.appendToAssistant(text);
        });
      });

      tui.start();
    });
  }

  /**
   * Classic readline REPL (fallback for non-TTY / small terminals).
   */
  private async startClassicRepl(): Promise<void> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: '\ntac> ',
      historySize: 1000,
    });

    // Load history
    this.loadHistory(rl);

    console.log(`TAC v6.0 REPL`);
    console.log(`Provider: ${this.settings.defaultProvider} | Model: ${this.settings.defaultModel} | Profile: ${this.settings.profile}`);
    console.log(`Type /help for commands, /quit to exit.\n`);

    rl.prompt();

    rl.on('line', async (line: string) => {
      const input = line.trim();
      if (!input) {
        rl.prompt();
        return;
      }

      // Save to history
      this.appendHistory(input);

      if (this.isCommand(input)) {
        const { name, args } = this.parseCommand(input);
        const result = this.handleCommand(name, args);
        if (result === '__QUIT__') {
          console.log('Goodbye!');
          rl.close();
          return;
        }
        if (result) console.log(result);
        rl.prompt();
        return;
      }

      // Process as chat input
      process.stdout.write('\n');
      await this.processInput(input, (text) => {
        process.stdout.write(text);
      });
      process.stdout.write('\n');
      rl.prompt();
    });

    rl.on('close', () => {
      process.exit(0);
    });
  }

  private loadHistory(rl: readline.Interface): void {
    try {
      if (fs.existsSync(this.historyFile)) {
        const lines = fs.readFileSync(this.historyFile, 'utf-8').split('\n').filter(Boolean);
        // readline.Interface has a `history` property in Node
        (rl as any).history = lines.reverse().slice(0, 1000);
      }
    } catch {}
  }

  private appendHistory(line: string): void {
    try {
      const dir = path.dirname(this.historyFile);
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(this.historyFile, line + '\n');
    } catch {}
  }
}
