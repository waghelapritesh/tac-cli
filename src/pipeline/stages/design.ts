import type { AIProvider, AIRequest, Tool as AITool } from '../../providers/types.js';
import type { QAPair } from './ask.js';

export interface Approach {
  name: string;
  description: string;
  recommended: boolean;
}

/**
 * Parse AI response to extract design approaches.
 *
 * Expected format:
 *   APPROACH: Monorepo with shared types
 *   DESCRIPTION: Single repo with packages for frontend and backend...
 *   RECOMMENDED
 *
 *   APPROACH: Separate repos
 *   DESCRIPTION: Independent repos with API contract...
 */
export function parseDesignApproaches(text: string): Approach[] {
  const approaches: Approach[] = [];
  const blocks = text.split(/(?=APPROACH:)/);

  for (const block of blocks) {
    const nameMatch = block.match(/APPROACH:\s*(.+?)(?:\n|$)/);
    if (!nameMatch) continue;

    const descMatch = block.match(/DESCRIPTION:\s*([\s\S]+?)(?=(?:APPROACH:|RECOMMENDED|$))/);
    const isRecommended = block.includes('RECOMMENDED');

    approaches.push({
      name: nameMatch[1].trim(),
      description: descMatch ? descMatch[1].trim() : '',
      recommended: isRecommended,
    });
  }

  return approaches;
}

const DESIGN_SYSTEM_PROMPT = `You are a senior software architect creating a design for a feature.

Phase 1 - Approaches (when asked to propose approaches):
Present 2-3 design approaches using this format:

APPROACH: <name>
DESCRIPTION: <1-2 paragraph description with trade-offs>
RECOMMENDED (add this line only for the recommended approach)

Phase 2 - Full Spec (when asked to generate spec for chosen approach):
Generate a detailed implementation spec in markdown format covering:
- Architecture overview
- File changes (new files, modified files)
- Key interfaces/types
- Implementation steps
- Edge cases and error handling

You have access to tools to read the codebase. Use them to ground your design in existing patterns.`;

export class DesignStage {
  buildApproachRequest(
    description: string,
    qaHistory: QAPair[],
    aiTools: AITool[],
    model: string,
  ): AIRequest {
    const qaText = qaHistory
      .map(qa => `Q: ${qa.question}\nA: ${qa.answer}`)
      .join('\n\n');

    return {
      messages: [
        {
          role: 'user',
          content: `Design a feature: ${description}\n\nContext from Q&A:\n${qaText}\n\nPropose 2-3 design approaches. Mark one as RECOMMENDED.`,
        },
      ],
      model,
      system: DESIGN_SYSTEM_PROMPT,
      tools: aiTools,
    };
  }

  buildSpecRequest(
    description: string,
    qaHistory: QAPair[],
    chosenApproach: Approach,
    aiTools: AITool[],
    model: string,
  ): AIRequest {
    const qaText = qaHistory
      .map(qa => `Q: ${qa.question}\nA: ${qa.answer}`)
      .join('\n\n');

    return {
      messages: [
        {
          role: 'user',
          content: `Generate a full implementation spec for: ${description}\n\nChosen approach: ${chosenApproach.name}\n${chosenApproach.description}\n\nContext:\n${qaText}\n\nProvide a detailed markdown spec.`,
        },
      ],
      model,
      system: DESIGN_SYSTEM_PROMPT,
      tools: aiTools,
    };
  }
}
