import { describe, it, expect } from 'vitest';
import { parseAskResponse, AskStage } from '../../src/pipeline/stages/ask.js';

describe('parseAskResponse', () => {
  it('should parse a question with options', () => {
    const text = `QUESTION: Which database do you prefer?
OPTION: PostgreSQL
OPTION: MySQL
OPTION: SQLite`;

    const result = parseAskResponse(text);
    expect(result.complete).toBe(false);
    expect(result.question).toBe('Which database do you prefer?');
    expect(result.options).toEqual(['PostgreSQL', 'MySQL', 'SQLite']);
  });

  it('should parse ASK_COMPLETE', () => {
    const text = `I have enough context now. ASK_COMPLETE`;
    const result = parseAskResponse(text);
    expect(result.complete).toBe(true);
  });

  it('should parse an open-ended question (no options)', () => {
    const text = `QUESTION: Describe the user authentication flow you want.`;
    const result = parseAskResponse(text);
    expect(result.complete).toBe(false);
    expect(result.question).toBe('Describe the user authentication flow you want.');
    expect(result.options).toBeUndefined();
  });

  it('should handle unstructured text as question', () => {
    const text = 'What kind of app are you building?';
    const result = parseAskResponse(text);
    expect(result.complete).toBe(false);
    expect(result.question).toBe(text);
  });
});

describe('AskStage', () => {
  it('should build request with description and Q&A history', () => {
    const stage = new AskStage();
    const request = stage.buildRequest(
      'add user login',
      [{ question: 'Framework?', options: ['React', 'Vue'], answer: 'React' }],
      [],
      'mock-model',
    );

    expect(request.messages).toHaveLength(3); // initial + assistant Q + user answer
    expect(request.messages[0].content).toContain('add user login');
    expect(request.messages[1].role).toBe('assistant');
    expect(request.messages[1].content).toContain('Framework?');
    expect(request.messages[2].role).toBe('user');
    expect(request.messages[2].content).toBe('React');
    expect(request.system).toBeTruthy();
  });
});
