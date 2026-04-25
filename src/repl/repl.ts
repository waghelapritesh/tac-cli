import readline from 'readline';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AIRouter } from '../providers/router.js';
import { Settings } from '../config/settings.js';
import { AuthManager } from '../config/auth.js';
import type { Message } from '../providers/types.js';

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

  async start(): Promise<void> {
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
