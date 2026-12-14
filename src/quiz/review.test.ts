import { describe, expect, it } from 'vitest';
import { REVIEW_STREAK_TO_CLEAR, applyAnswer } from './review';

describe('applyAnswer (wrong-answer tracking)', () => {
  it('a wrong answer puts the question in review and sets firstMissedAt', () => {
    const p = applyAnswer(undefined, 'q', false, 't1');
    expect(p).toMatchObject({ inReview: true, reviewStreak: 0, firstMissedAt: 't1', timesWrong: 1, timesSeen: 1, lastResult: 'wrong' });
  });

  it(`${REVIEW_STREAK_TO_CLEAR} correct answers in a row take it out`, () => {
    let p = applyAnswer(undefined, 'q', false, 't1');
    p = applyAnswer(p, 'q', true, 't2');
    expect(p.inReview).toBe(true);
    expect(p.reviewStreak).toBe(1);
    p = applyAnswer(p, 'q', true, 't3');
    expect(p.inReview).toBe(false);
    expect(p.firstMissedAt).toBeUndefined();
  });

  it('a wrong answer while in review resets the streak and keeps firstMissedAt', () => {
    let p = applyAnswer(undefined, 'q', false, 't1');
    p = applyAnswer(p, 'q', true, 't2');
    p = applyAnswer(p, 'q', false, 't3');
    expect(p).toMatchObject({ inReview: true, reviewStreak: 0, firstMissedAt: 't1', timesCorrect: 1, timesWrong: 2, timesSeen: 3 });
  });

  it('a correct answer on a question not in review does not touch the streak', () => {
    const p = applyAnswer(undefined, 'q', true, 't1');
    expect(p).toMatchObject({ inReview: false, reviewStreak: 0, timesCorrect: 1 });
  });
});
