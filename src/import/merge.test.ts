import { describe, expect, it } from 'vitest';
import { planImport } from './merge';
import { normalizeArabic } from '../quiz/normalize';
import { sampleBank } from '../test-helpers';
import type { Lecture, Question } from '../storage/types';

const NOW = '2026-12-14T00:00:00.000Z';

function stored(bank = sampleBank()): { lectures: Lecture[]; questions: Question[] } {
  const p = planImport(bank, [], [], '2026-12-01T00:00:00.000Z');
  return { lectures: p.newLectures, questions: p.newQuestions };
}

describe('normalizeArabic', () => {
  it('removes diacritics/tatweel, unifies letters and spaces', () => {
    expect(normalizeArabic('  إِسْـــلامُ   الأُمَّةِ  ')).toBe(normalizeArabic('اسلام الامه'));
    expect(normalizeArabic('مُسْتَشْفى آمِنَة')).toBe('مستشفي امنه');
  });
});

describe('planImport', () => {
  it('first import adds everything', () => {
    const b = sampleBank();
    const p = planImport(b, [], [], NOW);
    expect(p.newLectures).toHaveLength(3);
    expect(p.newQuestions).toHaveLength(b.questions.length);
    expect(p.skipped).toHaveLength(0);
  });

  it('importing the same bank again adds 0 and skips all as duplicates', () => {
    const s = stored();
    const p = planImport(sampleBank(), s.lectures, s.questions, NOW);
    expect(p.newLectures).toHaveLength(0);
    expect(p.updatedLectures).toHaveLength(0);
    expect(p.newQuestions).toHaveLength(0);
    expect(p.updatedQuestions).toHaveLength(0);
    expect(p.skipped).toHaveLength(42);
    expect(p.skipped.every((x) => x.reason === 'identical')).toBe(true);
  });

  it('known lecture id: updates title/order', () => {
    const s = stored();
    const b = sampleBank();
    b.lectures[0].title = 'عنوان جديد';
    const p = planImport(b, s.lectures, s.questions, NOW);
    expect(p.updatedLectures).toHaveLength(1);
    expect(p.updatedLectures[0]).toMatchObject({ id: 'DEMO-L01', title: 'عنوان جديد', createdAt: s.lectures[0].createdAt, updatedAt: NOW });
  });

  it('known question id with changed content: updates and keeps createdAt', () => {
    const s = stored();
    const b = sampleBank();
    b.questions[0].explanation = 'شرح معدّل';
    const p = planImport(b, s.lectures, s.questions, NOW);
    expect(p.updatedQuestions.map((q) => q.id)).toEqual([b.questions[0].id]);
    expect(p.updatedQuestions[0].createdAt).toBe('2026-12-01T00:00:00.000Z');
    expect(p.skipped).toHaveLength(41);
  });

  it('new id with the same normalized text in the same lecture: skipped and listed', () => {
    const s = stored();
    const b = sampleBank();
    const orig = b.questions[0];
    b.questions = [{ ...orig, id: 'NEW-1', question: `  ${orig.question.replace('ا', 'أ')}ـ ` }];
    const p = planImport(b, s.lectures, s.questions, NOW);
    expect(p.newQuestions).toHaveLength(0);
    expect(p.skipped).toEqual([{ id: 'NEW-1', question: b.questions[0].question, reason: 'same-text', matchesId: orig.id }]);
  });

  it('same text in a different lecture is not a duplicate', () => {
    const s = stored();
    const b = sampleBank();
    const orig = b.questions[0];
    b.questions = [{ ...orig, id: 'NEW-2', lectureId: 'DEMO-L02' }];
    const p = planImport(b, s.lectures, s.questions, NOW);
    expect(p.newQuestions.map((q) => q.id)).toEqual(['NEW-2']);
  });

  it('drops options from tf and copies only known fields', () => {
    const b = sampleBank();
    const p = planImport(b, [], [], NOW);
    const tf = p.newQuestions.find((q) => q.type === 'tf')!;
    expect('options' in tf).toBe(false);
    expect(tf.importedFromBankId).toBe('demo-sample-01');
  });
});
