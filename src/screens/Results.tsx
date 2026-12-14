import { Link, useNavigate, useParams } from 'react-router-dom';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { answerText, percent } from '../lib/format';
import { DIFFICULTIES, DIFFICULTY_LABELS } from '../schema/bank';
import { EmptyState, ErrorState, Loading } from '../components/States';

/** Results of a finished session. */
export function Results() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const state = useAsync(async () => {
    const session = await storage.getSession(id);
    if (!session) return null;
    const [questions, lectures, progress] = await Promise.all([
      storage.getQuestionsByIds(session.answers.map((a) => a.questionId)),
      storage.getLectures(),
      storage.getAllProgress(),
    ]);
    return {
      session,
      questions: new Map(questions.map((q) => [q.id, q])),
      lectures,
      inReview: progress.filter((p) => p.inReview).length,
    };
  }, [id]);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) {
    return (
      <div className="screen">
        <EmptyState title="النتيجة غير موجودة" actions={<Link className="btn btn-primary" to="/">الرئيسية</Link>} />
      </div>
    );
  }

  const { session, questions, lectures, inReview } = state.data;
  const answers = session.answers.filter((a) => questions.has(a.questionId));
  const correct = answers.filter((a) => a.correct).length;
  const total = answers.length;

  const byDiff = DIFFICULTIES.map((d) => {
    const list = answers.filter((a) => questions.get(a.questionId)!.difficulty === d);
    return { key: d, label: DIFFICULTY_LABELS[d], total: list.length, correct: list.filter((a) => a.correct).length };
  }).filter((r) => r.total > 0);

  const byLecture = lectures
    .map((l) => {
      const list = answers.filter((a) => questions.get(a.questionId)!.lectureId === l.id);
      return { key: l.id, label: l.title, total: list.length, correct: list.filter((a) => a.correct).length };
    })
    .filter((r) => r.total > 0);

  const wrong = answers.filter((a) => !a.correct);
  const pct = total ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="screen">
      <header className="page-header">
        <h1>{session.mode === 'review' ? 'نتيجة المراجعة' : 'النتيجة'}</h1>
      </header>

      <div className="score">
        <div className="score-ring" style={{ ['--pct' as string]: `${pct}` }}>
          <span>{total ? `${pct}%` : '—'}</span>
        </div>
        <p className="score-text">
          {correct} من {total} صحيحة
          {session.questionIds.length > total && <span className="muted small"> (جاوبت {total} من {session.questionIds.length})</span>}
        </p>
      </div>

      {total > 0 && (
        <>
          <Breakdown title="حسب الصعوبة" rows={byDiff} />
          <Breakdown title="حسب المحاضرة" rows={byLecture} />
        </>
      )}

      {wrong.length > 0 && (
        <section className="card">
          <h2 className="card-title">الأسئلة اللي غلطت فيها ({wrong.length})</h2>
          <div className="wrong-list">
            {wrong.map((a) => {
              const q = questions.get(a.questionId)!;
              return (
                <details key={a.questionId} className="wrong-item">
                  <summary>{q.question}</summary>
                  <p>
                    إجابتك: <span className="bad-text">{answerText(q, a.given)}</span>
                  </p>
                  <p>
                    الصحيحة: <span className="ok-text">{answerText(q, q.answer)}</span>
                  </p>
                  <p className="explanation">{q.explanation}</p>
                </details>
              );
            })}
          </div>
        </section>
      )}

      <div className="stack">
        <button className="btn btn-primary btn-large" onClick={() => navigate('/quiz/new')}>
          اختبار جديد
        </button>
        <button className="btn btn-secondary" onClick={() => navigate('/review')} disabled={inReview === 0}>
          راجع أخطائي {inReview > 0 && <span className="badge">{inReview}</span>}
        </button>
        <Link className="btn btn-ghost" to="/">
          الرئيسية
        </Link>
      </div>
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { key: string; label: string; total: number; correct: number }[] }) {
  return (
    <section className="card">
      <h2 className="card-title">{title}</h2>
      <ul className="bars">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="row-between">
              <span>{r.label}</span>
              <span className="muted small">
                {r.correct}/{r.total} · {percent(r.correct, r.total)}
              </span>
            </div>
            <div className="bar">
              <div className="bar-fill" style={{ width: `${(r.correct / r.total) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
