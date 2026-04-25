import { Command } from 'commander';
import { loginCommand } from './commands/login.js';
import { initProject } from './commands/init.js';
import { thinkCommand } from './commands/think.js';
import { statusCommand } from './commands/status.js';

const nodeVersion = parseInt(process.versions.node.split('.')[0], 10);
if (nodeVersion < 22) {
  console.error(`TAC requires Node.js >= 22. You have ${process.version}.`);
  process.exit(1);
}

const program = new Command();
program.name('tac').description('TAC — Think. Architect. Code.').version('0.1.0');

program.command('init').description('Initialize TAC in current project')
  .option('--stack <stack>', 'Override detected stack')
  .action(async (opts) => { await initProject({ stack: opts.stack }); });

program.command('login').description('Set up AI provider authentication')
  .option('--provider <provider>', 'Provider name')
  .option('--key <key>', 'API key')
  .action(async (opts) => { await loginCommand(opts); });

program.command('think <idea>').description('Explore an idea — ASK + DESIGN stages')
  .action(async (idea) => { await thinkCommand(idea); });

program.command('status').description('Show project and feature status')
  .action(() => { statusCommand(); });

program.parse();
