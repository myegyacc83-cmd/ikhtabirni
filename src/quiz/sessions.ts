import { newId, storage, type Question, type Session, type SessionSettings } from '../storage';
import { buildQuiz, buildReview, shuffle, type TypeFilter } from './buildQuiz';

/** Shuffles MCQ options once per session so the order survives reloads. */
function optionOrderFor(questions: Question[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const q of questions) if (q.type === 'mcq' && q.options) out[q.id] = shuffle(q.options.map((o) => o.id));
  return out;
}

/**
 * Builds and saves a new quiz session.
 * @param opts - selected lectures, count and types
 * @returns the saved session
 */
export async function startQuiz(opts: { lectureIds: string[]; count: number; types: TypeFilter }): Promise<Session> {
  const [questions, progress] = await Promise.all([storage.getQuestions(), storage.getAllProgress()]);
  const result = buildQuiz({
    questions,
    progress: new Map(progress.map((p) => [p.questionId, p])),
    lectureIds: opts.lectureIds,
    types: opts.types,
    count: opts.count,
  });
  const byId = new Map(questions.map((q) => [q.id, q]));
  const settings: SessionSettings = { ...opts, notes: result.notes };
  const session: Session = {
    id: newId(),
    mode: 'quiz',
    createdAt: new Date().toISOString(),
    settings,
    questionIds: result.questionIds,
    answers: [],
    currentIndex: 0,
    optionOrder: optionOrderFor(result.questionIds.map((id) => byId.get(id)!)),
  };
  await storage.createSession(session);
  return session;
}

/**
 * Builds and saves a review session from the review list (oldest missed first).
 * @param count - maximum number of questions
 */
export async function startReview(count: number): Promise<Session> {
  const [questions, progress] = await Promise.all([storage.getQuestions(), storage.getAllProgress()]);
  const ids = buildReview(questions, new Map(progress.map((p) => [p.questionId, p])), count);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const session: Session = {
    id: newId(),
    mode: 'review',
    createdAt: new Date().toISOString(),
    settings: { lectureIds: [], count, types: 'both', notes: [] },
    questionIds: ids,
    answers: [],
    currentIndex: 0,
    optionOrder: optionOrderFor(ids.map((id) => byId.get(id)!)),
  };
  await storage.createSession(session);
  return session;
}
