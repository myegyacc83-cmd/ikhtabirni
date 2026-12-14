import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Props for {@link ConfirmDialog}. */
export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** If set, the user must type this word before confirming (strong confirm). */
  requireText?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Modal confirm dialog built on the native `<dialog>` element. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) {
      setTyped('');
      d.showModal();
    } else if (!props.open && d.open) d.close();
  }, [props.open]);

  const canConfirm = !props.busy && (!props.requireText || typed.trim() === props.requireText);
  return (
    <dialog
      ref={ref}
      className="dialog"
      onCancel={(e) => {
        e.preventDefault();
        props.onCancel();
      }}
    >
      <h2>{props.title}</h2>
      <div className="dialog-body">{props.children}</div>
      {props.requireText && (
        <label className="field">
          <span>
            للتأكيد اكتب «<b>{props.requireText}</b>»
          </span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
      )}
      <div className="row">
        <button className={`btn ${props.danger ? 'btn-danger' : 'btn-primary'}`} disabled={!canConfirm} onClick={props.onConfirm}>
          {props.confirmLabel}
        </button>
        <button className="btn btn-secondary" onClick={props.onCancel} disabled={props.busy}>
          {props.cancelLabel ?? 'إلغاء'}
        </button>
      </div>
    </dialog>
  );
}
