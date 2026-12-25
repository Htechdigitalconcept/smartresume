import {
  ArrowRight,
  BookOpenText,
  Bookmark,
  BriefcaseBusiness,
  Check,
  FilePlus2,
  FileUp,
  Mail,
  MessageCircleQuestion,
  ScanSearch,
  Sparkles,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody } from '@/components/ui/card';
import { TEMPLATE_LIST } from '@/lib/templates/registry';
import { EXAMPLES } from '@/lib/examples/library';
import { templateImage } from '@/lib/templates/images';
import { cn } from '@/lib/utils';
import { HeroDemo } from './hero-demo';

/**
 * The marketing homepage, shown at `/` only while this device has no resumes
 * yet. Once someone creates or imports one, `/` is their dashboard again —
 * the landing page never slows down a returning user. Visuals are real app
 * assets (template images, real example summaries) plus a live animated
 * demo of the build → check → track loop — no stock photos, no recordings.
 */

const FEATURED_EXAMPLE_IDS = ['accountant', 'software-developer', 'nurse', 'teacher', 'data-analyst', 'sales-executive'];

const FEATURES: { icon: LucideIcon; title: string; children: string }[] = [
  {
    icon: ScanSearch,
    title: 'Resume check & Parse Vision',
    children:
      'See exactly what Workday, Greenhouse and Lever extract from your CV — plus spelling, grammar and vague-bullet fixes, most important first.',
  },
  {
    icon: Target,
    title: 'Job match & tailoring',
    children:
      'Paste any advert to see missing keywords and stated requirements, then tailor a copy for that job. Your original stays untouched.',
  },
  {
    icon: BriefcaseBusiness,
    title: 'Application tracker',
    children:
      'List or Kanban board from Saved to Offer, with closing and follow-up dates, contacts linked to each job, and a one-click Apply Kit.',
  },
  {
    icon: Bookmark,
    title: 'Bullet Bank & Library',
    children:
      'Keep your proven achievement lines ready to reuse, and borrow from 220+ tested bullets drawn from the role examples.',
  },
  {
    icon: Mail,
    title: 'Cover letters',
    children:
      'Drafted from your resume and the advert in four tones — professional, enthusiastic, concise or formal — then edited in your voice.',
  },
  {
    icon: MessageCircleQuestion,
    title: 'Interview prep',
    children:
      'Likely questions for each tracked job, built from the advert and your own experience, with STAR talking points.',
  },
];

const STEPS: { title: string; children: string }[] = [
  {
    title: 'Build',
    children:
      `Start from a template, import your existing CV (PDF, Word, photo or LinkedIn), or begin from one of ${EXAMPLES.length} complete role examples.`,
  },
  {
    title: 'Check & tailor',
    children:
      'Run Resume check, read the PDF the way screening software does, then tailor a copy for every advert you apply to.',
  },
  {
    title: 'Track to the offer',
    children:
      'Save jobs as you find them, follow up on time, thank interviewers properly, and keep everything in one private place.',
  },
];

const FAQS: { question: string; answer: string }[] = [
  {
    question: 'Is it really free?',
    answer:
      'Yes — builder, all templates, unlimited PDF, Word and text downloads, tracker and contacts. No watermark and no trial that turns into a subscription.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'No. SmartResume works entirely in your browser with no sign-up. Optional cloud sync and AI use accounts and keys you control yourself.',
  },
  {
    question: 'Is my CV private?',
    answer:
      'Your resumes live on your device, imports are read locally, and share links carry the resume inside the link itself — nothing is uploaded to a SmartResume server.',
  },
  {
    question: 'Can I use it on my phone, offline?',
    answer:
      'Yes. Install it as an app and it keeps working without a connection — well suited to expensive or patchy data.',
  },
];

