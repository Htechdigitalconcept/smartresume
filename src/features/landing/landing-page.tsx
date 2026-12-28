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
import { Badge, Card, CardBody, PremiumBadge } from '@/components/ui/card';
import { TEMPLATE_CATEGORIES, TEMPLATE_LIST } from '@/lib/templates/registry';
import { EXAMPLES } from '@/lib/examples/library';
import { templateImage } from '@/lib/templates/images';
import { cn } from '@/lib/utils';
import { HeroDemo } from './hero-demo';
import { ReviewsSection } from './reviews-section';

/**
 * The marketing homepage, shown at `/` to signed-out visitors. Signed-in users get
 * their welcome dashboard instead; signed-out visitors who already have work saved
 * on this device get a "welcome back" strip pointing at their workspace. Visuals
 * are real app assets (template images, real example summaries) plus a live
 * animated demo of the build → check → track loop — no stock photos, no recordings.
 */

const FEATURED_EXAMPLE_IDS = ['accountant', 'software-developer', 'nurse', 'teacher', 'data-analyst', 'sales-executive'];

const FEATURES: { icon: LucideIcon; title: string; children: string }[] = [
  {
    icon: ScanSearch,
    title: 'See your CV through the recruiter’s software',
    children:
      'Before you hit send, preview exactly what Workday, Greenhouse and Lever extract — then fix the blockers first: missing keywords, vague duties, spelling slips and achievements with no numbers.',
  },
  {
    icon: Target,
    title: 'One master CV. The right version for every job.',
    children:
      'Paste an advert and see what it asks for versus what your CV actually proves. Tailor a separate copy for that role while your master stays untouched — and only skills you genuinely have get suggested.',
  },
  {
    icon: BriefcaseBusiness,
    title: 'Every application, exactly where you left it',
    children:
      'Saved, applied, interview, offer — a calm board or list with closing dates, follow-up reminders, linked contacts, the exact files you sent, and a one-click Apply Kit.',
  },
  {
    icon: Bookmark,
    title: 'Your strongest lines, ready to reuse',
    children:
      'Save the bullets that land, borrow from 220+ proven examples, and rewrite them with your own facts. Good wording becomes a reusable asset — not a blank-page struggle every single time.',
  },
  {
    icon: Mail,
    title: 'Cover letters that connect the dots',
    children:
      'Drafted from your resume and the advert in four tones — professional, enthusiastic, concise or formal — then sharpened in your own voice before one ever leaves your drafts.',
  },
  {
    icon: MessageCircleQuestion,
    title: 'Walk in knowing your own story',
    children:
      'Likely questions drawn from the advert, talking points from your experience, and a STAR structure for answers that land on results instead of rambling.',
  },
];

const STEPS: { title: string; children: string }[] = [
  {
    title: 'Build',
    children:
      `Start from a template, import a PDF, Word file, photo or LinkedIn export, or clone the structure of one of ${EXAMPLES.length} complete role examples. Your master CV saves on this device as you write.`,
  },
  {
    title: 'Check & tailor',
    children:
      'Run Resume check and Parse Vision to see what hiring software actually extracts. Then compare the advert, fix the gaps, and send a tailored copy — never a generic blast.',
  },
  {
    title: 'Track to the offer',
    children:
      'Save the advert before it disappears, set the follow-up date the moment you apply, keep contacts attached, and record exactly what you sent. Then prep, follow up, and close the loop.',
  },
];

const FAQS: { question: string; answer: string }[] = [
  {
    question: 'Why not just use ChatGPT or another AI?',
    answer:
      'Use AI to draft — then make it hireable here. Chatbots write text, but they can’t guarantee hiring software can read your file: SmartResume exports parser-safe PDFs and shows you exactly what Workday, Greenhouse and Lever extract before you send. It also carries the whole hunt — one master CV, a tailored copy per advert (suggesting only skills your CV actually proves, never invented ones), application tracking with follow-ups, and interview prep. And it’s private: local-first, works offline, no account needed to start, with watermark-free downloads. Core building and checking are free; an optional Premium plan adds the full template library, Word downloads, hosted AI help on monthly credits and career papers — plainly priced, no surprise trials.',
  },
  {
    question: 'Is it free to start?',
    answer:
      'Yes. Build, check, tailor and track your CV free to start — no account needed, and downloads carry no watermark. The full template library, Word downloads, hosted AI help and full Test Sprint career papers belong to our Premium plan (currently free while Premium launches), while starter templates need no account at all — and free sign-in syncs your work across phone and laptop. If Premium becomes a paid plan, it will say so plainly up front — never a quiet trial conversion.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Not required to start. Your work lives on this device by default. Create a free account (Google, or email & password) to back up and sync across phone and laptop — and unlock Premium templates, Word downloads, hosted AI help and Test Sprint career papers. Optional AI help is clearly labelled before anything is sent.',
  },
  {
    question: 'Is my CV private?',
    answer:
      'Local-first by design: imports are read on your device, and with no account nothing leaves it. If you sign in, a synced copy is stored in your account’s private database so your other devices can reach it. Share links carry the resume inside the link itself.',
  },
  {
    question: 'Can I use it on my phone, offline?',
    answer:
      'Yes. Install it as an app and keep working through patchy data — or no data at all. When you reconnect and are signed in, everything syncs.',
  },
];

