import { describe, it, expect } from 'vitest';
import { PipelineEngine } from '../src/engine.js';

describe('PipelineEngine', () => {
  it('starts in INIT stage', () => {
    const engine = new PipelineEngine('feat-1');
    expect(engine.currentStage).toBe('INIT');
    expect(engine.currentSubstage).toBeUndefined();
  });

  it('stores featureId', () => {
    const engine = new PipelineEngine('my-feature');
    expect(engine.featureId).toBe('my-feature');
  });

  it('transitions from INIT to THINK', () => {
    const engine = new PipelineEngine('feat-1');
    engine.transitionTo('THINK');
    expect(engine.currentStage).toBe('THINK');
  });

  it('transitions INIT→THINK with substage ASK', () => {
    const engine = new PipelineEngine('feat-1');
    engine.transitionTo('THINK', 'ASK');
    expect(engine.currentStage).toBe('THINK');
    expect(engine.currentSubstage).toBe('ASK');
  });

  it('updates substage within same stage without error', () => {
    const engine = new PipelineEngine('feat-1');
    engine.transitionTo('THINK', 'ASK');
    engine.transitionTo('THINK', 'DESIGN');
    expect(engine.currentStage).toBe('THINK');
    expect(engine.currentSubstage).toBe('DESIGN');
  });

  it('transitions full pipeline: INIT→THINK→SAFE→AUTO→SHIP', () => {
    const engine = new PipelineEngine('feat-1');
    engine.transitionTo('THINK');
    engine.transitionTo('SAFE');
    engine.transitionTo('AUTO');
    engine.transitionTo('SHIP');
    expect(engine.currentStage).toBe('SHIP');
  });

  it('allows SAFE to transition back to THINK (rethink)', () => {
    const engine = new PipelineEngine('feat-1');
    engine.transitionTo('THINK');
    engine.transitionTo('SAFE');
    engine.transitionTo('THINK');
    expect(engine.currentStage).toBe('THINK');
  });

  it('rejects invalid transition INIT→AUTO', () => {
    const engine = new PipelineEngine('feat-1');
    expect(() => engine.transitionTo('AUTO')).toThrow('Invalid transition: INIT → AUTO');
  });

  it('rejects invalid transition INIT→SAFE', () => {
    const engine = new PipelineEngine('feat-1');
    expect(() => engine.transitionTo('SAFE')).toThrow('Invalid transition: INIT → SAFE');
  });

  it('rejects invalid transition INIT→SHIP', () => {
    const engine = new PipelineEngine('feat-1');
    expect(() => engine.transitionTo('SHIP')).toThrow();
  });

  it('rejects transition out of SHIP (terminal stage)', () => {
    const engine = new PipelineEngine('feat-1');
    engine.transitionTo('THINK');
    engine.transitionTo('SAFE');
    engine.transitionTo('AUTO');
    engine.transitionTo('SHIP');
    expect(() => engine.transitionTo('THINK')).toThrow();
  });

  describe('stagesFor', () => {
    it('new returns full pipeline', () => {
      expect(PipelineEngine.stagesFor('new')).toEqual(['THINK', 'SAFE', 'AUTO', 'SHIP']);
    });

    it('think returns only THINK', () => {
      expect(PipelineEngine.stagesFor('think')).toEqual(['THINK']);
    });

    it('build returns full pipeline', () => {
      expect(PipelineEngine.stagesFor('build')).toEqual(['THINK', 'SAFE', 'AUTO', 'SHIP']);
    });

    it('safe returns only SAFE', () => {
      expect(PipelineEngine.stagesFor('safe')).toEqual(['SAFE']);
    });
  });
});
