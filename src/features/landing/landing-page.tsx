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
      'Yes — builder, unlimited PDF, Word and text downloads, tracker and contacts, and premium templates free with a sign-in. No watermark and no trial that turns into a subscription.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Not required, but recommended. Everything works in your browser without one — yet a free account (Google, or email & password) backs up your CVs, letters and tracker, syncs them across phone and laptop, and unlocks premium templates. AI features use keys you control yourself.',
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
  // First four for familiarity, plus four premium designs to show the gold tags.
  const showcaseTemplates = [...TEMPLATE_LIST.slice(0, 4), ...TEMPLATE_LIST.filter((t) => t.premium).slice(0, 4)];
  const marqueeRoles = [...new Set(EXAMPLES.map((e) => e.role))].slice(0, 16);

  return (
    <div className="space-y-14 sm:space-y-20">
      <section className="relative overflow-hidden rounded-[2rem] border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-amber-50 px-5 py-8 shadow-card sm:px-8 sm:py-10 lg:px-10">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-brand-300/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-16 size-72 rounded-full bg-amber-300/30 blur-3xl" />
        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="animate-hero-rise">
            <Badge tone="brand">
              <Sparkles className="size-3.5" aria-hidden /> Free for now · Works offline · Free sign-in syncs devices
            </Badge>
          </div>
          <h1
            className="text-4xl font-extrabold tracking-tight text-slate-900 animate-hero-rise sm:text-5xl lg:text-[3.4rem] lg:leading-[1.05]"
            style={{ animationDelay: '90ms' }}
          >
            A CV that gets read —{' '}
            <span className="bg-gradient-to-r from-brand-600 via-violet-600 to-brand-600 bg-clip-text text-transparent">
              not rejected by software.
            </span>
          </h1>
          <p
            className="max-w-xl text-base leading-relaxed text-slate-600 animate-hero-rise sm:text-lg"
            style={{ animationDelay: '180ms' }}
          >
            SmartResume is a CV maker that builds ATS-friendly resumes with honest checking, tailors a copy for
            every job advert, and tracks your applications to the offer — free for now, private, and saved on your
            own device.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 animate-hero-rise" style={{ animationDelay: '270ms' }}>
            <Button size="lg" className="shadow-lg shadow-brand-600/25" onClick={onCreate}>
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
            {['Unlimited PDF · Word · text — no watermark', 'Private by default, on your device', 'No trial trap — free sign-in syncs devices'].map(
              (line) => (
                <li key={line} className="flex items-center gap-1.5">
                  <Check className="size-4 text-emerald-600" aria-hidden /> {line}
                </li>
              ),
            )}
          </ul>
          <div className="grid grid-cols-4 gap-3 border-t border-brand-100 pt-5 animate-hero-rise" style={{ animationDelay: '450ms' }}>
            {[
              { value: `${TEMPLATE_LIST.length}`, label: 'ATS-safe templates' },
              { value: `${EXAMPLES.length}`, label: 'complete CV examples' },
              { value: '220+', label: 'proven bullets to borrow' },
              { value: '100%', label: 'private, on your device' },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{stat.value}</p>
                <p className="mt-0.5 text-[11px] leading-tight font-medium text-slate-500 sm:text-xs">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="relative isolate mx-auto w-full max-w-md animate-hero-rise lg:max-w-none" style={{ animationDelay: '200ms' }}>
          <div aria-hidden className="absolute -inset-5 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-400/25 via-violet-400/20 to-amber-300/25 blur-2xl" />
          <HeroDemo />
          <p className="mt-3 text-center text-xs text-slate-500">
            Watch the loop: build one of {TEMPLATE_LIST.length} ATS-safe layouts, check what screening software reads,
            then track every application to the offer. Tap a stage to replay it.
          </p>
        </div>
        </div>
      </section>

      <section
        aria-label="CV examples by role"
        className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]"
      >
        <p className="sr-only">Complete CV examples for: {marqueeRoles.join(', ')}</p>
        <div aria-hidden className="flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none">
          {[...marqueeRoles, ...marqueeRoles].map((role, index) => (
            <span
              key={index}
              className="mr-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-slate-600 shadow-card"
            >
              <BriefcaseBusiness className="size-3.5 text-brand-500" aria-hidden /> {role} CV
            </span>
          ))}
        </div>
      </section>

      <section aria-labelledby="landing-features">
        <Reveal>
        <SectionHeading id="landing-features" eyebrow="Why SmartResume" title="Everything between “I need a CV” and “offer letter”" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Card key={feature.title} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <CardBody className="space-y-2">
                <span className="inline-flex rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 p-2.5 text-white shadow-lg shadow-brand-600/25">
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
        <SectionHeading id="landing-templates" eyebrow={`${TEMPLATE_LIST.length} templates · 3 categories`} title="Templates that parse cleanly everywhere" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {showcaseTemplates.map((template) => (
            <Card key={template.id} className="group flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <div className="overflow-hidden border-b border-slate-100 bg-gradient-to-b from-slate-50 to-slate-100 p-4">
                <img
                  src={templateImage(template.id)}
                  alt={`${template.name} template with a sample resume`}
                  loading="lazy"
                  width={300}
                  height={424}
                  className="mx-auto h-auto w-full max-w-64 rounded-sm shadow-card transition duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                <h3 className="text-sm font-semibold text-slate-900">{template.name}</h3>
                <p className="text-[13px] text-slate-500">{template.tagline}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <Badge tone="brand">{template.category}</Badge>
                  {template.premium && (
                    <Badge tone="amber">
                      <Sparkles className="size-3" aria-hidden /> Premium
                    </Badge>
                  )}
                </div>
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
        <SectionHeading id="landing-examples" eyebrow="Learn by example" title={`${EXAMPLES.length} complete resumes, by role`} />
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
        <SectionHeading id="landing-steps" eyebrow="Simple process" title="How it works" />
        <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full transition duration-300 hover:-translate-y-0.5 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <CardBody className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-violet-600 text-sm font-bold text-white shadow-lg shadow-brand-600/25"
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
        <SectionHeading id="landing-faq" eyebrow="FAQ" title="Straight answers" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FAQS.map((faq) => (
            <Card key={faq.question} className="transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0">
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
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-indigo-700 via-brand-700 to-violet-700 shadow-pop">
          <div aria-hidden className="pointer-events-none absolute -top-20 -right-10 size-56 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-8 size-56 rounded-full bg-amber-300/20 blur-2xl" />
          <CardBody className="relative flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 id="landing-start" className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                Start with a sample — two minutes, free to begin
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-brand-100">
                Explore a ready-made resume, or create yours from a template. Everything is saved on this device, so
                you can close the tab and come back.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" className="shadow-lg shadow-black/25" onClick={onCreate}>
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

function SectionHeading({ id, title, eyebrow }: { id: string; title: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6">
      {eyebrow && <p className="mb-1.5 text-xs font-bold tracking-[0.18em] text-brand-600 uppercase">{eyebrow}</p>}
      <h2 id={id} className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
        {title}
      </h2>
    </div>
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
