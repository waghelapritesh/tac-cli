import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import type { AIProvider, AIRequest, AIResponse } from '../../providers/types.js';
import type { ToolRegistry } from '../../tools/registry.js';

export interface ReviewFinding {
  severity: 'CRITICAL' | 'MAJOR' | 'MINOR' | 'INFO';
  description: string;
  file?: string;
  line?: number;
}

export interface ReviewResult {
  pass: boolean;
  findings: ReviewFinding[];
}

export interface ShipResult {
  success: boolean;
  reviewResult: ReviewResult;
  prCreated: boolean;
  prUrl?: string;
  summary: string;
}

const REVIEW_SYSTEM_PROMPT = `You are a code reviewer. Review the provided diff for:
1. Security vulnerabilities
2. Logic errors or bugs
3. Performance issues
4. Missing error handling
5. Code style concerns

Respond with findings in this format:
FINDING: CRITICAL|MAJOR|MINOR|INFO: <description>

If no critical issues found, end with:
REVIEW_PASS: true

If critical issues found, end with:
REVIEW_PASS: false`;

export function parseReviewResponse(text: string): ReviewResult {
  const findings: ReviewFinding[] = [];

  const findingRegex = /FINDING:\s*(CRITICAL|MAJOR|MINOR|INFO):\s*(.+?)(?:\n|$)/g;
  let match;
  while ((match = findingRegex.exec(text)) !== null) {
    findings.push({
      severity: match[1] as ReviewFinding['severity'],
      description: match[2].trim(),
    });
  }

  const passMatch = text.match(/REVIEW_PASS:\s*(true|false)/i);
  const pass = passMatch ? passMatch[1].toLowerCase() === 'true' : findings.every(f => f.severity !== 'CRITICAL');

  return { pass, findings };
}

export class ShipStage {
  async execute(
    featureId: string,
    provider: AIProvider,
    tools: ToolRegistry,
    historyDir?: string,
    diff?: string,
  ): Promise<ShipResult> {
    // 1. Get diff (use provided or try git)
    const codeDiff = diff ?? await this.getDiff();

    // 2. Run code review
    const reviewRequest: AIRequest = {
      messages: [
        {
          role: 'user',
          content: `Review this code diff for issues:\n\n\`\`\`diff\n${codeDiff}\n\`\`\`\n\nProvide your review findings.`,
        },
      ],
      model: 'auto',
      system: REVIEW_SYSTEM_PROMPT,
    };

    const reviewResponse = await provider.send(reviewRequest);
    const reviewResult = parseReviewResponse(reviewResponse.text);

    // Save review to history
    if (historyDir) {
      fs.mkdirSync(historyDir, { recursive: true });
      fs.writeFileSync(path.join(historyDir, 'SHIP-REVIEW.md'), reviewResponse.text, 'utf-8');
    }

    // 3. If CRITICAL findings, block
    if (!reviewResult.pass) {
      return {
        success: false,
        reviewResult,
        prCreated: false,
        summary: `SHIP blocked: ${reviewResult.findings.filter(f => f.severity === 'CRITICAL').length} critical issue(s) found`,
      };
    }

    // 4. Try to create PR
    const prResult = await this.tryCreatePR(featureId, codeDiff);

    return {
      success: true,
      reviewResult,
      prCreated: prResult.created,
      prUrl: prResult.url,
      summary: prResult.created
        ? `SHIP complete: PR created at ${prResult.url}`
        : `SHIP complete: ${prResult.fallbackSummary}`,
    };
  }

  private async getDiff(): Promise<string> {
    return new Promise((resolve) => {
      exec('git diff HEAD~1', { maxBuffer: 1024 * 1024 }, (error, stdout) => {
        if (error || !stdout.trim()) {
          resolve('(no diff available)');
        } else {
          resolve(stdout);
        }
      });
    });
  }

  private async tryCreatePR(featureId: string, diff: string): Promise<{
    created: boolean;
    url?: string;
    fallbackSummary?: string;
  }> {
    return new Promise((resolve) => {
      exec('gh --version', (error) => {
        if (error) {
          // gh not available — generate fallback summary
          const title = `feat: ${featureId}`;
          const body = `## Summary\nAutomated PR for feature: ${featureId}\n\n## Changes\n${diff.slice(0, 500)}...`;
          resolve({
            created: false,
            fallbackSummary: `PR draft (gh not installed):\n  Title: ${title}\n  Body: ${body.slice(0, 200)}...`,
          });
          return;
        }

        // gh available — attempt PR creation
        const title = `feat: ${featureId}`;
        const body = `Automated PR for feature: ${featureId}`;
        exec(`gh pr create --title "${title}" --body "${body}"`, (prError, prStdout) => {
          if (prError) {
            resolve({
              created: false,
              fallbackSummary: `PR creation failed: ${prError.message}`,
            });
          } else {
            resolve({
              created: true,
              url: prStdout.trim(),
            });
          }
        });
      });
    });
  }
}
