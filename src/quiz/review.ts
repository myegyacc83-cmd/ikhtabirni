import type { Progress } from '../storage/types';

/** Correct answers in a row needed to take a question out of review. */
export const REVIEW_STREAK_TO_CLEAR = 2;

/**
 * Applies one answer to a question's progress using the wrong-answer tracking rules.
 * Pure: returns a new object.
 * @param prev - existing progress, or undefined if never seen
 * @param questionId - question id
 * @param correct - whether the answer was right
 * @param at - ISO timestamp of the answer
 */
export function applyAnswer(prev: Progress | undefined, questionId: string, correct: boolean, at: string): Progress {
  const p: Progress = prev
    ? { ...prev }
    : { questionId, timesSeen: 0, timesCorrect: 0, timesWrong: 0, lastAnsweredAt: at, lastResult: 'correct', inReview: false, reviewStreak: 0 };
  p.timesSeen += 1;
  p.lastAnsweredAt = at;
  if (correct) {
    p.timesCorrect += 1;
    p.lastResult = 'correct';
    if (p.inReview) {
      p.reviewStreak += 1;
      if (p.reviewStreak >= REVIEW_STREAK_TO_CLEAR) {
        p.inReview = false;
        p.reviewStreak = 0;
        // Cleared: the next miss starts a fresh "missed since" date.
        delete p.firstMissedAt;
      }
    }
  } else {
    p.timesWrong += 1;
    p.lastResult = 'wrong';
    p.inReview = true;
    p.reviewStreak = 0;
    if (!p.firstMissedAt) p.firstMissedAt = at;
  }
  return p;
}