export function LandingPage({ onCreate, onSample }: { onCreate: () => void; onSample: () => void }) {
  const featuredExamples = FEATURED_EXAMPLE_IDS.map((id) => EXAMPLES.find((e) => e.id === id)).filter(Boolean);
  const showcaseTemplates = TEMPLATE_LIST.slice(0, 4);

  return (
    <div className="space-y-12">
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="animate-hero-rise">
            <Badge tone="brand">
              <Sparkles className="size-3.5" aria-hidden /> Free for now · No sign-up · Works offline
            </Badge>
          </div>
          <h1
            className="text-3xl font-bold tracking-tight text-slate-900 animate-hero-rise sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]"
            style={{ animationDelay: '90ms' }}
          >
            A CV that gets read —{' '}
            <span className="text-brand-600">not rejected by software.</span>
          </h1>
          <p
            className="max-w-xl text-base leading-relaxed text-slate-600 animate-hero-rise"
            style={{ animationDelay: '180ms' }}
          >
            SmartResume is a CV maker that builds ATS-friendly resumes with honest checking, tailors a copy for
            every job advert, and tracks your applications to the offer — free for now, private, and saved on your
            own device.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 animate-hero-rise" style={{ animationDelay: '270ms' }}>
            <Button size="lg" onClick={onCreate}>
              <FilePlus2 /> Create a resume — free
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/import">
                <FileUp /> Import my CV
              </Link>
            </Button>
            <button
              type="button"
              onClick={onSample}
              className="text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
            >
              Explore with a sample resume
            </button>
          </div>
          <ul
            className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-slate-600 animate-hero-rise"
            style={{ animationDelay: '360ms' }}
          >
            {['Unlimited PDF · Word · text — no watermark', 'Private by default, on your device', 'No account, no trial trap'].map(
              (line) => (
                <li key={line} className="flex items-center gap-1.5">
                  <Check className="size-4 text-emerald-600" aria-hidden /> {line}
                </li>
              ),
            )}
          </ul>
        </div>
        <div className="relative mx-auto w-full max-w-md animate-hero-rise lg:max-w-none" style={{ animationDelay: '200ms' }}>
          <HeroDemo />
          <p className="mt-3 text-center text-xs text-slate-500">
            Watch the loop: build one of {TEMPLATE_LIST.length} ATS-safe layouts, check what screening software reads,
            then track every application to the offer. Tap a stage to replay it.
          </p>
        </div>
      </section>

      <section aria-labelledby="landing-features">
        <Reveal>
        <SectionHeading id="landing-features" title="Everything between “I need a CV” and “offer letter”" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Card key={feature.title} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <CardBody className="space-y-2">
                <span className="inline-flex rounded-lg bg-brand-50 p-2 text-brand-600">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h3 className="text-sm font-semibold text-slate-900">{feature.title}</h3>
                <p className="text-[13px] leading-relaxed text-slate-600">{feature.children}</p>
              </CardBody>
            </Card>
          ))}
        </div>
        <p className="mt-4 text-sm text-slate-600">
          New to this? The{' '}
          <Link to="/guide" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800">
            user guide
          </Link>{' '}
          walks through every feature step by step.
        </p>
        </Reveal>
      </section>

      <section aria-labelledby="landing-templates">
        <Reveal>
        <SectionHeading id="landing-templates" title="Templates that parse cleanly everywhere" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {showcaseTemplates.map((template) => (
            <Card key={template.id} className="flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <div className="border-b border-slate-100 bg-slate-100 p-4">
                <img
                  src={templateImage(template.id)}
                  alt={`${template.name} template with a sample resume`}
                  loading="lazy"
                  width={300}
                  height={424}
                  className="mx-auto h-auto w-full max-w-64 rounded-sm shadow-card"
                />
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                <h3 className="text-sm font-semibold text-slate-900">{template.name}</h3>
                <p className="text-[13px] text-slate-500">{template.tagline}</p>
                <Link
                  to="/templates"
                  className="mt-auto inline-flex items-center gap-1 pt-2 text-[13px] font-medium text-brand-700 hover:text-brand-800"
                >
                  Use this template <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </Card>
          ))}
        </div>
        </Reveal>
      </section>

      <section aria-labelledby="landing-examples">
        <Reveal>
        <SectionHeading id="landing-examples" title={`${EXAMPLES.length} complete resumes, by role`} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {featuredExamples.map(
            (example) =>
              example && (
                <Card key={example.id} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                  <CardBody className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{example.role} CV</h3>
                      <Badge tone="neutral">{example.category}</Badge>
                    </div>
                    <p className="line-clamp-3 text-[13px] leading-relaxed text-slate-600">{example.summary}</p>
                    <Link
                      to={`/examples/${example.id}`}
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800"
                    >
                      View the full example <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </CardBody>
                </Card>
              ),
          )}
        </div>
        <p className="mt-4 text-sm text-slate-600">
          <Link
            to="/examples"
            className="inline-flex items-center gap-1 font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
          >
            <BookOpenText className="size-4" aria-hidden /> Browse all {EXAMPLES.length} example resumes
          </Link>{' '}
          — every section written out, every bullet ready to adapt to your own facts.
        </p>
        </Reveal>
      </section>

      <section aria-labelledby="landing-steps">
        <Reveal>
        <SectionHeading id="landing-steps" title="How it works" />
        <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full">
                <CardBody className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className="flex size-6 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white"
                    >
                      {index + 1}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                  </div>
                  <p className="text-[13px] leading-relaxed text-slate-600">{step.children}</p>
                </CardBody>
              </Card>
            </li>
          ))}
        </ol>
        </Reveal>
      </section>

      <section aria-labelledby="landing-faq">
        <Reveal>
        <SectionHeading id="landing-faq" title="Straight answers" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FAQS.map((faq) => (
            <Card key={faq.question}>
              <CardBody className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{faq.question}</h3>
                <p className="text-[13px] leading-relaxed text-slate-600">{faq.answer}</p>
              </CardBody>
            </Card>
          ))}
        </div>
        </Reveal>
      </section>

      <section aria-labelledby="landing-start">
        <Reveal>
        <Card className="border-brand-200 bg-brand-50">
          <CardBody className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 id="landing-start" className="text-lg font-semibold text-slate-900">
                Start with a sample — two minutes, no account
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Explore a ready-made resume, or create yours from a template. Everything is saved on this device, so
                you can close the tab and come back.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" onClick={onCreate}>
                <FilePlus2 /> Create a resume
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link to="/examples">
                  <BookOpenText /> See examples
                </Link>
              </Button>
            </div>
          </CardBody>
        </Card>
        </Reveal>
      </section>
    </div>
  );
}

function SectionHeading({ id, title }: { id: string; title: ReactNode }) {
  return (
    <h2 id={id} className="mb-4 text-xl font-semibold tracking-tight text-slate-900">
      {title}
    </h2>
  );
}

/**
 * Fades content up the first time it scrolls into view (IntersectionObserver,
 * once only). Reduced-motion users — and anyone without the observer — see it
 * immediately, so content is never stuck hidden.
 */
function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        'transition-all duration-700 ease-out motion-reduce:transition-none',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0',
        className,
      )}
    >
      {children}
    </div>
  );
}
