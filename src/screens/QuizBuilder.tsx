import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { EmptyState, ErrorState, Loading } from '../components/States';
import { formatSplit, splitTargets, type TypeFilter } from '../quiz/buildQuiz';
import { DIFFICULTY_LABELS } from '../schema/bank';
import { startQuiz } from '../quiz/sessions';

const COUNTS = [10, 20, 30, 50];

/** Quiz builder: lectures, count and types, with a live split preview. */
export function QuizBuilder() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const only = params.get('lecture');
  const state = useAsync(async () => {
    const [lectures, questions] = await Promise.all([storage.getLectures(), storage.getQuestions()]);
    return { lectures, questions };
  });

  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [count, setCount] = useState(20);
  const [custom, setCustom] = useState(false);
  const [types, setTypes] = useState<TypeFilter>('both');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const lectures = state.status === 'ready' ? state.data.lectures : [];
  const chosen = useMemo(() => {
    if (selected) return selected;
    if (only && lectures.some((l) => l.id === only)) return new Set([only]);
    return new Set(lectures.map((l) => l.id));
  }, [selected, only, lectures]);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  const { questions } = state.data;

  if (questions.length === 0) {
    return (
      <div className="screen">
        <BackHeader title="إنشاء اختبار" />
        <EmptyState title="ما فيه أسئلة" actions={<Link className="btn btn-primary" to="/import">استيراد أسئلة</Link>}>
          <p>استورد بنك أسئلة أول.</p>
        </EmptyState>
      </div>
    );
  }

  const available = questions.filter((q) => chosen.has(q.lectureId) && (types === 'both' || q.type === types)).length;
  const countPerLecture = new Map<string, number>();
  for (const q of questions) countPerLecture.set(q.lectureId, (countPerLecture.get(q.lectureId) ?? 0) + 1);
  const validCount = Number.isInteger(count) && count >= 1 && count <= 500;
  const effective = Math.min(count, available);

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const s = await startQuiz({ lectureIds: [...chosen], count, types });
      navigate(`/session/${s.id}`, { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const allOn = chosen.size === lectures.length;

  return (
    <div className="screen">
      <BackHeader title="إنشاء اختبار" />

      <section className="card">
        <div className="row-between">
          <h2 className="card-title">المحاضرات</h2>
          <button className="link-btn" onClick={() => setSelected(allOn ? new Set() : new Set(lectures.map((l) => l.id)))}>
            {allOn ? 'إلغاء الكل' : 'تحديد الكل'}
          </button>
        </div>
        <ul className="check-list">
          {lectures.map((l) => (
            <li key={l.id}>
              <label className="check">
                <input type="checkbox" checked={chosen.has(l.id)} onChange={() => toggle(l.id)} />
                <span className="check-text">{l.title}</span>
                <span className="muted small">{countPerLecture.get(l.id) ?? 0}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="card-title">عدد الأسئلة</h2>
        <div className="chips">
          {COUNTS.map((n) => (
            <button key={n} className={`chip${!custom && count === n ? ' on' : ''}`} onClick={() => { setCustom(false); setCount(n); }}>
              {n}
            </button>
          ))}
          <button className={`chip${custom ? ' on' : ''}`} onClick={() => setCustom(true)}>
            عدد آخر
          </button>
        </div>
        {custom && (
          <label className="field">
            <span>اكتب العدد</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={Number.isFinite(count) ? count : ''}
              onChange={(e) => setCount(e.target.valueAsNumber)}
            />
          </label>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">نوع الأسئلة</h2>
        <div className="chips">
          {([
            ['both', 'الكل'],
            ['tf', 'صح وخطأ فقط'],
            ['mcq', 'اختيار من متعدد فقط'],
          ] as const).map(([v, label]) => (
            <button key={v} className={`chip${types === v ? ' on' : ''}`} onClick={() => setTypes(v)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="preview">
        {validCount && available > 0 ? (
          <>
            <p className="preview-split">{formatSplit(splitTargets(effective), DIFFICULTY_LABELS)}</p>
            {available < count && <p className="hint">المتاح {available} سؤال فقط، بنستخدمها كلها.</p>}
          </>
        ) : (
          <p className="hint">{available === 0 ? 'ما فيه أسئلة بهذا الاختيار.' : 'اختر عدد بين 1 و 500.'}</p>
        )}
      </section>

      {err && <ErrorState error={err} />}

      <button className="btn btn-primary btn-large" disabled={busy || !validCount || available === 0} onClick={start}>
        {busy ? 'جاري التجهيز…' : 'ابدأ'}
      </button>
    </div>
  );
}

/** Header with a back link, used on full-screen pages. */
export function BackHeader({ title, to = '/' }: { title: string; to?: string }) {
  return (
    <header className="page-header with-back">
      <Link to={to} className="back" aria-label="رجوع">
        →
      </Link>
      <h1>{title}</h1>
    </header>
  );
}
