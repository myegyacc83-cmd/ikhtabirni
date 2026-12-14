import { DIFFICULTIES, type Difficulty } from '../schema/bank';
import type { Progress, Question } from '../storage/types';

/** Share of each difficulty in a quiz, in tenths (30/30/30/10). */
export const DIFFICULTY_WEIGHTS: Record<Difficulty, number> = { easy: 3, medium: 3, hard: 3, very_hard: 1 };

/** Share of a difficulty's target that may come from the review list. */
export const REVIEW_SHARE = 0.3;

/** Which question types to include. */
export type TypeFilter = 'both' | 'tf' | 'mcq';

/** Input to {@link buildQuiz}. */
export interface BuildQuizInput {
  /** Every question in the bank. */
  questions: Question[];
  /** Progress by question id (questions without an entry are "never seen"). */
  progress: ReadonlyMap<string, Progress>;
  /** Selected lectures. */
  lectureIds: string[];
  /** Selected question types. */
  types: TypeFilter;
  /** Requested number of questions. */
  count: number;
  /** Random source in [0, 1). Defaults to Math.random. */
  random?: () => number;
  /** Current time in ms, for "older lastAnsweredAt" weighting. Defaults to Date.now(). */
  now?: number;
}

/** Output of {@link buildQuiz}. */
export interface BuildQuizResult {
  /** Question ids in final (shuffled) order. */
  questionIds: string[];
  /** Arabic notes to show on the first question (fallback fill, small pool). */
  notes: string[];
  /** How many questions of each difficulty were picked. */
  picked: Record<Difficulty, number>;
}

/** Feminine Arabic forms used in notes: «أسئلة صعبة», «من الصعبة». */
const NOTE_LABELS: Record<Difficulty, { indef: string; def: string }> = {
  easy: { indef: 'سهلة', def: 'السهلة' },
  medium: { indef: 'متوسطة', def: 'المتوسطة' },
  hard: { indef: 'صعبة', def: 'الصعبة' },
  very_hard: { indef: 'صعبة جداً', def: 'الصعبة جداً' },
};

/**
 * Splits N into per-difficulty targets (30/30/30/10) using the largest-remainder
 * method, so the total is exactly N. Ties go to the easier difficulty.
 * @param n - total number of questions
 */
export function splitTargets(n: number): Record<Difficulty, number> {
  const total = Math.max(0, Math.floor(n));
  const out = {} as Record<Difficulty, number>;
  const rema: { d: Difficulty; r: number; i: number }[] = [];
  let sum = 0;
  DIFFICULTIES.forEach((d, i) => {
    const raw = total * DIFFICULTY_WEIGHTS[d];
    out[d] = Math.floor(raw / 10);
    sum += out[d];
    rema.push({ d, r: raw % 10, i });
  });
  rema.sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; sum < total; k++, sum++) out[rema[k % rema.length].d] += 1;
  return out;
}

/**
 * Formats a split as «6 سهل · 6 متوسط · 6 صعب · 2 صعب جداً».
 * @param split - count per difficulty
 * @param labels - Arabic label per difficulty
 */
export function formatSplit(split: Record<Difficulty, number>, labels: Record<Difficulty, string>): string {
  return DIFFICULTIES.map((d) => `${split[d]} ${labels[d]}`).join(' · ');
}

/** Fisher–Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Small seeded PRNG (mulberry32), handy for tests. */
export function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Difficulties to borrow from when one runs short, nearest first. */
export const FALLBACK_ORDER: Record<Difficulty, Difficulty[]> = {
  very_hard: ['hard', 'medium', 'easy'],
  hard: ['medium', 'very_hard', 'easy'],
  medium: ['easy', 'hard', 'very_hard'],
  easy: ['medium', 'hard', 'very_hard'],
};

interface Ctx {
  progress: ReadonlyMap<string, Progress>;
  random: () => number;
  now: number;
  lectureOrder: string[];
}

/** Weight for already-seen questions: lower accuracy and older answers weigh more. */
function weight(p: Progress, now: number): number {
  const acc = p.timesSeen ? p.timesCorrect / p.timesSeen : 0;
  const ageDays = Math.max(0, (now - Date.parse(p.lastAnsweredAt)) / 86_400_000);
  return 0.2 + (1 - acc) * 1.5 + Math.min(ageDays / 14, 1);
}

/** Takes up to `k` items from per-lecture queues, one lecture at a time. */
function roundRobin(queues: Map<string, Question[]>, k: number, order: string[]): Question[] {
  const out: Question[] = [];
  let progressMade = true;
  while (out.length < k && progressMade) {
    progressMade = false;
    for (const lid of order) {
      if (out.length >= k) break;
      const q = queues.get(lid)?.shift();
      if (q) {
        out.push(q);
        progressMade = true;
      }
    }
  }
  return out;
}

function groupByLecture(items: Question[]): Map<string, Question[]> {
  const m = new Map<string, Question[]>();
  for (const q of items) {
    const list = m.get(q.lectureId);
    if (list) list.push(q);
    else m.set(q.lectureId, [q]);
  }
  return m;
}

/**
 * Picks `k` questions from one difficulty's pool following the priority:
 * review (capped) → never seen → the rest (weighted), round-robin across lectures in each tier.
 * Removes picked questions from `pool`.
 */
