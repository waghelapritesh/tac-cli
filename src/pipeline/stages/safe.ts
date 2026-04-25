import type { AIRequest, Tool as AITool } from '../../providers/types.js';

export interface SafeVerdict {
  pass: boolean;
  issues: string[];
  warnings: string[];
}

/**
 * Parse AI response for safety verification.
 *
 * Expected format:
 *   SAFE_PASS: true|false
 *   ISSUE: <critical issue description>
 *   WARNING: <non-critical warning>
 */
export function parseSafeResponse(text: string): SafeVerdict {
  const passMatch = text.match(/SAFE_PASS:\s*(true|false)/i);
  const pass = passMatch ? passMatch[1].toLowerCase() === 'true' : false;

  const issues: string[] = [];
  const issueRegex = /ISSUE:\s*(.+?)(?:\n|$)/g;
  let match;
  while ((match = issueRegex.exec(text)) !== null) {
    issues.push(match[1].trim());
  }

  const warnings: string[] = [];
  const warningRegex = /WARNING:\s*(.+?)(?:\n|$)/g;
  while ((match = warningRegex.exec(text)) !== null) {
    warnings.push(match[1].trim());
  }

  return { pass, issues, warnings };
}

const SAFE_SYSTEM_PROMPT = `You are a security and safety reviewer for software designs.

Review the provided design spec for:
1. Security vulnerabilities (injection, auth bypass, data exposure)
2. Breaking changes to existing functionality
3. Performance concerns (N+1 queries, unbounded loops, memory leaks)
4. Missing error handling
5. Data integrity risks

Respond with:
SAFE_PASS: true (if safe to proceed) or SAFE_PASS: false (if critical issues found)

For each issue found:
ISSUE: <description of critical issue that must be fixed>

For non-critical concerns:
WARNING: <description of concern>

You have access to tools to read the codebase. Use them to verify the design won't break existing code.`;

export class SafeStage {
  buildRequest(
    spec: string,
    aiTools: AITool[],
    model: string,
  ): AIRequest {
    return {
      messages: [
        {
          role: 'user',
          content: `Review this design spec for safety and security:\n\n${spec}\n\nProvide your safety verdict.`,
        },
      ],
      model,
      system: SAFE_SYSTEM_PROMPT,
      tools: aiTools,
    };
  }
}
