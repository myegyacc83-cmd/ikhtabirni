import sample from './fixtures/sample-bank.json';
import type { Bank, Difficulty, QuestionType } from './schema/bank';
import type { Progress, Question } from './storage/types';
import { contentHash } from './quiz/normalize';

/** Deep copy of the sample bank (tests mutate it freely). */
export function sampleBank(): Bank {
  return structuredClone(sample) as Bank;
}

/** Builds a stored question for tests. */
export function makeQuestion(id: string, lectureId: string, difficulty: Difficulty, type: QuestionType = 'tf'): Question {
  const base = {
    id,
    lectureId,
    type,
    difficulty,
    question: `سؤال ${id}`,
    ...(type === 'mcq' ? { options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }, { id: 'c', text: '3' }] } : {}),
    answer: type === 'mcq' ? 'a' : true,
    explanation: 'شرح',
  };
  return { ...base, contentHash: contentHash(base), importedFromBankId: 't', createdAt: '2026-01-01', updatedAt: '2026-01-01' };
}

/** Builds a bank of `perLecture[d]` questions per difficulty in each lecture. */
export function makePool(lectures: string[], perLecture: Partial<Record<Difficulty, number>>): Question[] {
  const out: Question[] = [];
  for (const l of lectures) {
    for (const [d, n] of Object.entries(perLecture) as [Difficulty, number][]) {
      for (let i = 0; i < n; i++) out.push(makeQuestion(`${l}-${d}-${i}`, l, d, i % 2 ? 'mcq' : 'tf'));
    }
  }
  return out;
}

/** Builds a progress record for tests. */
export function makeProgress(questionId: string, patch: Partial<Progress> = {}): Progress {
  return {
    questionId,
    timesSeen: 1,
    timesCorrect: 1,
    timesWrong: 0,
    lastAnsweredAt: '2026-12-01T00:00:00.000Z',
    lastResult: 'correct',
    inReview: false,
    reviewStreak: 0,
    ...patch,
  };
}
