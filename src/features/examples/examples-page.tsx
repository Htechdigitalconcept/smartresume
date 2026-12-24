import { AlertTriangle, BookOpenText, ChevronDown, Copy, FileEdit, Search } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { buildExampleResume, EXAMPLES, type ExampleResume } from '@/lib/examples/library';
import { createAndSaveResume, logActivity } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';

export function ExamplesPage() {
  useDocumentTitle('Example resumes');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const navigate = useNavigate();

  const q = query.trim().toLowerCase();
  const shown = EXAMPLES.filter(
    (e) => !q || [e.role, e.category, ...e.skills].join(' ').toLowerCase().includes(q),
  );

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied — edit it with your own details before using it.');
    } catch {
      toast.error('Copy did not work in this browser.');
    }
  };

  const start = async (example: ExampleResume) => {
    try {
      const saved = await createAndSaveResume(buildExampleResume(example), `Started from the ${example.role} example`);
      await logActivity('create', `Started a resume from the ${example.role} example`, saved.id);
      toast.success('Example draft created. Replace every detail with your own.');
      await navigate(`/resumes/${saved.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        title="Example resumes"
        description="Real examples of strong summaries, bullets and skills — study the form, then make it yours."
      />
      <Callout tone="warning" title="Examples teach the form — they are not your facts" className="mb-4">
        Every number and achievement below is illustrative. Rewrite them with your own experience before you apply; submitting someone
        else's details word-for-word will hurt you.
      </Callout>
      <div className="mb-4 flex max-w-md items-center gap-2">
        <Search className="size-4 shrink-0 text-slate-400" aria-hidden />
        <Input aria-label="Search examples" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by role or skill, e.g. Excel" />
      </div>
      {shown.length === 0 && <p className="text-sm text-slate-500">No example matches “{query}”.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map((example) => {
          const open = openId === example.id;
          const bulletCount = example.experience.reduce((n, e) => n + e.bullets.length, 0);
          return (
            <Card key={example.id}>
              <CardHeader
                icon={BookOpenText}
                title={example.role}
                description={`${example.category} · ${plural(bulletCount, 'example bullet')} · ${plural(example.skills.length, 'skill')}`}
                action={<Badge tone="green">Template</Badge>}
              />
              <CardBody className="space-y-3">
                <p className={`text-sm leading-relaxed text-slate-600 ${open ? '' : 'line-clamp-3'}`}>{example.summary}</p>
                <div className="flex flex-wrap gap-1.5">
                  {example.skills.slice(0, 6).map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                  {example.skills.length > 6 && <Badge tone="neutral">+{example.skills.length - 6} more</Badge>}
                </div>
                {open && <ExampleDetail example={example} onCopy={copy} />}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="primary" size="sm" onClick={() => void start(example)}>
                    <FileEdit /> Start from this example
                  </Button>
                  <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpenId(open ? null : example.id)}>
                    <ChevronDown className={open ? 'transition-transform' : '-rotate-90 transition-transform'} aria-hidden />
                    {open ? 'Hide example' : 'View example'}
                  </Button>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function ExampleDetail({ example, onCopy }: { example: ExampleResume; onCopy: (text: string) => void }) {
  return (
    <div className="space-y-4 border-t border-slate-100 pt-3">
      <div>
        <h3 className="mb-1.5 text-[13px] font-semibold text-slate-900">Professional summary</h3>
        <p className="text-sm leading-relaxed text-slate-600">{example.summary}</p>
        <Button size="sm" variant="ghost" className="mt-1" onClick={() => void onCopy(example.summary)}>
          <Copy /> Copy summary
        </Button>
      </div>
      {example.experience.map((entry) => (
        <div key={entry.title}>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
            <AlertTriangle className="size-3.5 text-amber-500" aria-hidden /> {entry.title} — example bullets
          </h3>
          <ul className="space-y-1.5">
            {entry.bullets.map((text) => (
              <li key={text} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                <span className="min-w-0 flex-1 text-[13px] leading-relaxed text-slate-700">{text}</span>
                <Button size="icon-sm" variant="ghost" aria-label="Copy this bullet" onClick={() => void onCopy(text)}>
                  <Copy />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div>
        <h3 className="mb-1.5 text-[13px] font-semibold text-slate-900">Skills line</h3>
        <div className="flex flex-wrap gap-1.5">
          {example.skills.map((s) => (
            <Badge key={s} tone="green">{s}</Badge>
          ))}
        </div>
      </div>
    </div>
  );
}
