import type { AIProvider } from '../providers/types.js';
import type { AgentTask, Wave, ExecutionPlan } from './types.js';

const PLAN_SYSTEM_PROMPT = `You are a task decomposition engine. Given a design spec, break it into small, independent implementation tasks.

For each task, output in this exact format:

TASK: <unique-id like task-1, task-2, etc.>
DESCRIPTION: <what this task does>
CREATE: <file to create> (one per line, can have multiple CREATE lines)
MODIFY: <file to modify> (one per line, can have multiple MODIFY lines)
TEST: <test file> (one per line, can have multiple TEST lines)
DEPENDS: <comma-separated task IDs this depends on, or "none">

Rules:
1. Each task should be small enough for one agent to handle (1-3 files max)
2. Order dependencies correctly — foundational types/interfaces first
3. Each task MUST have at least one TEST file
4. Tasks with no dependencies can run in parallel
5. Keep task count reasonable (3-8 tasks for most features)`;

/**
 * Parse AI response into structured AgentTask array.
 */
export function parsePlanResponse(text: string): AgentTask[] {
  const tasks: AgentTask[] = [];
  const blocks = text.split(/(?=TASK:)/);

  for (const block of blocks) {
    const idMatch = block.match(/TASK:\s*(.+?)(?:\n|$)/);
    if (!idMatch) continue;

    const descMatch = block.match(/DESCRIPTION:\s*(.+?)(?:\n|$)/);

    const createFiles: string[] = [];
    const createRegex = /CREATE:\s*(.+?)(?:\n|$)/g;
    let match;
    while ((match = createRegex.exec(block)) !== null) {
      createFiles.push(match[1].trim());
    }

    const modifyFiles: string[] = [];
    const modifyRegex = /MODIFY:\s*(.+?)(?:\n|$)/g;
    while ((match = modifyRegex.exec(block)) !== null) {
      modifyFiles.push(match[1].trim());
    }

    const testFiles: string[] = [];
    const testRegex = /TEST:\s*(.+?)(?:\n|$)/g;
    while ((match = testRegex.exec(block)) !== null) {
      testFiles.push(match[1].trim());
    }

    const depsMatch = block.match(/DEPENDS:\s*(.+?)(?:\n|$)/);
    let dependencies: string[] = [];
    if (depsMatch) {
      const depsStr = depsMatch[1].trim().toLowerCase();
      if (depsStr !== 'none' && depsStr !== '') {
        dependencies = depsStr.split(',').map(d => d.trim());
      }
    }

    tasks.push({
      id: idMatch[1].trim(),
      description: descMatch ? descMatch[1].trim() : '',
      files: {
        create: createFiles,
        modify: modifyFiles,
        test: testFiles,
      },
      dependencies,
      status: 'pending',
    });
  }

  return tasks;
}

export class PlanGenerator {
  /**
   * Classify tasks into waves based on dependency ordering.
   * Wave 1: tasks with no dependencies
   * Wave 2: tasks whose dependencies are all in wave 1
   * etc.
   */
  classifyIntoWaves(tasks: AgentTask[]): Wave[] {
    const waves: Wave[] = [];
    const assigned = new Set<string>();
    let remaining = [...tasks];

    let waveNum = 1;
    while (remaining.length > 0) {
      const waveTasks = remaining.filter(t =>
        t.dependencies.every(dep => assigned.has(dep))
      );

      if (waveTasks.length === 0) {
        // Circular dependency or missing deps — put all remaining in last wave
        waves.push({
          number: waveNum,
          tasks: remaining,
          status: 'pending',
        });
        break;
      }

      waves.push({
        number: waveNum,
        tasks: waveTasks,
        status: 'pending',
      });

      for (const t of waveTasks) {
        assigned.add(t.id);
      }

      remaining = remaining.filter(t => !assigned.has(t.id));
      waveNum++;
    }

    return waves;
  }

  /**
   * Send the design spec to AI, parse into tasks, classify into waves.
   */
  async generatePlan(
    spec: string,
    featureId: string,
    provider: AIProvider,
    model: string,
  ): Promise<ExecutionPlan> {
    const response = await provider.send({
      messages: [
        {
          role: 'user',
          content: `Decompose this design spec into implementation tasks:\n\n${spec}\n\nOutput each task in the structured format.`,
        },
      ],
      model,
      system: PLAN_SYSTEM_PROMPT,
    });

    const tasks = parsePlanResponse(response.text);
    const waves = this.classifyIntoWaves(tasks);

    return {
      featureId,
      waves,
      totalTasks: tasks.length,
    };
  }
}
