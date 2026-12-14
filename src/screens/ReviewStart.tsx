import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { startReview } from '../quiz/sessions';
import { EmptyState, ErrorState, Loading } from '../components/States';
import { BackHeader } from './QuizBuilder';
import { REVIEW_STREAK_TO_CLEAR } from '../quiz/review';

const COUNTS = [10, 20, 30, 50];

/** Starts a review session from the review list. */
export function ReviewStart() {
  const navigate = useNavigate();
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const state = useAsync(async () => {
    const [progress, questions] = await Promise.all([storage.getAllProgress(), storage.getQuestions()]);
    const ids = new Set(questions.map((q) => q.id));
    return progress.filter((p) => p.inReview && ids.has(p.questionId)).length;
  });

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  const inReview = state.data;

  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const s = await startReview(count);
      navigate(`/session/${s.id}`, { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <BackHeader title="مراجعة الأخطاء" />
      {inReview === 0 ? (
        <EmptyState title="ما عندك أخطاء للمراجعة 🎉" actions={<Link className="btn btn-primary" to="/quiz/new">ابدأ اختبار</Link>}>
          <p>أي سؤال تغلط فيه ينضاف هنا، ويطلع بعد ما تجاوبه صح {REVIEW_STREAK_TO_CLEAR} مرات ورا بعض.</p>
        </EmptyState>
      ) : (
        <>
          <p className="lead">عندك {inReview} سؤال في المراجعة. نبدأ بالأقدم.</p>
          <section className="card">
            <h2 className="card-title">عدد الأسئلة</h2>
            <div className="chips">
              {COUNTS.map((n) => (
                <button key={n} className={`chip${count === n ? ' on' : ''}`} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
            <p className="hint">بتطلع {Math.min(count, inReview)} سؤال.</p>
          </section>
          {err && <ErrorState error={err} />}
          <button className="btn btn-primary btn-large" onClick={start} disabled={busy}>
            {busy ? 'جاري التجهيز…' : 'ابدأ المراجعة'}
          </button>
        </>
      )}
    </div>
  );
}
