import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { storage, type Lecture, type Question, type Session } from '../storage';
import { useAsync } from '../lib/useAsync';
import { answerText } from '../lib/format';
import { isCorrect } from '../quiz/buildQuiz';
import { DIFFICULTY_LABELS } from '../schema/bank';
import { EmptyState, ErrorState, Loading } from '../components/States';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CheckIcon, CrossIcon } from '../components/Icons';

/** Quiz and review session: one question per screen. Saved after every answer. */
export function QuizSession() {
  const { id = '' } = useParams();
  const state = useAsync(async () => {
    const session = await storage.getSession(id);
    if (!session) return null;
    const [questions, lectures] = await Promise.all([storage.getQuestionsByIds(session.questionIds), storage.getLectures()]);
    return { session, questions: new Map(questions.map((q) => [q.id, q])), lectures: new Map(lectures.map((l) => [l.id, l])) };
  }, [id]);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) {
    return (
      <div className="screen">
        <EmptyState title="الجلسة غير موجودة" actions={<Link className="btn btn-primary" to="/">الرئيسية</Link>} />
      </div>
    );
  }
  if (state.data.session.finishedAt) return <Navigate to={`/results/${id}`} replace />;
  return <SessionRunner key={id} initial={state.data.session} questions={state.data.questions} lectures={state.data.lectures} />;
}

function SessionRunner({ initial, questions, lectures }: { initial: Session; questions: Map<string, Question>; lectures: Map<string, Lecture> }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(initial);
  const [choice, setChoice] = useState<boolean | string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);

  // Questions removed since the session started (e.g. after a restore) are skipped.
  const ids = session.questionIds.filter((qid) => questions.has(qid));
  const total = ids.length;
  const index = Math.min(session.currentIndex, Math.max(0, total - 1));
  const q = questions.get(ids[index]);
  const answered = q ? session.answers.find((a) => a.questionId === q.id) : undefined;

  useEffect(() => {
    setChoice(null);
    window.scrollTo({ top: 0 });
  }, [index]);

  const finish = async () => {
    setBusy(true);
    try {
      await storage.finishSession(session.id);
      navigate(`/results/${session.id}`, { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  if (total === 0 || !q) {
    return (
      <div className="screen">
        <EmptyState
          title={session.mode === 'review' ? 'ما فيه أسئلة للمراجعة' : 'ما فيه أسئلة في هذا الاختبار'}
          actions={<button className="btn btn-primary" onClick={finish}>الرئيسية</button>}
        />
      </div>
    );
  }

  const confirm = async () => {
    if (choice === null || answered) return;
    setBusy(true);
    setErr(null);
    try {
      const updated = await storage.saveAnswer(session.id, {
        questionId: q.id,
        given: choice,
        correct: isCorrect(q, choice),
        answeredAt: new Date().toISOString(),
      });
      setSession({ ...updated });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const next = async () => {
    if (index + 1 >= total) return finish();
    setBusy(true);
    try {
      await storage.setSessionIndex(session.id, index + 1);
      setSession((s) => ({ ...s, currentIndex: index + 1 }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const options: { value: boolean | string; label: string }[] =
    q.type === 'tf'
      ? [
          { value: true, label: 'صح' },
          { value: false, label: 'خطأ' },
        ]
      : (session.optionOrder?.[q.id] ?? q.options?.map((o) => o.id) ?? [])
          .map((oid) => q.options?.find((o) => o.id === oid))
          .filter((o): o is NonNullable<typeof o> => !!o)
          .map((o) => ({ value: o.id, label: o.text }));

  const selected = answered ? answered.given : choice;
  const progressPct = ((index + (answered ? 1 : 0)) / total) * 100;

  return (
    <div className="screen session">
      <header className="session-header">
        <button className="link-btn" onClick={() => setConfirmEnd(true)}>
          إنهاء
        </button>
        <span className="session-count">
          {session.mode === 'review' && <span className="tag">مراجعة</span>} سؤال {index + 1} من {total}
        </span>
      </header>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index + 1}>
        <div className="progress-bar" style={{ width: `${progressPct}%` }} />
      </div>

      {index === 0 && session.answers.length === 0 && session.settings.notes.length > 0 && (
        <div className="note">
          {session.settings.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}

      <article className="question-card">
        {answered && (
          <div className="meta">
            <span className={`tag tag-${q.difficulty}`}>{DIFFICULTY_LABELS[q.difficulty]}</span>
            <span className="tag">{lectures.get(q.lectureId)?.title ?? q.lectureId}</span>
          </div>
        )}
        <p className="question-text">{q.question}</p>

        <div className="options" role="radiogroup" aria-label="الخيارات">
          {options.map((o) => {
            const isSel = selected === o.value;
            const isRight = q.answer === o.value;
            let cls = 'option';
            if (answered) {
              if (isRight) cls += ' right';
              else if (isSel) cls += ' wrong';
              else cls += ' dim';
            } else if (isSel) cls += ' selected';
            return (
              <button
                key={String(o.value)}
                role="radio"
                aria-checked={isSel}
                className={cls}
                disabled={!!answered || busy}
                onClick={() => setChoice(o.value)}
              >
                <span className="option-label">{o.label}</span>
                {answered && isRight && <CheckIcon className="option-icon" />}
                {answered && isSel && !isRight && <CrossIcon className="option-icon" />}
              </button>
            );
          })}
        </div>

        {answered && (
          <div className={`feedback ${answered.correct ? 'ok' : 'bad'}`} aria-live="polite">
            <p className="feedback-title">{answered.correct ? 'إجابة صحيحة' : 'إجابة خاطئة'}</p>
            {!answered.correct && (
              <p>
                الإجابة الصحيحة: <b>{answerText(q, q.answer)}</b>
              </p>
            )}
            <p className="explanation">{q.explanation}</p>
          </div>
        )}
      </article>

      {err && <ErrorState error={err} />}

      <div className="session-actions">
        {answered ? (
          <button className="btn btn-primary btn-large" onClick={next} disabled={busy}>
            {index + 1 >= total ? 'عرض النتيجة' : 'التالي'}
          </button>
        ) : (
          <button className="btn btn-primary btn-large" onClick={confirm} disabled={choice === null || busy}>
            تأكيد
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmEnd}
        title="تنهي الاختبار؟"
        confirmLabel="إنهاء"
        busy={busy}
        onConfirm={finish}
        onCancel={() => setConfirmEnd(false)}
      >
        <p>الأسئلة اللي جاوبتها ({session.answers.length}) بتنحسب في النتيجة والإحصائيات.</p>
      </ConfirmDialog>
    </div>
  );
}
