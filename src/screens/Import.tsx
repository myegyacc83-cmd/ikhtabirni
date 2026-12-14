import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { MAX_FILE_BYTES, formatDate, parseJson, readFileText } from '../lib/format';
import { prepareImport } from '../import/importBank';
import type { ImportPlan } from '../import/merge';
import type { ValidationError } from '../schema/bank';
import { ErrorState, Loading } from '../components/States';

type Stage =
  | { kind: 'input' }
  | { kind: 'checking' }
  | { kind: 'errors'; errors: ValidationError[] }
  | { kind: 'failed'; message: string }
  | { kind: 'preview'; plan: ImportPlan }
  | { kind: 'saving'; plan: ImportPlan }
  | { kind: 'done'; added: number; updated: number; skipped: number };

const MAX_ERRORS_SHOWN = 50;

/** Import screen: file or pasted JSON → validate → preview → confirm. */
export function Import() {
  const [stage, setStage] = useState<Stage>({ kind: 'input' });
  const [text, setText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const history = useAsync(() => storage.getImports());

  const check = async (getText: () => Promise<string>) => {
    setStage({ kind: 'checking' });
    try {
      const data = parseJson(await getText());
      const r = await prepareImport(data);
      setStage(r.ok ? { kind: 'preview', plan: r.plan } : { kind: 'errors', errors: r.errors });
    } catch (e) {
      setStage({ kind: 'failed', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    void check(() => readFileText(f, MAX_FILE_BYTES));
    if (fileRef.current) fileRef.current.value = '';
  };

  const save = async (plan: ImportPlan) => {
    setStage({ kind: 'saving', plan });
    try {
      const rec = await storage.commitImport(plan);
      setStage({ kind: 'done', added: rec.added, updated: rec.updated, skipped: rec.skipped });
      setText('');
      history.reload();
    } catch (e) {
      setStage({ kind: 'failed', message: `ما انحفظ شيء. ${e instanceof Error ? e.message : String(e)}` });
    }
  };

  const reset = () => setStage({ kind: 'input' });

  return (
    <div className="screen">
      <header className="page-header">
        <h1>استيراد أسئلة</h1>
      </header>

      {(stage.kind === 'input' || stage.kind === 'checking') && (
        <>
          <section className="card">
            <h2 className="card-title">من ملف</h2>
            <p className="muted">اختر ملف بنك أسئلة بصيغة JSON (الحد الأقصى 10 MB).</p>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="file-input"
              id="bank-file"
              onChange={(e) => onFile(e.target.files?.[0])}
              disabled={stage.kind === 'checking'}
            />
            <label htmlFor="bank-file" className="btn btn-primary">
              اختر ملف
            </label>
          </section>
          <section className="card">
            <h2 className="card-title">أو الصق النص</h2>
            <textarea
              className="json-input"
              dir="ltr"
              rows={8}
              placeholder='{ "schemaVersion": 1, ... }'
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
            />
            <button className="btn btn-secondary" disabled={!text.trim() || stage.kind === 'checking'} onClick={() => check(async () => text)}>
              {stage.kind === 'checking' ? 'جاري الفحص…' : 'افحص النص'}
            </button>
          </section>
        </>
      )}

      {stage.kind === 'failed' && (
        <>
          <ErrorState error={stage.message} />
          <button className="btn btn-secondary" onClick={reset}>رجوع</button>
        </>
      )}

      {stage.kind === 'errors' && (
        <section className="card card-error" role="alert">
          <h2 className="card-title">الملف فيه أخطاء ({stage.errors.length}) وما استوردنا شيء</h2>
          <p className="muted">صحّح الأخطاء في الملف وجرّب مرة ثانية.</p>
          <ul className="error-list" dir="rtl">
            {stage.errors.slice(0, MAX_ERRORS_SHOWN).map((e, i) => (
              <li key={i}>
                <code dir="ltr">{e.path}</code>: {e.message}
              </li>
            ))}
          </ul>
          {stage.errors.length > MAX_ERRORS_SHOWN && <p className="muted">و {stage.errors.length - MAX_ERRORS_SHOWN} أخطاء ثانية…</p>}
          <button className="btn btn-secondary" onClick={reset}>رجوع</button>
        </section>
      )}

      {(stage.kind === 'preview' || stage.kind === 'saving') && (
        <Preview plan={stage.plan} saving={stage.kind === 'saving'} onConfirm={() => save(stage.plan)} onCancel={reset} />
      )}

      {stage.kind === 'done' && (
        <section className="card card-ok">
          <h2 className="card-title">تم الاستيراد ✓</h2>
          <p>
            أضفنا {stage.added} سؤال، وحدّثنا {stage.updated}، وتخطّينا {stage.skipped} مكرر.
          </p>
          <div className="row">
            <Link className="btn btn-primary" to="/quiz/new">ابدأ اختبار</Link>
            <button className="btn btn-secondary" onClick={reset}>استيراد ملف ثاني</button>
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="card-title">سجل الاستيراد</h2>
        {history.status === 'loading' && <Loading />}
        {history.status === 'error' && <ErrorState error={history.error} onRetry={history.reload} />}
        {history.status === 'ready' &&
          (history.data.length === 0 ? (
            <p className="muted">ما استوردت شيء للحين.</p>
          ) : (
            <ul className="history">
              {history.data.map((h) => (
                <li key={h.id}>
                  <div className="row-between">
                    <code dir="ltr">{h.bankId}</code>
                    <span className="muted small">{formatDate(h.importedAt, true)}</span>
                  </div>
                  {h.title && <div className="small">{h.title}</div>}
                  <div className="muted small">
                    جديد {h.added} · محدّث {h.updated} · مكرر {h.skipped}
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}

function Preview({ plan, saving, onConfirm, onCancel }: { plan: ImportPlan; saving: boolean; onConfirm: () => void; onCancel: () => void }) {
  const nothing = plan.newQuestions.length + plan.updatedQuestions.length + plan.newLectures.length + plan.updatedLectures.length === 0;
  return (
    <section className="card">
      <h2 className="card-title">معاينة قبل الحفظ</h2>
      <p className="muted">
        <code dir="ltr">{plan.bankId}</code> {plan.title && `· ${plan.title}`}
      </p>
      <dl className="summary">
        <div><dt>محاضرات جديدة</dt><dd>{plan.newLectures.length}</dd></div>
        <div><dt>محاضرات محدّثة</dt><dd>{plan.updatedLectures.length}</dd></div>
        <div><dt>أسئلة جديدة</dt><dd>{plan.newQuestions.length}</dd></div>
        <div><dt>أسئلة محدّثة</dt><dd>{plan.updatedQuestions.length}</dd></div>
        <div><dt>مكررة (بنتخطاها)</dt><dd>{plan.skipped.length}</dd></div>
      </dl>
      {plan.skipped.length > 0 && (
        <details className="skipped">
          <summary>عرض الأسئلة المكررة ({plan.skipped.length})</summary>
          <ul>
            {plan.skipped.map((s) => (
              <li key={s.id}>
                <code dir="ltr">{s.id}</code> — {s.question}
                <div className="muted small">
                  {s.reason === 'identical' ? 'موجود بنفس المحتوى' : `نفس نص السؤال ${s.matchesId} في نفس المحاضرة`}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {nothing && <p className="hint">ما فيه شيء جديد في هذا الملف.</p>}
      <div className="row">
        <button className="btn btn-primary" onClick={onConfirm} disabled={saving}>
          {saving ? 'جاري الحفظ…' : 'تأكيد الاستيراد'}
        </button>
        <button className="btn btn-secondary" onClick={onCancel} disabled={saving}>
          إلغاء
        </button>
      </div>
    </section>
  );
}
