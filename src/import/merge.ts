import type { Bank } from '../schema/bank';
import type { Lecture, Question } from '../storage/types';
import { contentHash, normalizeArabic } from '../quiz/normalize';

/** Why a question was skipped on import. */
export type SkipReason = 'identical' | 'same-text';

/** A question that will not be imported. */
export interface SkippedQuestion {
  id: string;
  question: string;
  reason: SkipReason;
  /** For `same-text`: the id of the existing question it matches. */
  matchesId?: string;
}

/** What an import would do. Computed before anything is saved, and shown as a preview. */
export interface ImportPlan {
  bankId: string;
  title?: string;
  newLectures: Lecture[];
  updatedLectures: Lecture[];
  newQuestions: Question[];
  updatedQuestions: Question[];
  skipped: SkippedQuestion[];
}

/**
 * Applies the merge rules to a validated bank against what is already stored.
 * Pure: it does not touch storage.
 *
 * Rules: known lecture id → update title/order; known question id with identical
 * content → skip; changed content → update (progress is kept because it is stored
 * separately by question id); new id with the same normalized text as another
 * question in the same lecture → skip.
 *
 * @param bank - validated bank file
 * @param existingLectures - lectures already stored
 * @param existingQuestions - questions already stored
 * @param now - ISO timestamp to stamp new/updated records with
 */
export function planImport(bank: Bank, existingLectures: Lecture[], existingQuestions: Question[], now: string): ImportPlan {
  const lecturesById = new Map(existingLectures.map((l) => [l.id, l]));
  const questionsById = new Map(existingQuestions.map((q) => [q.id, q]));

  // normalized text per lecture → question id, for rule 3
  const textIndex = new Map<string, string>();
  const textKey = (lectureId: string, text: string) => `${lectureId}\u0000${normalizeArabic(text)}`;
  for (const q of existingQuestions) textIndex.set(textKey(q.lectureId, q.question), q.id);

  const plan: ImportPlan = {
    bankId: bank.bankId,
    title: bank.title,
    newLectures: [],
    updatedLectures: [],
    newQuestions: [],
    updatedQuestions: [],
    skipped: [],
  };

  for (const l of bank.lectures) {
    const prev = lecturesById.get(l.id);
    if (!prev) {
      plan.newLectures.push({ id: l.id, title: l.title, order: l.order, createdAt: now, updatedAt: now });
    } else if (prev.title !== l.title || prev.order !== l.order) {
      plan.updatedLectures.push({ ...prev, title: l.title, order: l.order, updatedAt: now });
    }
  }

  for (const q of bank.questions) {
    const hash = contentHash(q);
    const content = {
      id: q.id,
      lectureId: q.lectureId,
      type: q.type,
      difficulty: q.difficulty,
      question: q.question,
      ...(q.type === 'mcq' && q.options ? { options: q.options.map((o) => ({ id: o.id, text: o.text })) } : {}),
      answer: q.answer,
      explanation: q.explanation,
      contentHash: hash,
      importedFromBankId: bank.bankId,
    };
    const prev = questionsById.get(q.id);
    if (prev) {
      if (prev.contentHash === hash) {
        plan.skipped.push({ id: q.id, question: q.question, reason: 'identical' });
      } else {
        plan.updatedQuestions.push({ ...content, createdAt: prev.createdAt, updatedAt: now });
        textIndex.set(textKey(q.lectureId, q.question), q.id);
      }
      continue;
    }
    const key = textKey(q.lectureId, q.question);
    const match = textIndex.get(key);
    if (match !== undefined && match !== q.id) {
      plan.skipped.push({ id: q.id, question: q.question, reason: 'same-text', matchesId: match });
      continue;
    }
    textIndex.set(key, q.id);
    plan.newQuestions.push({ ...content, createdAt: now, updatedAt: now });
  }

  return plan;
}
