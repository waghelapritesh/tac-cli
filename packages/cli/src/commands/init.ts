import * as p from '@clack/prompts';
import { StateManager, detectStack } from '@tac/core';

interface InitOpts {
  projectRoot?: string;
  stack?: string;
  nonInteractive?: boolean;
}

export async function initProject(opts: InitOpts): Promise<void> {
  const projectRoot = opts.projectRoot ?? process.cwd();
  if (!opts.nonInteractive) p.intro('tac init');

  const state = new StateManager(projectRoot);
  if (state.isInitialized()) {
    if (!opts.nonInteractive) p.log.warn('Project already initialized.');
    return;
  }

  const detectedStack = opts.stack ?? detectStack(projectRoot);
  if (!opts.nonInteractive) p.log.info(`Detected stack: ${detectedStack}`);

  state.init();
  const name = projectRoot.split(/[/\\]/).pop() ?? 'unknown';
  state.saveProject({ name, stack: detectedStack, provider: 'anthropic' });

  if (!opts.nonInteractive) {
    p.log.success('Project initialized');
    p.log.info(`Stack: ${detectedStack}`);
    p.outro('Run tac login to set up your API key, then tac think "your idea"');
  }
}
