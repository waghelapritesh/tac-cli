import { LearningsEngine } from '../learnings/engine.js';
import type { Learning } from '../learnings/types.js';

function formatLearning(l: Learning): string {
  const applied = l.appliedCount > 0 ? ` (applied ${l.appliedCount}x)` : '';
  return `  [${l.id}] [${l.type}] ${l.lesson}${applied}\n    Source: ${l.source} | Added: ${l.addedAt.slice(0, 10)}`;
}

export function formatLearningsList(engine: LearningsEngine): string {
  const learnings = engine.list();

  if (learnings.length === 0) {
    return 'No learnings recorded yet.\nAdd one with: tac do learn add "your lesson"';
  }

  const lines = [`TAC Learnings (${learnings.length} total)`, ''];

  const grouped: Record<string, Learning[]> = {};
  for (const l of learnings) {
    if (!grouped[l.type]) grouped[l.type] = [];
    grouped[l.type].push(l);
  }

  for (const type of ['gotcha', 'pattern', 'preference'] as const) {
    const items = grouped[type];
    if (!items || items.length === 0) continue;

    lines.push(`${type.toUpperCase()}S:`);
    for (const l of items) {
      lines.push(formatLearning(l));
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function addLearning(engine: LearningsEngine, lesson: string, type: string = 'pattern'): string {
  const validTypes = ['pattern', 'preference', 'gotcha'];
  const learningType = validTypes.includes(type) ? type : 'pattern';

  const learning = engine.add(lesson, learningType as any, 'manual');
  return `Added learning [${learning.id}]: ${lesson}`;
}

export function removeLearning(engine: LearningsEngine, id: string): string {
  const removed = engine.remove(id);
  if (removed) {
    return `Removed learning: ${id}`;
  }
  return `Learning not found: ${id}`;
}

export async function runLearn(args: string[], stateDir: string = '.tac'): Promise<string> {
  const engine = new LearningsEngine(stateDir);
  const action = args[0] ?? 'list';

  switch (action) {
    case 'list':
      return formatLearningsList(engine);

    case 'add': {
      const lesson = args.slice(1).join(' ');
      if (!lesson) return 'Usage: tac do learn add "your lesson"';
      return addLearning(engine, lesson);
    }

    case 'remove': {
      const id = args[1];
      if (!id) return 'Usage: tac do learn remove <id>';
      return removeLearning(engine, id);
    }

    default:
      return formatLearningsList(engine);
  }
}
