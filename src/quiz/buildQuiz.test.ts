import { describe, expect, it } from 'vitest';
import { buildQuiz, buildReview, seededRandom, splitTargets } from './buildQuiz';
import { makePool, makeProgress } from '../test-helpers';
import type { Progress } from '../storage/types';

const L = ['L1', 'L2', 'L3'];
const big = makePool(L, { easy: 10, medium: 10, hard: 10, very_hard: 10 });
const noProgress = new Map<string, Progress>();
const byId = new Map(big.map((q) => [q.id, q]));

function counts(ids: string[]) {
  const c = { easy: 0, medium: 0, hard: 0, very_hard: 0 };
  for (const id of ids) c[byId.get(id)!.difficulty] += 1;
  return c;
}

describe('splitTargets', () => {
  it.each([
    [10, { easy: 3, medium: 3, hard: 3, very_hard: 1 }],
    [20, { easy: 6, medium: 6, hard: 6, very_hard: 2 }],
    [30, { easy: 9, medium: 9, hard: 9, very_hard: 3 }],
    [50, { easy: 15, medium: 15, hard: 15, very_hard: 5 }],
    [11, { easy: 4, medium: 3, hard: 3, very_hard: 1 }],
    [25, { easy: 8, medium: 8, hard: 7, very_hard: 2 }],
    [7, { easy: 2, medium: 2, hard: 2, very_hard: 1 }],
    [1, { easy: 1, medium: 0, hard: 0, very_hard: 0 }],
  ])('N=%i', (n, expected) => {
    const t = splitTargets(n);
    expect(t).toEqual(expected);
    expect(t.easy + t.medium + t.hard + t.very_hard).toBe(n);
  });

  it('always sums to N', () => {
    for (let n = 0; n <= 101; n++) {
      const t = splitTargets(n);
      expect(t.easy + t.medium + t.hard + t.very_hard).toBe(n);
    }
  });
});

