import type { AIProvider, AIRequest, AIResponse, AIStreamChunk } from '../providers/types.js';
import { CostTracker } from './tracker.js';
import { calculateCost } from './types.js';

/**
 * TrackedRouter wraps an AIProvider to automatically record
 * token usage after every send() call.
 */
export class TrackedRouter implements AIProvider {
  name: string;
  private inner: AIProvider;
  private tracker: CostTracker;
  private featureId: string;
  private stage: string;

  constructor(inner: AIProvider, tracker: CostTracker, featureId: string, stage: string) {
    this.name = inner.name;
    this.inner = inner;
    this.tracker = tracker;
    this.featureId = featureId;
    this.stage = stage;
  }

  async send(request: AIRequest): Promise<AIResponse> {
    const response = await this.inner.send(request);

    const costCents = calculateCost(response.model, response.inputTokens, response.outputTokens);
    this.tracker.record(this.featureId, this.stage, {
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      model: response.model,
      costCents,
    });

    return response;
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    let totalInput = 0;
    let totalOutput = 0;

    for await (const chunk of this.inner.stream(request)) {
      if (chunk.inputTokens) totalInput = chunk.inputTokens;
      if (chunk.outputTokens) totalOutput = chunk.outputTokens;
      yield chunk;
    }

    if (totalInput > 0 || totalOutput > 0) {
      const costCents = calculateCost(request.model, totalInput, totalOutput);
      this.tracker.record(this.featureId, this.stage, {
        inputTokens: totalInput,
        outputTokens: totalOutput,
        model: request.model,
        costCents,
      });
    }
  }

  /** Update the stage being tracked (e.g., when advancing pipeline). */
  setStage(stage: string): void {
    this.stage = stage;
  }

  /** Update the feature being tracked. */
  setFeatureId(featureId: string): void {
    this.featureId = featureId;
  }
}
