import { Command } from 'commander';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read version from package.json
let version = '6.0.0';
try {
  const pkgPath = path.resolve(__dirname, '..', 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    version = pkg.version;
  }
} catch {}

const program = new Command();

program
  .name('tac')
  .description('TAC - Think, Act, Code: AI-assisted development CLI')
  .version(version);

program
  .command('settings')
  .description('Configure TAC settings and API keys')
  .action(async () => {
    const { runSettings } = await import('./commands/settings.js');
    await runSettings();
  });

program
  .command('status')
  .description('Show current feature status')
  .action(() => {
    console.log('No active feature. Use `tac` to start a REPL session or `tac new` to start a feature.');
  });

// Stub commands for future plans
const stubs = [
  { name: 'new', desc: 'Start a new feature from an idea' },
  { name: 'ask', desc: 'Ask questions about the codebase' },
  { name: 'design', desc: 'Design a feature with AI' },
  { name: 'build', desc: 'Build a feature with AI' },
  { name: 'go', desc: 'Resume work from last session' },
  { name: 'init', desc: 'Initialize TAC in a project' },
];

for (const stub of stubs) {
  program
    .command(stub.name)
    .description(stub.desc)
    .action(() => {
      console.log(`\`tac ${stub.name}\` is coming in a future plan. Stay tuned!`);
    });
}

// Default action (no command) -> REPL
program
  .action(async () => {
    const { TacRepl } = await import('./repl/repl.js');
    const { Settings } = await import('./config/settings.js');
    const { AuthManager } = await import('./config/auth.js');
    const { AIRouter } = await import('./providers/router.js');

    const settings = Settings.load();
    const auth = new AuthManager();
    const router = new AIRouter(settings, auth);
    const repl = new TacRepl(router, settings, auth);
    await repl.start();
  });

program.parse();
