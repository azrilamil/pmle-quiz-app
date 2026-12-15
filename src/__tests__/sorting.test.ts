import { describe, it, expect } from 'vitest';
import { getQuestionSortKey, sortQuestionsSequentially } from '../utils/sorting';

describe('sorting utils', () => {
  describe('getQuestionSortKey', () => {
    it('extracts domain number from Section format', () => {
      const key = getQuestionSortKey({
        domain: 'Section 3: Scaling prototypes into ML models',
        id: 'exam-card-10',
        originalId: 'exam-card-10',
      });
      expect(key.domainNum).toBe(3);
      expect(key.cardNum).toBe(10);
    });

    it('extracts domain number using fallback Domain and Set patterns', () => {
      const keyDomain = getQuestionSortKey({
        domain: 'Domain 2: Collaborating',
        id: 'exam-card-5',
        originalId: 'exam-card-5',
      });
      expect(keyDomain.domainNum).toBe(2);

      const keySet = getQuestionSortKey({
        domain: 'Question Bank - Set 14',
        id: 'exam-card-500',
        originalId: 'exam-card-500',
      });
      expect(keySet.domainNum).toBe(14);
      expect(keySet.cardNum).toBe(500);
    });

    it('defaults domainNum to 999 when domain has no number', () => {
      const key = getQuestionSortKey({
        domain: 'Custom Practice Review',
        id: 'exam-card-1',
        originalId: '',
      });
      expect(key.domainNum).toBe(999);
      expect(key.cardNum).toBe(1);
    });

    it('extracts card number from id when originalId is absent or lacks digits', () => {
      const key = getQuestionSortKey({
        domain: 'Section 1',
        id: 'exam-card-42',
        originalId: '',
      });
      expect(key.cardNum).toBe(42);
    });

    it('defaults cardNum to 99999 when no digits are present', () => {
      const key = getQuestionSortKey({
        domain: 'Section 1',
        id: 'no-digits',
        originalId: '',
      });
      expect(key.cardNum).toBe(99999);
    });
  });

  describe('sortQuestionsSequentially', () => {
    it('sorts questions primarily by domain and secondarily by card number', () => {
      const questions = [
        { domain: 'Section 3', id: 'exam-card-20', originalId: 'exam-card-20' },
        { domain: 'Section 1', id: 'exam-card-50', originalId: 'exam-card-50' },
        { domain: 'Section 1', id: 'exam-card-5', originalId: 'exam-card-5' },
        { domain: 'Section 2', id: 'exam-card-1', originalId: 'exam-card-1' },
      ];

      const sorted = sortQuestionsSequentially(questions);

      expect(sorted.map(q => q.id)).toEqual([
        'exam-card-5',
        'exam-card-50',
        'exam-card-1',
        'exam-card-20',
      ]);
    });

    it('does not mutate the original array and returns a new array', () => {
      const original = [
        { domain: 'Section 2', id: 'exam-card-2', originalId: 'exam-card-2' },
        { domain: 'Section 1', id: 'exam-card-1', originalId: 'exam-card-1' },
      ];
      const copy = [...original];

      const result = sortQuestionsSequentially(original);

      expect(result).not.toBe(original);
      expect(original).toEqual(copy);
    });

    it('handles empty arrays and single element arrays correctly', () => {
      expect(sortQuestionsSequentially([])).toEqual([]);

      const single = [{ domain: 'Section 1', id: 'exam-card-1', originalId: 'exam-card-1' }];
      expect(sortQuestionsSequentially(single)).toEqual(single);
    });

    it('places unknown domains after known numbered sections', () => {
      const questions = [
        { domain: 'General Review', id: 'exam-card-1', originalId: 'exam-card-1' },
        { domain: 'Section 6: Monitoring', id: 'exam-card-99', originalId: 'exam-card-99' },
        { domain: 'Section 1: Low Code', id: 'exam-card-10', originalId: 'exam-card-10' },
      ];

      const sorted = sortQuestionsSequentially(questions);

      expect(sorted.map(q => q.id)).toEqual([
        'exam-card-10',
        'exam-card-99',
        'exam-card-1',
      ]);
    });

    it('orders numbers numerically rather than lexicographically', () => {
      const questions = [
        { domain: 'Section 1', id: 'exam-card-100', originalId: 'exam-card-100' },
        { domain: 'Section 1', id: 'exam-card-2', originalId: 'exam-card-2' },
        { domain: 'Section 1', id: 'exam-card-20', originalId: 'exam-card-20' },
      ];

      const sorted = sortQuestionsSequentially(questions);

      expect(sorted.map(q => q.id)).toEqual([
        'exam-card-2',
        'exam-card-20',
        'exam-card-100',
      ]);
    });
  });
});
