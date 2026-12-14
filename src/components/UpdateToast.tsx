import { useState } from 'react';
import { useUpdateReady } from '../pwa/serviceWorker';

/** Toast shown when a new app version is ready. */
export function UpdateToast() {
  const ready = useUpdateReady();
  const [hidden, setHidden] = useState(false);
  if (!ready || hidden) return null;
  return (
    <div className="toast" role="status">
      <span>فيه تحديث جديد</span>
      <button className="btn btn-small btn-light" onClick={() => window.location.reload()}>
        حدّث الآن
      </button>
      <button className="toast-close" aria-label="إغلاق" onClick={() => setHidden(true)}>
        ×
      </button>
    </div>
  );
}
