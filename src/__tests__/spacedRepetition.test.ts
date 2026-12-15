import { describe, it, expect, beforeEach } from 'vitest';
import { calculateSM2, getStoredProgress, isSachyaQuestion } from '../utils/spacedRepetition';

describe('spacedRepetition utils', () => {
  describe('calculateSM2', () => {
    it('resets repetition to 0 and interval to 1 when quality is less than 3', () => {
      // Quality 0 (complete blackout)
      const res0 = calculateSM2(0, 5, 30, 2.5);
      expect(res0.repetition).toBe(0);
      expect(res0.interval).toBe(1);

      // Quality 1 (incorrect response)
      const res1 = calculateSM2(1, 3, 15, 2.5);
      expect(res1.repetition).toBe(0);
      expect(res1.interval).toBe(1);

      // Quality 2 (incorrect response with severe difficulty)
      const res2 = calculateSM2(2, 2, 6, 2.5);
      expect(res2.repetition).toBe(0);
      expect(res2.interval).toBe(1);
    });

    it('enforces a minimum easiness factor floor of 1.3', () => {
      // Starting with already low easiness and suffering quality 0
      const res = calculateSM2(0, 1, 1, 1.35);
      expect(res.easiness).toBe(1.3);

      const resFloor = calculateSM2(0, 0, 1, 1.3);
      expect(resFloor.easiness).toBe(1.3);
    });

    it('advances interval and repetition correctly when quality is 3 or greater', () => {
      // First successful repetition (repetition 0 -> 1)
      const first = calculateSM2(4, 0, 1, 2.5);
      expect(first.repetition).toBe(1);
      expect(first.interval).toBe(1);

      // Second successful repetition (repetition 1 -> 2, interval fixed to 6)
      const second = calculateSM2(4, 1, 1, 2.5);
      expect(second.repetition).toBe(2);
      expect(second.interval).toBe(6);

      // Third successful repetition (repetition 2 -> 3, interval scaled by easiness)
      // Quality 4 leaves easiness unchanged at 2.5, interval = Math.round(6 * 2.5) = 15
      const third = calculateSM2(4, 2, 6, 2.5);
      expect(third.repetition).toBe(3);
      expect(third.interval).toBe(15);
      expect(third.easiness).toBe(2.5);
    });

    it('increases easiness when quality is 5 and decreases when quality is 3', () => {
      // Quality 5 adds 0.1 to easiness
      const resQ5 = calculateSM2(5, 0, 1, 2.5);
      expect(resQ5.easiness).toBeCloseTo(2.6, 5);

      // Quality 3 subtracts 0.14 from easiness
      const resQ3 = calculateSM2(3, 0, 1, 2.5);
      expect(resQ3.easiness).toBeCloseTo(2.36, 5);
    });

    it('generates a valid ISO nextReviewDate in the future', () => {
      const before = Date.now();
      const res = calculateSM2(4, 1, 1, 2.5); // interval is 6 days
      const reviewTimestamp = new Date(res.nextReviewDate).getTime();

      // Should be approximately 6 days from now
      const sixDaysMs = 6 * 24 * 60 * 60 * 1000;
      expect(reviewTimestamp).toBeGreaterThanOrEqual(before + sixDaysMs - 2000);
      expect(reviewTimestamp).toBeLessThanOrEqual(before + sixDaysMs + 60000);
    });
  });

  describe('isSachyaQuestion', () => {
    it('detects GenAI questions correctly while excluding generic Agent Platform without GenAI context', () => {
      expect(isSachyaQuestion({ cardHTML: '<div>Uses Gemini Pro with RAG and grounding</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>PEFT LoRA adapter tuning</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Model Armor prompt injection filtering</div>' })).toBe(true);
      // 'agent platform' alone without GenAI keywords does not trigger Sachya
      expect(isSachyaQuestion({ cardHTML: '<div>Standard Agent Platform tabular training</div>' })).toBe(false);
    });

    it('detects the high-precision June 2026 GenAI terms', () => {
      expect(isSachyaQuestion({ cardHTML: '<div>Reuse the cached prefix with context caching to cut cost</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Score the agent with trajectory evaluation and tool call precision</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Call AI.GENERATE_TEXT from BigQuery SQL for the summary</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Pick a models as a service endpoint from Model Garden</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Compare MaaS offerings from the marketplace</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Transcribe the call with Chirp for speech to text</div>' })).toBe(true);
      expect(isSachyaQuestion({ cardHTML: '<div>Deploy DeepSeek R1 via Model Garden</div>' })).toBe(true);
    });

    it('keeps non-GenAI Agent Platform questions false for the new terms', () => {
      expect(isSachyaQuestion({ cardHTML: '<div>Agent Platform AutoML trains a tabular churn model</div>' })).toBe(false);
      expect(isSachyaQuestion({ cardHTML: '<div>Agent Platform Pipelines orchestrates the TFX DAG</div>' })).toBe(false);
      expect(isSachyaQuestion({ cardHTML: '<div>Agent Platform Feature Store serves online features under 10ms</div>' })).toBe(false);
      expect(isSachyaQuestion({ cardHTML: '<div>Agent Platform Model Monitoring alerts on skew</div>' })).toBe(false);
    });
  });

  describe('getStoredProgress legacy migration', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it('auto-migrates needsObsidianReview to bookmarked and strips contentSnapshot', () => {
      localStorage.setItem(
        'gcp_pmle_quiz_progress',
        JSON.stringify({
          q1: {
            repetition: 2,
            interval: 6,
            easiness: 2.5,
            nextReviewDate: '2026-12-01T00:00:00.000Z',
            needsObsidianReview: true,
            contentSnapshot: '<div>old</div>',
          },
          q2: {
            repetition: 1,
            interval: 1,
            easiness: 2.4,
            nextReviewDate: '2026-12-02T00:00:00.000Z',
            needsObsidianReview: false,
            contentSnapshot: '<div>other</div>',
          },
        }),
      );

      const stored = getStoredProgress();
      expect(stored.q1).toEqual({
        repetition: 2,
        interval: 6,
        easiness: 2.5,
        nextReviewDate: '2026-12-01T00:00:00.000Z',
        bookmarked: true,
      });
      expect('needsObsidianReview' in stored.q1).toBe(false);
      expect('contentSnapshot' in stored.q1).toBe(false);
      expect(stored.q2).toEqual({
        repetition: 1,
        interval: 1,
        easiness: 2.4,
        nextReviewDate: '2026-12-02T00:00:00.000Z',
      });
      expect('needsObsidianReview' in stored.q2).toBe(false);
      expect('contentSnapshot' in stored.q2).toBe(false);
    });
  });
});
