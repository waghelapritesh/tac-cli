import fs from 'fs';
import path from 'path';
import type { Learning, LearningType } from './types.js';

export class LearningsEngine {
  private learnings: Learning[] = [];
  private filePath: string;

  constructor(stateDir: string = '.tac') {
    this.filePath = path.join(stateDir, 'learnings.json');
    this.load();
  }

  add(lesson: string, type: LearningType, source: string): Learning {
    const learning: Learning = {
      id: this.generateId(),
      type,
      lesson,
      source,
      addedAt: new Date().toISOString(),
      appliedCount: 0,
    };
    this.learnings.push(learning);
    this.save();
    return learning;
  }

  remove(id: string): boolean {
    const idx = this.learnings.findIndex(l => l.id === id);
    if (idx === -1) return false;
    this.learnings.splice(idx, 1);
    this.save();
    return true;
  }

  list(): Learning[] {
    return [...this.learnings];
  }

  getRelevant(context: string): Learning[] {
    if (!context.trim()) return [];

    const contextWords = context.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    if (contextWords.length === 0) return [];

    const scored = this.learnings.map(l => {
      const lessonLower = l.lesson.toLowerCase();
      const matchCount = contextWords.filter(word => lessonLower.includes(word)).length;
      const score = matchCount / contextWords.length;
      return { learning: l, score };
    });

    return scored
      .filter(s => s.score > 0.1)
      .sort((a, b) => b.score - a.score)
      .map(s => s.learning);
  }

  inject(agentPrompt: string, taskDescription: string): string {
    const relevant = this.getRelevant(taskDescription);
    if (relevant.length === 0) return agentPrompt;

    const learningLines = relevant.map(l => `- [${l.type}] ${l.lesson}`);

    // Increment applied count
    for (const l of relevant) {
      const original = this.learnings.find(o => o.id === l.id);
      if (original) original.appliedCount++;
    }
    this.save();

    return `${agentPrompt}\n\n## Learnings from Previous Tasks\n${learningLines.join('\n')}`;
  }

  private generateId(): string {
    return `learn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  private load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.learnings = JSON.parse(raw);
      }
    } catch {
      this.learnings = [];
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.learnings, null, 2), 'utf-8');
  }
}
