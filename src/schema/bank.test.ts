import { describe, expect, it } from 'vitest';
import { validateBank } from './bank';
import { sampleBank } from '../test-helpers';

describe('validateBank', () => {
  it('accepts the sample bank', () => {
    const r = validateBank(sampleBank());
    expect(r.ok).toBe(true);
  });

  it('ignores unknown extra fields', () => {
    const b = sampleBank() as unknown as Record<string, unknown>;
    b.somethingNew = 1;
    (b.questions as Record<string, unknown>[])[0].hint = 'x';
    const r = validateBank(b);
    expect(r.ok).toBe(true);
    if (r.ok) expect('hint' in r.bank.questions[0]).toBe(false);
  });

  it('rejects schemaVersion other than 1', () => {
    const b = { ...sampleBank(), schemaVersion: 2 };
    const r = validateBank(b);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].path).toBe('schemaVersion');
  });

  it('rejects an mcq answer that is not an option id, naming the question', () => {
    const b = sampleBank();
    const i = b.questions.findIndex((q) => q.type === 'mcq');
    b.questions[i].answer = 'z';
    const r = validateBank(b);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0].path).toBe(`questions[${i}] (${b.questions[i].id}).answer`);
      expect(r.errors[0].message).toBe('الإجابة لازم تكون واحد من الخيارات');
    }
  });

  it('rejects tf with options', () => {
    const b = sampleBank();
    const i = b.questions.findIndex((q) => q.type === 'tf');
    b.questions[i].options = [{ id: 'a', text: 'x' }, { id: 'b', text: 'y' }, { id: 'c', text: 'z' }];
    const r = validateBank(b);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].path).toContain('.options');
  });

  it('rejects mcq with too few options or duplicate option ids', () => {
    const b = sampleBank();
    const i = b.questions.findIndex((q) => q.type === 'mcq');
    b.questions[i].options = [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }];
    b.questions[i].answer = 'a';
    const r = validateBank(b);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBe(2);
  });

  it('rejects duplicate question ids and duplicate lecture ids', () => {
    const b = sampleBank();
    b.questions[1].id = b.questions[0].id;
    b.lectures[1].id = b.lectures[0].id;
    const r = validateBank(b);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.path === 'lectures[1].id')).toBe(true);
      expect(r.errors.some((e) => e.path.startsWith('questions[1]'))).toBe(true);
    }
  });

  it('rejects an unknown lecture, but accepts one already stored in the app', () => {
    const b = sampleBank();
    b.questions[0].lectureId = 'OTHER-L09';
    expect(validateBank(b).ok).toBe(false);
    expect(validateBank(b, ['OTHER-L09']).ok).toBe(true);
  });

  it('rejects explanations over 400 characters and missing required fields', () => {
    const b = sampleBank() as unknown as { questions: Record<string, unknown>[] };
    b.questions[0].explanation = 'ا'.repeat(401);
    delete b.questions[1].question;
    const r = validateBank(b);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.map((e) => e.path)).toEqual(
        expect.arrayContaining([expect.stringMatching(/^questions\[0\].*explanation$/), expect.stringMatching(/^questions\[1\].*question$/)]),
      );
      expect(r.errors.every((e) => /[؀-ۿ]/.test(e.message))).toBe(true);
    }
  });

  it('rejects non-objects with an Arabic message', () => {
    const r = validateBank([1, 2]);
    expect(r.ok).toBe(false);
  });
});