describe('buildQuiz', () => {
  it.each([10, 20, 30, 13])('builds an exact %i-question quiz with the 30/30/30/10 split', (n) => {
    const r = buildQuiz({ questions: big, progress: noProgress, lectureIds: L, types: 'both', count: n, random: seededRandom(n) });
    expect(r.questionIds).toHaveLength(n);
    expect(counts(r.questionIds)).toEqual(splitTargets(n));
    expect(r.notes).toEqual([]);
  });

  it('never repeats a question', () => {
    for (let seed = 1; seed < 30; seed++) {
      const r = buildQuiz({ questions: big, progress: noProgress, lectureIds: L, types: 'both', count: 50, random: seededRandom(seed) });
      expect(new Set(r.questionIds).size).toBe(r.questionIds.length);
    }
  });

  it('spreads each difficulty across lectures (round-robin)', () => {
    const r = buildQuiz({ questions: big, progress: noProgress, lectureIds: L, types: 'both', count: 30, random: seededRandom(3) });
    const easyPerLecture = new Map<string, number>();
    for (const id of r.questionIds) {
      const q = byId.get(id)!;
      if (q.difficulty === 'easy') easyPerLecture.set(q.lectureId, (easyPerLecture.get(q.lectureId) ?? 0) + 1);
    }
    expect([...easyPerLecture.values()]).toEqual([3, 3, 3]);
  });

  it('filters by lecture and type', () => {
    const r = buildQuiz({ questions: big, progress: noProgress, lectureIds: ['L2'], types: 'tf', count: 10, random: seededRandom(1) });
    for (const id of r.questionIds) {
      expect(byId.get(id)!.lectureId).toBe('L2');
      expect(byId.get(id)!.type).toBe('tf');
    }
  });

  it('fills a short difficulty from the nearest one and adds a note', () => {
    const pool = makePool(L, { easy: 5, medium: 5, hard: 5 }); // no very_hard at all
    const r = buildQuiz({ questions: pool, progress: noProgress, lectureIds: L, types: 'both', count: 20, random: seededRandom(9) });
    expect(r.questionIds).toHaveLength(20);
    expect(r.picked).toEqual({ easy: 6, medium: 6, hard: 8, very_hard: 0 });
    expect(r.notes).toEqual(['ما فيه أسئلة صعبة جداً كفاية، كمّلنا من الصعبة.']);
  });

  it('falls back further when the nearest difficulty is also short', () => {
    const pool = makePool(['L1'], { easy: 20, medium: 1, hard: 1, very_hard: 1 });
    const r = buildQuiz({ questions: pool, progress: noProgress, lectureIds: ['L1'], types: 'both', count: 10, random: seededRandom(2) });
    expect(r.questionIds).toHaveLength(10);
    expect(new Set(r.questionIds).size).toBe(10);
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it('uses the whole pool and says so when it is smaller than N', () => {
    const pool = makePool(['L1'], { easy: 2, hard: 3 });
    const r = buildQuiz({ questions: pool, progress: noProgress, lectureIds: ['L1'], types: 'both', count: 20, random: seededRandom(2) });
    expect(r.questionIds).toHaveLength(5);
    expect(r.notes[0]).toContain('5');
  });

  it('prioritises review questions (capped at 30%), oldest missed first, then unseen', () => {
    const progress = new Map<string, Progress>();
    // In L1 easy: 5 questions in review, with different missed dates.
    for (let i = 0; i < 5; i++) {
      progress.set(`L1-easy-${i}`, makeProgress(`L1-easy-${i}`, { inReview: true, lastResult: 'wrong', firstMissedAt: `2026-11-0${i + 1}T00:00:00Z` }));
    }
    // Everything else in easy except 3 is already seen and correct.
    for (const q of big) {
      if (q.difficulty === 'easy' && !progress.has(q.id) && !['L2-easy-0', 'L3-easy-0', 'L2-easy-1'].includes(q.id)) {
        progress.set(q.id, makeProgress(q.id));
      }
    }
    const r = buildQuiz({ questions: big, progress, lectureIds: L, types: 'both', count: 20, random: seededRandom(4) });
    const easy = r.questionIds.filter((id) => byId.get(id)!.difficulty === 'easy');
    expect(easy).toHaveLength(6);
    // ceil(6 * 0.3) = 2 review questions, the two oldest.
    const reviewPicked = easy.filter((id) => progress.get(id)?.inReview);
    expect(reviewPicked.sort()).toEqual(['L1-easy-0', 'L1-easy-1']);
    // The 3 never-seen ones come next.
    expect(easy).toEqual(expect.arrayContaining(['L2-easy-0', 'L3-easy-0', 'L2-easy-1']));
  });

  it('weights seen questions toward low accuracy', () => {
    const pool = makePool(['L1'], { easy: 20 });
    const progress = new Map<string, Progress>();
    pool.forEach((q, i) =>
      progress.set(q.id, makeProgress(q.id, i < 3 ? { timesSeen: 5, timesCorrect: 0, timesWrong: 5, lastAnsweredAt: '2026-01-01T00:00:00Z' } : { timesSeen: 5, timesCorrect: 5, lastAnsweredAt: '2026-12-13T00:00:00Z' })),
    );
    let hits = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const r = buildQuiz({ questions: pool, progress, lectureIds: ['L1'], types: 'both', count: 3, random: seededRandom(seed), now: Date.parse('2026-12-14T00:00:00Z') });
      hits += r.questionIds.filter((id) => ['L1-easy-0', 'L1-easy-1', 'L1-easy-2'].includes(id)).length;
    }
    // Uniform picking would give ~45 hits out of 300.
    expect(hits).toBeGreaterThan(120);
  });

  it('shuffles the final order (not grouped by difficulty)', () => {
    const r = buildQuiz({ questions: big, progress: noProgress, lectureIds: L, types: 'both', count: 20, random: seededRandom(11) });
    const ds = r.questionIds.map((id) => byId.get(id)!.difficulty);
    const sorted = [...ds].sort();
    expect(ds).not.toEqual(sorted);
  });
});

describe('buildReview', () => {
  it('returns only review questions, oldest missed first, up to count', () => {
    const progress = new Map<string, Progress>([
      ['L1-easy-0', makeProgress('L1-easy-0', { inReview: true, firstMissedAt: '2026-12-03T00:00:00Z' })],
      ['L1-easy-1', makeProgress('L1-easy-1', { inReview: true, firstMissedAt: '2026-12-01T00:00:00Z' })],
      ['L1-easy-2', makeProgress('L1-easy-2', { inReview: false })],
      ['L1-easy-3', makeProgress('L1-easy-3', { inReview: true, firstMissedAt: '2026-12-02T00:00:00Z' })],
    ]);
    expect(buildReview(big, progress, 20)).toEqual(['L1-easy-1', 'L1-easy-3', 'L1-easy-0']);
    expect(buildReview(big, progress, 2)).toEqual(['L1-easy-1', 'L1-easy-3']);
  });
});