export function LandingPage({
  onCreate,
  onSample,
  returning = 0,
}: {
  onCreate: () => void;
  onSample: () => void;
  /** Resumes already saved on this device (signed-out returning visitor). */
  returning?: number;
}) {
  const featuredExamples = FEATURED_EXAMPLE_IDS.map((id) => EXAMPLES.find((e) => e.id === id)).filter(Boolean);
  // Eight familiar designs up front — the gold sparkle pill marks the Premium ones; starters are free for everyone.
  const showcaseTemplates = TEMPLATE_LIST.slice(0, 8);
  const marqueeRoles = [...new Set(EXAMPLES.map((e) => e.role))].slice(0, 16);

  return (
    <div className="space-y-14 sm:space-y-20">
      {returning > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-slate-700">
          <p className="min-w-0 grow basis-56">
            <span className="font-semibold text-slate-900">Welcome back.</span> Your work is saved on this device — jump straight
            back in.
          </p>
          <Button asChild size="sm" variant="primary">
            <Link to="/dashboard">
              Open your workspace <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
      <section className="relative overflow-hidden rounded-[2rem] border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-amber-50 px-5 py-8 shadow-card sm:px-8 sm:py-10 lg:px-10">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-brand-300/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-16 size-72 rounded-full bg-amber-300/30 blur-3xl" />
        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="animate-hero-rise">
            <Badge tone="brand">
              <Sparkles className="size-3.5" aria-hidden /> Free CV maker · Private by default · Works offline
            </Badge>
          </div>
          <h1
            className="text-4xl font-extrabold tracking-tight text-slate-900 animate-hero-rise sm:text-5xl lg:text-[3.4rem] lg:leading-[1.05]"
            style={{ animationDelay: '90ms' }}
          >
            Get past the software.{' '}
            <span className="bg-gradient-to-r from-brand-600 via-violet-600 to-brand-600 bg-clip-text text-transparent">
              Get in front of a human.
            </span>
          </h1>
          <p
            className="max-w-xl text-base leading-relaxed text-slate-600 animate-hero-rise sm:text-lg"
            style={{ animationDelay: '180ms' }}
          >
            SmartResume is a free CV maker and job-search workspace for people tired of applying into silence.
            Build one strong master CV, check exactly how hiring systems read it, tailor a copy for every advert,
            and carry each application calmly to interview and offer — private on your device, with optional sync
            when you sign in.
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
            {['PDF & text downloads — no watermark', 'See your CV as Workday, Greenhouse & Lever see it', 'No trial trap — free sign-in syncs phone & laptop'].map(
              (line) => (
                <li key={line} className="flex items-center gap-1.5">
                  <Check className="size-4 text-emerald-600" aria-hidden /> {line}
                </li>
              ),
            )}
          </ul>
          <div className="grid grid-cols-2 gap-3 min-[375px]:grid-cols-4 border-t border-brand-100 pt-5 animate-hero-rise lg:grid-cols-2 xl:grid-cols-4" style={{ animationDelay: '450ms' }}>
            {[
              { value: `${TEMPLATE_LIST.length}`, label: 'ATS-safe templates' },
              { value: `${EXAMPLES.length}`, label: 'complete CV examples' },
              { value: '220+', label: 'proven bullets to borrow' },
              { value: '0', label: 'watermarks. Ever.' },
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
            Watch the loop: build your master CV, check how software parses it, tailor it to the advert, then
            track the application to offer. Tap a stage to replay it.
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
        <SectionHeading id="landing-features" eyebrow="More than a builder" title="Everything after “I need a job” — in one calm workspace" />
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
          walks through every feature in ten minutes, no fluff.
        </p>
        </Reveal>
      </section>

      <section aria-labelledby="landing-templates">
        <Reveal>
        <SectionHeading id="landing-templates" eyebrow={`${TEMPLATE_LIST.length} templates · ${TEMPLATE_CATEGORIES.length} categories · ATS-safe`} title="Beautiful to humans. Plain to parsers." />
        <p className="mb-6 max-w-2xl text-sm leading-relaxed text-slate-600">
          Single-column layouts, standard headings and honest hierarchy — switch designs without scrambling your content or breaking how software reads it.
          Twelve starter designs are free for everyone, no sign-in needed; the full library is a Premium perk (gold sparkle badge),
          currently free with a free sign-in.
        </p>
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
                    <PremiumBadge />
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
        <SectionHeading id="landing-examples" eyebrow="Learn by example" title={`${EXAMPLES.length} complete resumes. Zero blank-page panic.`} />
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
          — steal the structure, never the story: borrow the pattern, then rebuild it with your own facts, numbers and achievements.
        </p>
        </Reveal>
      </section>

      <section aria-labelledby="landing-steps">
        <Reveal>
        <SectionHeading id="landing-steps" eyebrow="How it works" title="From first draft to final follow-up in three moves" />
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
        <SectionHeading id="landing-faq" eyebrow="FAQ" title="Straight answers. No fine print." />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FAQS.map((faq, index) => (
            <Card key={faq.question} className={cn('transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0', index === 0 && 'sm:col-span-2')}>
              <CardBody className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{faq.question}</h3>
                <p className="text-[13px] leading-relaxed text-slate-600">{faq.answer}</p>
              </CardBody>
            </Card>
          ))}
        </div>
        </Reveal>
      </section>

      <Reveal>
        <ReviewsSection />
      </Reveal>

      <section aria-labelledby="landing-start">
        <Reveal>
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-indigo-700 via-brand-700 to-violet-700 shadow-pop">
          <div aria-hidden className="pointer-events-none absolute -top-20 -right-10 size-56 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-8 size-56 rounded-full bg-amber-300/20 blur-2xl" />
          <CardBody className="relative flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 id="landing-start" className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                Your next application deserves better than “same CV, hope.”
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-brand-100">
                Build your master CV once — then tailor it, check it and follow it through. Start from a sample in
                two minutes, or bring the CV you already have.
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
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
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
