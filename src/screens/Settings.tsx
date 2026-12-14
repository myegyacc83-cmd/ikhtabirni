import { useRef, useState } from 'react';
import { storage } from '../storage';
import { useAsync } from '../lib/useAsync';
import { MAX_FILE_BYTES, formatDate, parseJson, readFileText, todayYMD } from '../lib/format';
import { backupSchema, type Backup } from '../schema/backup';
import { ErrorState, Loading } from '../components/States';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { InstallCard } from '../components/InstallCard';

/** Settings: exam date, backup/restore, delete all, install. */
export function Settings() {
  const state = useAsync(() => storage.getSettings());
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<Backup | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const restoreRef = useRef<HTMLInputElement>(null);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  const settings = state.data;

  const run = async (fn: () => Promise<void>, ok?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ kind: 'ok', text: ok });
      state.reload();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const exportBackup = () =>
    run(async () => {
      await storage.saveSettings({ lastBackupAt: new Date().toISOString() });
      const backup = await storage.exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ikhtabirni-backup-${todayYMD()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'تم تصدير النسخة الاحتياطية.');

  const pickRestore = async (f: File | undefined) => {
    if (restoreRef.current) restoreRef.current.value = '';
    if (!f) return;
    setMsg(null);
    try {
      const data = parseJson(await readFileText(f, MAX_FILE_BYTES));
      const r = backupSchema.safeParse(data);
      if (!r.success) {
        const first = r.error.issues[0];
        const own = first && /[؀-ۿ]/.test(first.message) ? first.message : 'الملف ناقص أو تالف.';
        throw new Error(`هذا الملف مو نسخة احتياطية صالحة: ${own}`);
      }
      setPendingRestore(r.data);
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div className="screen">
      <header className="page-header">
        <h1>الإعدادات</h1>
      </header>

      {msg && (
        <p className={msg.kind === 'ok' ? 'banner banner-ok' : 'banner banner-error'} role={msg.kind === 'error' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}

      <section className="card">
        <h2 className="card-title">موعد الاختبار</h2>
        <div className="row">
          <input
            type="date"
            className="date-input"
            value={settings.examDate ?? ''}
            onChange={(e) => run(() => storage.saveSettings({ examDate: e.target.value || undefined }).then(() => {}))}
            aria-label="تاريخ الاختبار"
          />
          {settings.examDate && (
            <button className="btn btn-secondary btn-small" onClick={() => run(() => storage.saveSettings({ examDate: undefined }).then(() => {}))}>
              مسح التاريخ
            </button>
          )}
        </div>
        <p className="muted small">يظهر العد التنازلي في الرئيسية إذا حددت تاريخ.</p>
      </section>

      <section className="card">
        <h2 className="card-title">النسخ الاحتياطي</h2>
        <p className="muted small">
          {settings.lastBackupAt ? `آخر تصدير: ${formatDate(settings.lastBackupAt, true)}` : 'ما صدّرت نسخة احتياطية للحين.'}
        </p>
        <div className="stack">
          <button className="btn btn-primary" onClick={exportBackup} disabled={busy}>
            تصدير نسخة احتياطية
          </button>
          <input ref={restoreRef} id="restore-file" type="file" accept=".json,application/json" className="file-input" onChange={(e) => pickRestore(e.target.files?.[0])} />
          <label htmlFor="restore-file" className="btn btn-secondary">
            استعادة نسخة احتياطية
          </label>
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">تثبيت التطبيق</h2>
        <InstallCard variant="settings" />
        <p className="muted small">على الآيفون، بيانات التطبيق المثبّت منفصلة عن Safari. صدّر نسخة احتياطية قبل ما تحذف التطبيق.</p>
      </section>

      <section className="card card-danger">
        <h2 className="card-title">منطقة الخطر</h2>
        <button className="btn btn-danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
          حذف كل البيانات
        </button>
      </section>

      <p className="muted small center">اختبرني · كل البيانات محفوظة على جهازك فقط</p>

      <ConfirmDialog
        open={!!pendingRestore}
        title="استعادة النسخة الاحتياطية؟"
        confirmLabel="استبدل بياناتي"
        danger
        busy={busy}
        onCancel={() => setPendingRestore(null)}
        onConfirm={() => {
          const b = pendingRestore!;
          setPendingRestore(null);
          void run(() => storage.restoreBackup(b), 'تمت الاستعادة.');
        }}
      >
        {pendingRestore && (
          <p>
            النسخة من {formatDate(pendingRestore.exportedAt, true)} فيها {pendingRestore.questions.length} سؤال و
            {pendingRestore.lectures.length} محاضرة. <b>بتستبدل كل البيانات الحالية</b> (الأسئلة والتقدم والسجل والإعدادات).
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        title="حذف كل البيانات؟"
        confirmLabel="احذف كل شيء"
        danger
        requireText="احذف"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void run(() => storage.clearAll(), 'تم حذف كل البيانات.');
        }}
      >
        <p>بينحذف كل شيء: الأسئلة والتقدم والمراجعة والسجل والإعدادات. ما تقدر ترجعها إلا من نسخة احتياطية.</p>
      </ConfirmDialog>
    </div>
  );
}
