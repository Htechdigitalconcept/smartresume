import { CloudAlert, Download, Link2Off, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ResumePreview } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { EmptyState, Spinner } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { decodeResumeLink } from '@/lib/share/link';
import type { Resume } from '@/lib/model/schema';
import { errorMessage } from '@/lib/utils';
import { download, resumeExport } from '../export/export-menu';

/** A shared resume link: everything needed is in the address, decoded here. */
export function SharePage() {
  const { payload = '' } = useParams();
  const [state, setState] = useState<{ resume?: Resume | null; busted: boolean }>({ busted: false });
  useDocumentTitle(state.resume ? `${state.resume.name} · Shared resume` : 'Shared resume');

  useEffect(() => {
    let live = true;
    void decodeResumeLink(payload).then((resume) => live && setState({ resume, busted: false }), () => live && setState({ resume: null, busted: true }));
    return () => {
      live = false;
    };
  }, [payload]);

  if (state.busted) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <EmptyState icon={CloudAlert} title="Could not open this link">The link may be incomplete — ask the sender to copy it again.</EmptyState>
      </div>
    );
  }
  if (!state.resume) {
    if (payload && state.resume === null) {
      return (
        <div className="mx-auto max-w-lg px-4 py-20">
          <EmptyState icon={Link2Off} title="This link does not open" action={<Button asChild variant="primary"><Link to="/">Build your own resume</Link></Button>}>
            Shared links carry the whole resume in the address. If part of it was cut off when it was copied, ask for a fresh copy.
          </EmptyState>
        </div>
      );
    }
    return <Spinner className="h-dvh" />;
  }

  const resume = state.resume;
  return (
    <div className="min-h-dvh bg-slate-100">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 sm:bg-white/95 sm:px-4 sm:backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{resume.name}</p>
          <p className="truncate text-xs text-slate-500">Shared with you · read-only</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void download(resumeExport(resume), 'pdf').catch((e: unknown) => toast.error(errorMessage(e)))}
        >
          <Download /> PDF
        </Button>
        <Button asChild size="sm" variant="primary">
          <Link to="/">
            <Sparkles /> Build your own
          </Link>
        </Button>
      </header>
      <main className="mx-auto max-w-[50rem] p-4 sm:p-6">
        <ResumePreview resume={resume} />
        <p className="mt-4 text-center text-xs text-slate-400">
          This resume is carried entirely by its link — nothing was uploaded to a server. Built by{' '}
          <a href="https://htechdc.vercel.app/" target="_blank" rel="noopener noreferrer" className="underline">
            Htech
          </a>
          .
        </p>
      </main>
    </div>
  );
}
