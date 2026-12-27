import { ArrowRight, BookOpenText, Check, ChevronRight, Copy, FileEdit, LayoutTemplate, Sparkles } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ResumePreview } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { buildExampleResume, EXAMPLES, type ExampleResume } from '@/lib/examples/library';
import {
  exampleDescription,
  examplePath,
  exampleSections,
  exampleTitle,
  relatedExamples,
  templateName,
} from '@/lib/seo/example-pages';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { createAndSaveResume, logActivity } from '@/lib/storage/repo';
import { TEMPLATE_LIST } from '@/lib/templates/registry';
import { errorMessage, plural } from '@/lib/utils';

/** Keeps the tab title and meta description in step when arriving by in-app navigation. */
function useExampleMeta(example: ExampleResume) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = exampleTitle(example);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const previousDescription = meta?.content ?? '';
    if (meta) meta.content = exampleDescription(example);
    return () => {
      document.title = previousTitle;
      if (meta) meta.content = previousDescription;
    };
  }, [example]);
}

export function ExampleDetailPage() {
  const { id } = useParams();
  const example = EXAMPLES.find((e) => e.id === id);
  if (!example) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <EmptyState
          icon={BookOpenText}
          title="Example not found"
          action={
            <Button asChild variant="primary">
              <Link to="/examples">Browse all examples</Link>
            </Button>
          }
        >
          That example does not exist — it may have been renamed. Browse the full library instead.
        </EmptyState>
      </div>
    );
  }
  return <ExampleDetailContent example={example} />;
}

function ExampleDetailContent({ example }: { example: ExampleResume }) {
  useExampleMeta(example);
  const navigate = useNavigate();
  const resume = useMemo(() => buildExampleResume(example), [example]);
  const templateId = example.templateId ?? 'modern';
  const template = TEMPLATE_LIST.find((t) => t.id === templateId);
  const premiumGate = usePremiumGate();
  const related = relatedExamples(example, EXAMPLES);

  const start = async () => {
    if (premiumGate(template?.premium)) return;
    try {
      const saved = await createAndSaveResume(buildExampleResume(example), `Started from the ${example.role} example`);
      await logActivity('create', `Started a resume from the ${example.role} example`, saved.id);
      toast.success('Example draft created. Replace every detail with your own.');
      await navigate(`/resumes/${saved.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Bullet copied — swap in your own numbers before using it.');
    } catch {
      window.prompt('Copy this bullet:', value);
    }
  };

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3">
        <ol className="flex flex-wrap items-center gap-1 text-[13px] text-slate-500">
          <li>
            <Link to="/" className="hover:text-brand-700 hover:underline">
              Home
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <Link to="/examples" className="hover:text-brand-700 hover:underline">
              Example resumes
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="font-medium text-slate-800">
            {example.role} CV Example
          </li>
        </ol>
      </nav>

      <PageHeader
        title={`${example.role} CV Example`}
        description={`${example.category} · built with the ${templateName(example)} template. Study the form, then make it yours.`}
      />

      <p className="mb-4 max-w-3xl text-[15px] leading-relaxed text-slate-700">{example.summary}</p>

      <div className="mb-5 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void start()}>
          <FileEdit /> Start from this example
        </Button>
        <Button asChild variant="secondary">
          <Link to="/examples">Browse all {EXAMPLES.length} examples</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/templates">
            See CV templates <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
        <Card>
          <CardHeader
            icon={BookOpenText}
            title="Live preview"
            description="Exactly what you get when you start from this example — every section editable in the builder."
          />
          <CardBody className="bg-slate-50">
            <ResumePreview resume={resume} />
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader icon={Check} title="What's in this CV" />
            <CardBody>
              <ul className="space-y-2">
                {exampleSections(example).map((section) => (
                  <li key={section} className="flex items-start gap-2 text-sm text-slate-700">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                    <span>{section}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
                icon={LayoutTemplate}
                title={templateName(example)}
                description={template?.bestFor}
                action={
                  template?.premium ? (
                    <Badge tone="amber">
                      <Sparkles className="size-3" aria-hidden /> Premium
                    </Badge>
                  ) : undefined
                }
              />
            <CardBody>
              <Link to="/templates" className="block overflow-hidden rounded-lg border border-slate-200">
                <img
                  src={`${import.meta.env.BASE_URL}templates/${templateId}.webp`}
                  alt={`${templateName(example)} template preview`}
                  className="w-full"
                  loading="lazy"
                />
              </Link>
              <p className="mt-2 text-[13px] text-slate-500">
                This example starts on the {templateName(example)} template. <Link to="/templates" className="font-medium text-brand-700 hover:underline">Browse all templates</Link>
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Skills in this example" description={`${plural(example.skills.length, 'skill')} — swap in your own`} />
            <CardBody>
              <div className="flex flex-wrap gap-1.5">
                {example.skills.map((s) => (
                  <Badge key={s} tone="green">
                    {s}
                  </Badge>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-5">
        <CardHeader
          icon={Copy}
          title={`${example.role} bullet examples`}
          description="Copy any line, then swap in your own numbers — or start from this example and edit in place."
        />
        <CardBody>
          <ul className="space-y-2">
            {example.experience.flatMap((job) => job.bullets).map((text) => (
              <li key={text} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                <p className="min-w-0 flex-1 text-sm text-slate-800">{text}</p>
                <Button size="icon-sm" variant="ghost" aria-label="Copy bullet" onClick={() => void copy(text)}>
                  <Copy />
                </Button>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Callout tone="warning" title="Examples teach the form — they are not your facts" className="mt-5">
        Every number and achievement here is illustrative. Rewrite them with your own experience before you apply; submitting someone
        else's details word-for-word will hurt you.
      </Callout>

      <h2 className="mt-8 mb-3 text-lg font-semibold text-slate-900">More CV examples to learn from</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {related.map((rel) => (
          <Link
            key={rel.id}
            to={examplePath(rel)}
            className="group rounded-xl border border-slate-200 bg-white p-4 shadow-card transition-colors hover:border-brand-300"
          >
            <h3 className="font-semibold text-slate-900 group-hover:text-brand-700">{rel.role} CV Example</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {rel.category} · {plural(rel.skills.length, 'skill')}
            </p>
            <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-slate-600">{rel.summary}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-brand-700">
              View example <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
