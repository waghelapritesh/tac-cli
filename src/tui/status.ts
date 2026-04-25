/**
 * Status bar for TUI.
 * Shows feature name, stage, progress bar, and cost.
 */

import { padToWidth, style } from './ansi.js';
import type { Stage } from './chat.js';

export interface PipelineStatus {
  feature: string;
  stage: Stage;
  stageIndex: number;  // 0-based
  totalStages: number; // typically 5
  cost: number;        // in dollars
}

const DEFAULT_STATUS: PipelineStatus = {
  feature: '(none)',
  stage: '',
  stageIndex: 0,
  totalStages: 5,
  cost: 0,
};

export class StatusBar {
  private status: PipelineStatus = { ...DEFAULT_STATUS };

  update(partial: Partial<PipelineStatus>): void {
    Object.assign(this.status, partial);
  }

  reset(): void {
    this.status = { ...DEFAULT_STATUS };
  }

  getStatus(): PipelineStatus {
    return { ...this.status };
  }

  /**
   * Render the status bar as a single styled string of exactly `width` visible characters.
   */
  render(width: number): string {
    const { feature, stage, stageIndex, totalStages, cost } = this.status;

    const featurePart = `Feature: ${feature}`;
    const stagePart = stage ? `Stage: ${stage} ${stageIndex + 1}/${totalStages}` : 'Stage: IDLE';
    const progressBar = stage ? this.renderProgressBar(stageIndex, totalStages) : '';
    const costPart = `Cost: $${cost.toFixed(2)}`;

    let content = `  ${featurePart}  ${stagePart}  ${progressBar}`;
    // Right-align cost
    const rightPad = width - content.length - costPart.length - 2;
    if (rightPad > 0) {
      content += ' '.repeat(rightPad) + costPart + '  ';
    } else {
      content += `  ${costPart}  `;
    }

    return style.statusBar(padToWidth(content, width));
  }

  private renderProgressBar(current: number, total: number): string {
    const filled = Math.round(((current + 1) / total) * 8);
    const empty = 8 - filled;
    return '[' + '\u2588'.repeat(filled) + '\u2591'.repeat(empty) + ']';
  }
}
