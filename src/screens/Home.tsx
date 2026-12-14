import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { daysUntil, percent } from '../lib/format';
import { EmptyState, ErrorState, Loading } from '../components/States';
import { InstallCard } from '../components/InstallCard';
import { importSampleBank } from '../import/importBank';

/** Home screen: countdown, quick numbers and main actions. */
export function Home() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const state = useAsync(async () => {
    const [questions, progress, settings, active] = await Promise.all([
      storage.getQuestions(),
      storage.getAllProgress(),
      storage.getSettings(),
      storage.getActiveSession(),
    ]);
    const seen = progress.reduce((s, p) => s + p.timesSeen, 0);
    const correct = progress.reduce((s, p) => s + p.timesCorrect, 0);
    const ids = new Set(questions.map((q) => q.id));
    const inReview = progress.filter((p) => p.inReview && ids.has(p.questionId)).length;
    return { total: questions.length, seen, correct, inReview, examDate: settings.examDate, active };
  });

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  const d = state.data;

  const trySample = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await importSampleBank();
      state.reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <header className="page-header">
        <h1>اختبرني</h1>
      </header>

      {d.examDate && <Countdown date={d.examDate} />}

      {d.active && d.active.questionIds.length > 0 && (
        <div className="card card-accent">
          <p className="card-title">عندك {d.active.mode === 'review' ? 'مراجعة' : 'اختبار'} ما خلص</p>
          <p className="muted">
            جاوبت {d.active.answers.length} من {d.active.questionIds.length}
          </p>
          <Link className="btn btn-primary" to={`/session/${d.active.id}`}>
            أكمل من حيث وقفت
          </Link>
        </div>
      )}

      {d.total === 0 ? (
        <EmptyState
          title="ما فيه أسئلة للحين"
          actions={
            <>
              <Link className="btn btn-primary" to="/import">
                استيراد أسئلة
              </Link>
              <button className="btn btn-secondary" onClick={trySample} disabled={busy}>
                {busy ? 'جاري التحميل…' : 'جرّب بأسئلة تجريبية'}
              </button>
            </>
          }
        >
          <p>استورد ملف بنك أسئلة (JSON) عشان تبدأ تختبر نفسك. أو جرّب التطبيق بأسئلة خيالية للتجربة.</p>
          {actionError && <p className="error-text">{actionError}</p>}
        </EmptyState>
      ) : (
        <>
          <div className="stats-grid">
            <Stat label="الأسئلة" value={String(d.total)} />
            <Stat label="الدقة" value={percent(d.correct, d.seen)} />
            <Stat label="في المراجعة" value={String(d.inReview)} highlight={d.inReview > 0} />
          </div>

          <div className="stack">
            <button className="btn btn-primary btn-large" onClick={() => navigate('/quiz/new')}>
              ابدأ اختبار
            </button>
            <button className="btn btn-secondary btn-large" onClick={() => navigate('/review')} disabled={d.inReview === 0}>
              راجع أخطائي {d.inReview > 0 && <span className="badge">{d.inReview}</span>}
            </button>
            {d.inReview === 0 && <p className="hint">ما عندك أخطاء للمراجعة. الأسئلة اللي تغلط فيها تنضاف هنا تلقائياً.</p>}
            <Link className="btn btn-ghost" to="/import">
              استيراد أسئلة
            </Link>
          </div>
        </>
      )}

      <InstallCard variant="home" />
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`stat${highlight ? ' stat-highlight' : ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function Countdown({ date }: { date: string }) {
  const days = daysUntil(date);
  let text: string;
  if (days > 0) text = `باقي ${days} يوم على الاختبار`;
  else if (days === 0) text = 'الاختبار اليوم، بالتوفيق!';
  else text = 'موعد الاختبار فات. حدّث التاريخ من الإعدادات.';
  return (
    <div className="countdown">
      {days > 0 && <span className="countdown-num">{days}</span>}
      <span>{text}</span>
    </div>
  );
}
