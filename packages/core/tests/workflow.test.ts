import { describe, it, expect } from 'vitest';
import { parseWorkflow, renderWorkflow } from '../src/workflow.js';

const sampleWorkflow = `---
stage: ask
description: Gather requirements through adaptive Q&A
tools: [read, glob, grep]
maxTurns: 20
output: .tac/history/{{feature}}/ASK.md
next: design
---

## System Prompt

You are TAC gathering requirements for: {{feature_description}}

Project stack: {{stack_profile}}
`;

describe('parseWorkflow', () => {
  it('extracts stage from frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.stage).toBe('ask');
  });

  it('extracts description from frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.description).toBe('Gather requirements through adaptive Q&A');
  });

  it('extracts tools array from frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.tools).toEqual(['read', 'glob', 'grep']);
  });

  it('extracts maxTurns from frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.maxTurns).toBe(20);
  });

  it('extracts output from frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.output).toBe('.tac/history/{{feature}}/ASK.md');
  });

  it('extracts next from frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.next).toBe('design');
  });

  it('extracts system prompt from markdown body', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.systemPrompt).toContain('You are TAC gathering requirements');
    expect(config.systemPrompt).toContain('{{feature_description}}');
  });

  it('system prompt does not include frontmatter', () => {
    const config = parseWorkflow(sampleWorkflow);
    expect(config.systemPrompt).not.toContain('stage: ask');
    expect(config.systemPrompt).not.toContain('maxTurns');
  });

  it('defaults stage to unknown when missing', () => {
    const config = parseWorkflow('# Just body\nNo frontmatter here');
    expect(config.stage).toBe('unknown');
  });

  it('defaults maxTurns to 20 when missing', () => {
    const config = parseWorkflow('---\nstage: test\n---\nBody');
    expect(config.maxTurns).toBe(20);
  });

  it('defaults tools to empty array when missing', () => {
    const config = parseWorkflow('---\nstage: test\n---\nBody');
    expect(config.tools).toEqual([]);
  });

  it('next is undefined when not specified', () => {
    const config = parseWorkflow('---\nstage: test\n---\nBody');
    expect(config.next).toBeUndefined();
  });
});

describe('renderWorkflow', () => {
  it('replaces template variables in systemPrompt', () => {
    const config = parseWorkflow(sampleWorkflow);
    const rendered = renderWorkflow(config, { feature_description: 'add login page', stack_profile: 'django' });
    expect(rendered.systemPrompt).toContain('add login page');
    expect(rendered.systemPrompt).toContain('django');
    expect(rendered.systemPrompt).not.toContain('{{feature_description}}');
    expect(rendered.systemPrompt).not.toContain('{{stack_profile}}');
  });

  it('replaces template variables in output path', () => {
    const config = parseWorkflow(sampleWorkflow);
    const rendered = renderWorkflow(config, { feature: 'login-page' });
    expect(rendered.output).toBe('.tac/history/login-page/ASK.md');
  });

  it('does not mutate the original config', () => {
    const config = parseWorkflow(sampleWorkflow);
    const original = config.systemPrompt;
    renderWorkflow(config, { feature_description: 'something' });
    expect(config.systemPrompt).toBe(original);
  });

  it('leaves unreplaced variables intact when key not provided', () => {
    const config = parseWorkflow(sampleWorkflow);
    const rendered = renderWorkflow(config, { feature_description: 'login' });
    expect(rendered.systemPrompt).toContain('{{stack_profile}}');
  });

  it('handles multiple occurrences of the same variable', () => {
    const md = '---\nstage: t\n---\n{{x}} and {{x}} again';
    const config = parseWorkflow(md);
    const rendered = renderWorkflow(config, { x: 'hello' });
    expect(rendered.systemPrompt).toBe('hello and hello again');
  });
});
