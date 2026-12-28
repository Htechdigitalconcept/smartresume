/** "Save from the web" dialog: bookmarklet + Job Saver extension instructions. */

import { BookmarkPlus, Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlay';
/** The one-click saver for job pages, pointed back at this copy of the app. */
/**
 * Chrome Web Store listing for the Job Saver extension. Paste the listing URL
 * here once published (see extension/STORE.md) and the save dialog switches
 * from the manual .zip install to true one-click "Add to Chrome". Empty until then.
 */
const EXTENSION_STORE_URL = '';

function bookmarkletCode(): string {
  const base = `${window.location.origin}/applications`;
  return (
    `javascript:(()=>{const m=(s)=>document.querySelector(s)?.content||'';` +
    `const title=(m('meta[property="og:title"]')||document.title).slice(0,140);` +
    `const sel=window.getSelection()?.toString()||'';` +
    `const desc=(sel||m('meta[name="description"]')||m('meta[property="og:description"]')).slice(0,6000);` +
    `window.open('${base}?save=1&title='+encodeURIComponent(title)+'&url='+encodeURIComponent(location.href)+'&description='+encodeURIComponent(desc),'_blank');})()`
  );
}

export function SaveFromWebDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  const code = open ? bookmarkletCode() : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy did not work — long-press the button below instead.');
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Save jobs in one click">
      <div className="space-y-4 text-sm text-slate-600">
        <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
          <p className="text-base font-semibold text-slate-900">Easiest: the Job Saver extension</p>
          <p className="mt-1">
            One click on the SmartResume toolbar icon saves the job you're viewing — title, link and advert text filled in.
          </p>
          {EXTENSION_STORE_URL ? (
            <a
              href={EXTENSION_STORE_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700"
            >
              <Download className="size-4" aria-hidden /> Add to Chrome — one click
            </a>
          ) : (
            <>
              <a
                href="/smartresume-job-saver.zip"
                download
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700"
              >
                <Download className="size-4" aria-hidden /> Download extension (.zip)
              </a>
              <ol className="mt-3 list-decimal space-y-1 pl-5">
                <li>Unzip the download.</li>
                <li>
                  Open <span className="font-medium text-slate-800">chrome://extensions</span> and switch on{' '}
                  <span className="font-medium text-slate-800">Developer mode</span> (top right).
                </li>
                <li>
                  Click <span className="font-medium text-slate-800">Load unpacked</span> and choose the unzipped folder.
                </li>
                <li>Pin the SmartResume icon to your toolbar.</li>
              </ol>
              <p className="mt-2 text-[13px] text-slate-500">For Chrome, Edge and Brave. One-click store install is on its way.</p>
            </>
          )}
        </div>
        <div>
          <p className="font-medium text-slate-800">Or use the bookmarklet — no install</p>
          <p className="mt-1">
            Drag the button below to your bookmarks bar. Then, on any job advert page, click it and the job opens here ready to
            save — title, link and advert text filled in.
          </p>
        <div className="flex flex-wrap items-center gap-2">
          <a
            ref={(el) => {
              // Set imperatively: React blocks javascript: hrefs in JSX.
              if (el) el.setAttribute('href', code);
            }}
            href="#save-job"
            onClick={(e) => e.preventDefault()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <BookmarkPlus className="size-4" aria-hidden /> Save job to SmartCV
          </a>
          <Button size="sm" variant="secondary" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy code'}
          </Button>
        </div>
        <p className="text-[13px] text-slate-500">
          Tip: select the job description text before clicking — the saver uses your selection when the page hides its text from
          scripts. No store approval needed either way.
        </p>
        </div>
      </div>
    </Dialog>
  );
}
