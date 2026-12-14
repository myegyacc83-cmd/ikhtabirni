import { useState } from 'react';
import { dismissInstallHint, isInstallHintDismissed, useInstall } from '../pwa/install';
import { ShareIcon } from './Icons';

/** The iOS "Add to Home Screen" steps. */
export function IosSteps() {
  return (
    <ol className="ios-steps">
      <li>
        اضغط زر المشاركة <ShareIcon className="inline-icon" /> ⬆️ في أسفل Safari
      </li>
      <li>اختر «إضافة إلى الشاشة الرئيسية»</li>
      <li>اضغط «إضافة»</li>
    </ol>
  );
}

/**
 * Install prompt card. On Home it is dismissible and hides once dismissed;
 * in Settings it always shows the right option for the device.
 */
export function InstallCard({ variant }: { variant: 'home' | 'settings' }) {
  const install = useInstall();
  const [dismissed, setDismissed] = useState(isInstallHintDismissed());

  if (variant === 'home' && (dismissed || install.installed || (!install.canPrompt && !install.showIosSteps))) return null;

  const close =
    variant === 'home' ? (
      <button
        className="card-close"
        aria-label="إخفاء"
        onClick={() => {
          dismissInstallHint();
          setDismissed(true);
        }}
      >
        ×
      </button>
    ) : null;

  if (install.installed) {
    return <p className="muted">التطبيق مثبّت على جهازك ✓</p>;
  }

  return (
    <div className={variant === 'home' ? 'card card-accent' : ''}>
      {close}
      {install.canPrompt && (
        <>
          {variant === 'home' && <p className="card-title">ثبّت اختبرني على جهازك</p>}
          <p className="muted">يفتح كتطبيق مستقل ويشتغل بدون إنترنت.</p>
          <button className="btn btn-primary" onClick={() => install.prompt()}>
            ثبّت التطبيق
          </button>
        </>
      )}
      {install.showIosSteps && (
        <>
          {variant === 'home' && <p className="card-title">أضف اختبرني للشاشة الرئيسية</p>}
          <IosSteps />
        </>
      )}
      {variant === 'settings' && !install.canPrompt && !install.showIosSteps && (
        <>
          <p className="muted">على الآيفون (Safari):</p>
          <IosSteps />
          <p className="muted">على أندرويد (Chrome): قائمة المتصفح ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</p>
        </>
      )}
    </div>
  );
}
