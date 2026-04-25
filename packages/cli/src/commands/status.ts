import * as p from '@clack/prompts';
import { StateManager } from '@tac/core';

export function statusCommand(): void {
  const state = new StateManager(process.cwd());
  if (!state.isInitialized()) { p.log.warn('Not a TAC project. Run: tac init'); return; }

  const project = state.loadProject();
  const feature = state.loadFeature();
  if (!project) { p.log.warn('No project config found.'); return; }

  p.log.info(`Project: ${project.name} (${project.stack})`);
  p.log.info(`Provider: ${project.provider}`);

  if (feature) {
    p.log.info(`Feature: ${feature.feature}`);
    p.log.info(`Stage: ${feature.stage}${feature.substage ? ` · ${feature.substage}` : ''}`);
    p.log.info(`Cost: $${feature.checkpoint.costUsd.toFixed(2)}`);
  } else {
    p.log.info('No active feature. Run: tac think "your idea"');
  }
}