function pickFromPool(pool: Question[], k: number, ctx: Ctx): Question[] {
  if (k <= 0 || pool.length === 0) return [];
  const { progress, random, now } = ctx;
  // Rotate the lecture start so the same lecture doesn't always lead.
  const lectures = [...new Set(pool.map((q) => q.lectureId))].sort(
    (a, b) => ctx.lectureOrder.indexOf(a) - ctx.lectureOrder.indexOf(b),
  );
  const start = Math.floor(random() * lectures.length);
  const order = [...lectures.slice(start), ...lectures.slice(0, start)];

  const review = pool
    .filter((q) => progress.get(q.id)?.inReview)
    .sort((a, b) => (progress.get(a.id)!.firstMissedAt ?? '').localeCompare(progress.get(b.id)!.firstMissedAt ?? ''));
  const reviewCap = Math.min(review.length, Math.ceil(k * REVIEW_SHARE));
  const tier1 = roundRobin(groupByLecture(review), reviewCap, order);
  const taken = new Set(tier1.map((q) => q.id));

  const unseen = shuffle(pool.filter((q) => !progress.has(q.id)), random);
  const tier2 = roundRobin(groupByLecture(unseen), k - tier1.length, order);
  tier2.forEach((q) => taken.add(q.id));

  // Weighted random order without replacement (Efraimidis–Spirakis keys).
  const rest = pool
    .filter((q) => !taken.has(q.id) && progress.has(q.id))
    .map((q) => ({ q, key: Math.pow(random() || Number.MIN_VALUE, 1 / weight(progress.get(q.id)!, now)) }))
    .sort((a, b) => b.key - a.key)
    .map((x) => x.q);
  const tier3 = roundRobin(groupByLecture(rest), k - tier1.length - tier2.length, order);

  const picked = [...tier1, ...tier2, ...tier3];
  const ids = new Set(picked.map((q) => q.id));
  for (let i = pool.length - 1; i >= 0; i--) if (ids.has(pool[i].id)) pool.splice(i, 1);
  return picked;
}

/**
 * Builds a quiz following the exam rules: 30/30/30/10 split, review priority,
 * spread across lectures, nearest-difficulty fallback, full shuffle, no repeats.
 * Pure: give it a seeded `random` for repeatable results.
 * @param input - bank, progress and the user's choices
 */
export function buildQuiz(input: BuildQuizInput): BuildQuizResult {
  const random = input.random ?? Math.random;
  const now = input.now ?? Date.now();
  const lectureSet = new Set(input.lectureIds);
  const seenIds = new Set<string>();
  const candidates = input.questions.filter((q) => {
    if (!lectureSet.has(q.lectureId)) return false;
    if (input.types !== 'both' && q.type !== input.types) return false;
    if (seenIds.has(q.id)) return false;
    seenIds.add(q.id);
    return true;
  });

  const notes: string[] = [];
  const n = Math.max(0, Math.floor(input.count));
  const picked = { easy: 0, medium: 0, hard: 0, very_hard: 0 } as Record<Difficulty, number>;

  if (candidates.length <= n) {
    if (candidates.length < n) {
      notes.push(`الأسئلة المتاحة ${candidates.length} فقط، أقل من العدد المطلوب (${n})، فاستخدمناها كلها.`);
    }
    for (const q of candidates) picked[q.difficulty] += 1;
    return { questionIds: shuffle(candidates, random).map((q) => q.id), notes, picked };
  }

  const ctx: Ctx = { progress: input.progress, random, now, lectureOrder: input.lectureIds };
  const pools = {} as Record<Difficulty, Question[]>;
  for (const d of DIFFICULTIES) pools[d] = candidates.filter((q) => q.difficulty === d);

  const targets = splitTargets(n);
  const chosen: Question[] = [];
  const shortfall = {} as Record<Difficulty, number>;
  for (const d of DIFFICULTIES) {
    const got = pickFromPool(pools[d], targets[d], ctx);
    chosen.push(...got);
    picked[d] += got.length;
    shortfall[d] = targets[d] - got.length;
  }

  // Fill gaps from the nearest difficulty; hardest first so very_hard borrows before others drain hard.
  for (const d of [...DIFFICULTIES].reverse()) {
    let need = shortfall[d];
    if (need <= 0) continue;
    for (const src of FALLBACK_ORDER[d]) {
      if (need <= 0) break;
      const got = pickFromPool(pools[src], need, ctx);
      if (got.length === 0) continue;
      chosen.push(...got);
      picked[src] += got.length;
      need -= got.length;
      notes.push(`ما فيه أسئلة ${NOTE_LABELS[d].indef} كفاية، كمّلنا من ${NOTE_LABELS[src].def}.`);
    }
  }

  return { questionIds: shuffle(chosen, random).map((q) => q.id), notes, picked };
}

/**
 * Builds a review session: only questions in the review list, oldest missed first.
 * @param questions - every question in the bank
 * @param progress - progress by question id
 * @param count - maximum number of questions
 */
export function buildReview(questions: Question[], progress: ReadonlyMap<string, Progress>, count: number): string[] {
  return questions
    .filter((q) => progress.get(q.id)?.inReview)
    .sort((a, b) => (progress.get(a.id)!.firstMissedAt ?? '').localeCompare(progress.get(b.id)!.firstMissedAt ?? ''))
    .slice(0, Math.max(0, count))
    .map((q) => q.id);
}

/**
 * Checks whether an answer is correct.
 * @param q - question
 * @param given - true/false for tf, option id for mcq
 */
export function isCorrect(q: Pick<Question, 'answer'>, given: boolean | string): boolean {
  return q.answer === given;
}
