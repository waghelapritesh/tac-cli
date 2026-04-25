import readline from 'readline';
import chalk from 'chalk';
import { PipelineEngine } from '../pipeline/engine.js';
import { Stage } from '../pipeline/types.js';
import { AskStage, parseAskResponse } from '../pipeline/stages/ask.js';
import { DesignStage, parseDesignApproaches } from '../pipeline/stages/design.js';
import { SafeStage, parseSafeResponse } from '../pipeline/stages/safe.js';
import { AutoStage } from '../pipeline/stages/auto.js';
import { ToolRegistry } from '../tools/registry.js';
import { ToolExecutor } from '../tools/executor.js';
import { ReadTool } from '../tools/read.js';
import { WriteTool } from '../tools/write.js';
import { EditTool } from '../tools/edit.js';
import { BashTool } from '../tools/bash.js';
import { GlobTool } from '../tools/glob.js';
import { GrepTool } from '../tools/grep.js';
import { GitTool } from '../tools/git.js';
import { Settings } from '../config/settings.js';
import { AuthManager } from '../config/auth.js';
import { AIRouter } from '../providers/router.js';
import { SessionManager } from '../session/manager.js';
import { PipelineEventBus } from '../agents/events.js';
import { DashboardManager } from '../dashboard/manager.js';
import type { QAPair } from '../pipeline/stages/ask.js';
import type { AIProvider } from '../providers/types.js';
import fs from 'fs';
import path from 'path';

function createToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register(new ReadTool());
  registry.register(new WriteTool());
  registry.register(new EditTool());
  registry.register(new BashTool());
  registry.register(new GlobTool());
  registry.register(new GrepTool());
  registry.register(new GitTool());
  return registry;
}

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export async function runPipeline(description: string, mode: 'full' | 'think'): Promise<void> {
  const engine = new PipelineEngine('.tac');
  const registry = createToolRegistry();
  const aiTools = registry.toAITools();
  const session = new SessionManager(process.cwd());
  const bus = new PipelineEventBus();
  const dashboardMgr = new DashboardManager(bus);

  // Initialize session
  await session.init();

  // Check for existing lock
  const lockCheck = await session.checkLock();
  if (lockCheck.locked && !lockCheck.stale) {
    console.log(chalk.red('Another TAC instance is running. Use `tac go` to resume or wait.'));
    return;
  }
  if (lockCheck.locked && lockCheck.stale) {
    console.log(chalk.yellow('Cleaning up stale lock from crashed session...'));
    await session.releaseLock();
  }

  // Acquire lock and start heartbeat
  await session.createLock(description);
  session.startHeartbeat();
  dashboardMgr.setFeature(description);
  dashboardMgr.start();

  // Get AI provider
  let provider: AIProvider;
  let model: string;
  try {
    const settings = Settings.load();
    const auth = new AuthManager();
    const router = new AIRouter(settings, auth);
    const result = router.getProvider('ask');
    provider = result.provider;
    model = result.model;
  } catch (err: any) {
    console.log(chalk.red(`No AI provider available: ${err.message}`));
    console.log('Run `tac settings` to configure an API key.');
    return;
  }

  console.log(chalk.bold(`\nStarting feature: ${description}`));
  console.log(chalk.dim(`Mode: ${mode} | Provider: ${provider.name} | Model: ${model}\n`));

  await engine.start(description, mode);

  try {
    // === ASK STAGE ===
    console.log(chalk.cyan.bold('=== ASK Stage ===\n'));
    const askStage = new AskStage();
    const qaHistory: QAPair[] = [];

    for (let i = 0; i < 10; i++) {
      const request = askStage.buildRequest(description, qaHistory, aiTools, model);
      const response = await provider.send(request);
      const parsed = parseAskResponse(response.text);

      if (parsed.complete) {
        console.log(chalk.green('ASK stage complete.\n'));
        break;
      }

      if (parsed.question) {
        console.log(chalk.yellow(`Q: ${parsed.question}`));
        if (parsed.options) {
          parsed.options.forEach((opt, i) => console.log(chalk.dim(`  ${i + 1}. ${opt}`)));
        }
        const answer = await prompt('> ');
        qaHistory.push({ question: parsed.question, options: parsed.options, answer });
      }
    }

    engine.setStageData('qa_history', qaHistory);
    await engine.advanceTo(Stage.DESIGN);

    // === DESIGN STAGE ===
    console.log(chalk.cyan.bold('=== DESIGN Stage ===\n'));
    const designStage = new DesignStage();

    // Get approaches
    const approachReq = designStage.buildApproachRequest(description, qaHistory, aiTools, model);
    const approachResp = await provider.send(approachReq);
    const approaches = parseDesignApproaches(approachResp.text);

    let chosenApproach;
    if (approaches.length > 0) {
      console.log(chalk.yellow('Design approaches:\n'));
      approaches.forEach((a, i) => {
        const tag = a.recommended ? chalk.green(' [RECOMMENDED]') : '';
        console.log(chalk.bold(`  ${i + 1}. ${a.name}${tag}`));
        console.log(chalk.dim(`     ${a.description}\n`));
      });
      const choice = await prompt('Choose approach (number): ');
      const idx = parseInt(choice, 10) - 1;
      chosenApproach = approaches[idx] ?? approaches.find(a => a.recommended) ?? approaches[0];
    } else {
      // AI didn't produce structured approaches — use the raw response as the spec
      chosenApproach = { name: 'AI Design', description: approachResp.text, recommended: true };
    }

    // Generate full spec
    const specReq = designStage.buildSpecRequest(description, qaHistory, chosenApproach, aiTools, model);
    const specResp = await provider.send(specReq);
    const spec = specResp.text;

    // Save spec
    const historyDir = path.join('.tac', 'history', engine.getState().featureId);
    fs.mkdirSync(historyDir, { recursive: true });
    fs.writeFileSync(path.join(historyDir, 'DESIGN.md'), spec, 'utf-8');

    engine.setStageData('spec', spec);
    engine.setStageData('chosen_approach', chosenApproach.name);
    console.log(chalk.green(`Design spec saved to ${historyDir}/DESIGN.md\n`));

    if (mode === 'think') {
      await engine.advanceTo(Stage.DONE);
      console.log(chalk.green.bold('Think mode complete. Design spec is ready.'));
      return;
    }

    await engine.advanceTo(Stage.SAFE);

    // === SAFE STAGE ===
    console.log(chalk.cyan.bold('=== SAFE Stage ===\n'));
    const safeStage = new SafeStage();
    const safeReq = safeStage.buildRequest(spec, aiTools, model);
    const safeResp = await provider.send(safeReq);
    const verdict = parseSafeResponse(safeResp.text);

    // Save verdict
    fs.writeFileSync(path.join(historyDir, 'SAFE.md'), safeResp.text, 'utf-8');

    if (verdict.pass) {
      console.log(chalk.green.bold('SAFE: PASS'));
    } else {
      console.log(chalk.red.bold('SAFE: FAIL'));
      verdict.issues.forEach(i => console.log(chalk.red(`  ISSUE: ${i}`)));
    }
    verdict.warnings.forEach(w => console.log(chalk.yellow(`  WARNING: ${w}`)));

    engine.setStageData('safe_verdict', verdict);

    if (!verdict.pass) {
      console.log(chalk.red('\nSAFE stage failed. Fix issues before proceeding.'));
      await engine.advanceTo(Stage.DONE);
      return;
    }

    await engine.advanceTo(Stage.AUTO);

    // === AUTO STAGE ===
    console.log(chalk.cyan.bold('\n=== AUTO Stage ===\n'));
    const autoStage = new AutoStage();
    const autoResult = await autoStage.execute(
      spec,
      engine.getState().featureId,
      provider,
      registry,
      {
        workDir: process.cwd(),
        stackProfile: 'auto-detected',
        learnings: [],
      },
      historyDir,
    );

    engine.setStageData('auto_result', {
      success: autoResult.success,
      totalWaves: autoResult.totalWaves,
      totalTasks: autoResult.totalTasks,
      tasksCompleted: autoResult.tasksCompleted,
      tasksFailed: autoResult.tasksFailed,
    });

    if (autoResult.success) {
      console.log(chalk.green.bold(`AUTO: COMPLETE — ${autoResult.tasksCompleted}/${autoResult.totalTasks} tasks across ${autoResult.totalWaves} waves`));
    } else {
      console.log(chalk.yellow.bold(`AUTO: PARTIAL — ${autoResult.tasksCompleted}/${autoResult.totalTasks} tasks, ${autoResult.tasksFailed} failed`));
    }

    await engine.advanceTo(Stage.SHIP);

    // === SHIP STAGE ===
    console.log(chalk.cyan.bold('\n=== SHIP Stage ===\n'));
    const { ShipStage } = await import('../pipeline/stages/ship.js');
    const shipStage = new ShipStage();
    const shipResult = await shipStage.execute(
      engine.getState().featureId,
      provider,
      registry,
      historyDir,
    );

    engine.setStageData('ship_result', {
      success: shipResult.success,
      prCreated: shipResult.prCreated,
      prUrl: shipResult.prUrl,
      findingsCount: shipResult.reviewResult.findings.length,
    });

    if (shipResult.success) {
      console.log(chalk.green.bold(`SHIP: ${shipResult.summary}`));
    } else {
      console.log(chalk.red.bold(`SHIP: ${shipResult.summary}`));
      shipResult.reviewResult.findings
        .filter(f => f.severity === 'CRITICAL')
        .forEach(f => console.log(chalk.red(`  CRITICAL: ${f.description}`)));
    }

    await engine.advanceTo(Stage.DONE);
    console.log(chalk.green.bold('\nPipeline complete.'));
  } catch (err: any) {
    await engine.fail(err.message);
    console.log(chalk.red(`Pipeline failed: ${err.message}`));
  } finally {
    // Always clean up session
    dashboardMgr.stop();
    session.stopHeartbeat();
    session.removeHeartbeat();
    await session.releaseLock();
  }
}
