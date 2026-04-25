import { Command } from 'commander';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import readline from 'readline';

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
  .description('Show current feature pipeline status')
  .action(async () => {
    const { PipelineEngine } = await import('./pipeline/engine.js');
    const engine = new PipelineEngine('.tac');
    const state = await engine.loadState();
    if (!state) {
      console.log('No active feature. Use `tac new "idea"` to start a feature.');
      return;
    }
    console.log(`Feature: ${state.description}`);
    console.log(`Stage:   ${state.stage}`);
    console.log(`Mode:    ${state.mode}`);
    console.log(`Started: ${state.startedAt}`);
    console.log(`Updated: ${state.updatedAt}`);
    if (state.stageData.failReason) {
      console.log(`Failed:  ${state.stageData.failReason}`);
    }
  });

program
  .command('new')
  .description('Start a new feature from an idea (ASK→DESIGN→SAFE)')
  .argument('<description>', 'Feature description')
  .action(async (description: string) => {
    const { runPipeline } = await import('./commands/pipeline.js');
    await runPipeline(description, 'full');
  });

program
  .command('think')
  .description('Think through a feature (ASK→DESIGN only)')
  .argument('<description>', 'Feature description')
  .action(async (description: string) => {
    const { runPipeline } = await import('./commands/pipeline.js');
    await runPipeline(description, 'think');
  });

program
  .command('build')
  .description('Build a feature with smart gate (same as new for now)')
  .argument('<description>', 'Feature description')
  .action(async (description: string) => {
    const { runPipeline } = await import('./commands/pipeline.js');
    await runPipeline(description, 'full');
  });

program
  .command('go')
  .description('Resume work from last session')
  .action(async () => {
    const { RecoveryManager } = await import('./session/recovery.js');
    const { SessionManager } = await import('./session/manager.js');
    const { PipelineEngine } = await import('./pipeline/engine.js');

    const recovery = new RecoveryManager(process.cwd());
    const session = new SessionManager(process.cwd());

    // Check for crash
    const crash = await recovery.detectCrash();
    if (crash.crashed) {
      console.log(`Crash detected: ${crash.reason}`);
      const options = await recovery.recover();
      if (options.canResume) {
        console.log(`Last feature: ${options.featureId} (stage: ${options.lastStage})`);
        console.log(`Options: ${options.options.join(', ')}`);
      }
      console.log('Stale lock cleaned. You can now run `tac new` or `tac go` again.');
      return;
    }

    const engine = new PipelineEngine('.tac');
    const state = await engine.loadState();
    if (!state) {
      console.log('No saved state found. Use `tac new "idea"` to start.');
      return;
    }
    console.log(`Resuming: ${state.description} (stage: ${state.stage})`);
    // Future: actually resume from the saved stage
    console.log('Resume functionality coming in a future update.');
  });

program
  .command('dashboard')
  .description('Toggle dashboard view for active pipeline')
  .action(async () => {
    const { PipelineEngine } = await import('./pipeline/engine.js');
    const engine = new PipelineEngine('.tac');
    const state = await engine.loadState();
    if (!state) {
      console.log('No active pipeline. Use `tac new "idea"` to start a feature.');
      return;
    }
    const { TerminalDashboard } = await import('./dashboard/components.js');
    const dashboard = new TerminalDashboard();
    dashboard.render({
      feature: state.description,
      stage: state.stage,
      progress: { current: 0, total: 0 },
      agents: [],
      logs: [],
      cost: { tokens: 0, cents: 0 },
    });
  });

program
  .command('do')
  .description('Run a TAC action (stats, learn, debug, etc.)')
  .argument('[action]', 'Action to run')
  .argument('[args...]', 'Action arguments')
  .action(async (action?: string, args?: string[]) => {
    const { runDo } = await import('./commands/do.js');
    const allArgs = action ? [action, ...(args ?? [])] : [];
    const output = await runDo(allArgs);
    console.log(output);
  });

program
  .command('ship')
  .description('Run SHIP stage (code review + PR) on current feature')
  .action(async () => {
    const { PipelineEngine } = await import('./pipeline/engine.js');
    const engine = new PipelineEngine('.tac');
    const state = await engine.loadState();
    if (!state) {
      console.log('No active feature. Use `tac new "idea"` to start a feature.');
      return;
    }
    console.log(`Running SHIP stage for: ${state.description}`);
    console.log('Use `tac new` for full pipeline or `tac do review` for standalone review.');
  });

// Stub commands for future plans
const stubs = [
  { name: 'ask', desc: 'Ask questions about the codebase' },
  { name: 'design', desc: 'Design a feature with AI' },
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
