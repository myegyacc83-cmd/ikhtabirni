import type { ReactNode } from 'react';

/** Loading placeholder. */
export function Loading({ label = 'جاري التحميل…' }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden />
      <p>{label}</p>
    </div>
  );
}

/** Error box with an optional retry button. */
export function ErrorState({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const msg = typeof error === 'string' ? error : error.message;
  return (
    <div className="state state-error" role="alert">
      <p className="state-title">صار خطأ</p>
      <p>{msg}</p>
      {onRetry && (
        <button className="btn btn-secondary" onClick={onRetry}>
          حاول مرة ثانية
        </button>
      )}
    </div>
  );
}

/** Empty state with a title, text and optional actions. */
export function EmptyState({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="state state-empty">
      <p className="state-title">{title}</p>
      {children}
      {actions && <div className="stack">{actions}</div>}
    </div>
  );
}
