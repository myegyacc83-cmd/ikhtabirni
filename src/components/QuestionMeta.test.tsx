import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuestionMeta } from './QuestionMeta';
import { DIFFICULTIES, DIFFICULTY_LABELS } from '../schema/bank';

const TITLE = 'محاضرة تجريبية';

describe('QuestionMeta', () => {
  it.each(DIFFICULTIES)('before answering: shows the lecture and leaks nothing about %s', (difficulty) => {
    const html = renderToStaticMarkup(<QuestionMeta lectureTitle={TITLE} difficulty={difficulty} answered={false} />);
    expect(html).toContain(TITLE);
    expect(html).not.toContain(DIFFICULTY_LABELS[difficulty]);
    expect(html).not.toContain(`tag-${difficulty}`);
  });

  it.each(DIFFICULTIES)('after answering: shows the lecture and the %s label', (difficulty) => {
    const html = renderToStaticMarkup(<QuestionMeta lectureTitle={TITLE} difficulty={difficulty} answered />);
    expect(html).toContain(TITLE);
    expect(html).toContain(`>${DIFFICULTY_LABELS[difficulty]}<`);
  });
});
