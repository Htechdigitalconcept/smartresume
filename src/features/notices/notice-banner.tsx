import { Megaphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchCurrentNotice, type Notice } from '@/lib/admin/notices';

const dismissedKey = (id: string) => `smartresume-notice-dismissed:${id}`;

/**
 * Owner-posted announcement strip at the top of the app. Shows only while
 * the notice's scheduled window is running; dismissing it is remembered on
 * this device. Renders nothing when notices are unavailable.
 */
export function NoticeBanner() {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchCurrentNotice().then((current) => {
      if (cancelled || !current) return;
      let dismissed: boolean;
      try {
        dismissed = localStorage.getItem(dismissedKey(current.id)) === '1';
      } catch {
        dismissed = false;
      }
      if (!cancelled && !dismissed) setNotice(current);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!notice) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(dismissedKey(notice.id), '1');
    } catch {
      // Private browsing may refuse storage; hiding for this visit is enough.
    }
    setNotice(null);
  };

  return (
    <div className="border-b border-brand-100 bg-brand-50 text-brand-900" role="status">
      <div className="mx-auto flex max-w-7xl items-start gap-2.5 px-4 py-2.5 sm:px-6 lg:px-8">
        <Megaphone className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
        <p className="min-w-0 flex-1 text-sm leading-snug">{notice.message}</p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss notice"
          className="shrink-0 rounded p-0.5 text-brand-700 transition-colors hover:bg-brand-100"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
