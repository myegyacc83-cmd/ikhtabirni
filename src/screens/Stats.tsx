import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { percent } from '../lib/format';
import { DIFFICULTIES, DIFFICULTY_LABELS, type Difficulty } from '../schema/bank';
import { EmptyState, ErrorState, Loading } from '../components/States';

interface Row {
  id: string;
  title: string;
  order: number;
  inBank: number;
  answered: number;
  seen: number;
  correct: number;
  inReview: number;
  perDiff: Record<Difficulty, { seen: number; correct: number }>;
}

/** Per-lecture statistics, sortable by order or weakest accuracy. */
export function Stats() {
  const navigate = useNavigate();
  const [sort, setSort] = useState<'order' | 'weak'>('order');
  const state = useAsync(async () => {
    const [lectures, questions, progress] = await Promise.all([storage.getLectures(), storage.getQuestions(), storage.getAllProgress()]);
    const prog = new Map(progress.map((p) => [p.questionId, p]));
    const rows = new Map<string, Row>(
      lectures.map((l) => [
        l.id,
        {
          id: l.id,
          title: l.title,
          order: l.order,
          inBank: 0,
          answered: 0,
          seen: 0,
          correct: 0,
          inReview: 0,
          perDiff: Object.fromEntries(DIFFICULTIES.map((d) => [d, { seen: 0, correct: 0 }])) as Row['perDiff'],
        },
      ]),
    );
    for (const q of questions) {
      const r = rows.get(q.lectureId);
      if (!r) continue;
      r.inBank += 1;
      const p = prog.get(q.id);
      if (!p) continue;
      r.answered += 1;
      r.seen += p.timesSeen;
      r.correct += p.timesCorrect;
      if (p.inReview) r.inReview += 1;
      r.perDiff[q.difficulty].seen += p.timesSeen;
      r.perDiff[q.difficulty].correct += p.timesCorrect;
    }
    return [...rows.values()];
  });

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;

  const rows = state.data;
  if (rows.length === 0) {
    return (
      <div className="screen">
        <header className="page-header"><h1>الإحصائيات</h1></header>
        <EmptyState title="ما فيه محاضرات للحين" actions={<Link className="btn btn-primary" to="/import">استيراد أسئلة</Link>} />
      </div>
    );
  }

  const acc = (r: Row) => (r.seen ? r.correct / r.seen : Number.POSITIVE_INFINITY);
  const sorted = [...rows].sort((a, b) =>
    sort === 'order' ? a.order - b.order : acc(a) - acc(b) || b.inReview - a.inReview || a.order - b.order,
  );

  return (
    <div className="screen">
      <header className="page-header">
        <h1>الإحصائيات</h1>
      </header>
      <div className="chips" role="group" aria-label="الترتيب">
        <button className={`chip${sort === 'order' ? ' on' : ''}`} onClick={() => setSort('order')}>
          حسب ترتيب المحاضرات
        </button>
        <button className={`chip${sort === 'weak' ? ' on' : ''}`} onClick={() => setSort('weak')}>
          الأضعف أولاً
        </button>
      </div>
      <p className="hint">اضغط على محاضرة عشان تختبر نفسك فيها بس.</p>

      <ul className="lecture-list">
        {sorted.map((r) => {
          const a = r.seen ? r.correct / r.seen : null;
          const level = a === null ? 'none' : a >= 0.8 ? 'good' : a >= 0.6 ? 'mid' : 'low';
          return (
            <li key={r.id}>
              <button className={`lecture-card level-${level}`} onClick={() => navigate(`/quiz/new?lecture=${encodeURIComponent(r.id)}`)}>
                <div className="row-between">
                  <span className="lecture-title">{r.title}</span>
                  <span className="lecture-acc">{percent(r.correct, r.seen)}</span>
                </div>
                <div className="lecture-meta">
                  <span>{r.inBank} سؤال</span>
                  <span>جاوبت {r.answered}</span>
                  {r.inReview > 0 && <span className="bad-text">{r.inReview} في المراجعة</span>}
                </div>
                <div className="diff-row">
                  {DIFFICULTIES.map((d) => (
                    <span key={d} className={`diff-pill tag-${d}`}>
                      {DIFFICULTY_LABELS[d]} {percent(r.perDiff[d].correct, r.perDiff[d].seen)}
                    </span>
                  ))}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
