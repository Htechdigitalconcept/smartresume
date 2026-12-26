import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, Eye, FileSearch, Globe, PencilLine, ScanSearch, ShieldAlert, ShieldCheck, SpellCheck2, Target, Wrench, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { computeLayout } from '@/components/resume/use-layout';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, EmptyState, Meter, PageHeader, ScoreRing, Spinner } from '@/components/ui/card';
import { Select } from '@/components/ui/form';
import { Tabs, TabPanel } from '@/components/ui/overlay';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { analyzeResume, type Analysis, type Check, type LayoutInfo } from '@/lib/ats/analyze';
import { simulateParsing, type AtsSimulation } from '@/lib/ats/parse-sim';
import { analyzeStuffing } from '@/lib/ats/stuffing';
import type { Readback } from '@/lib/ats/verify';
import { allSkills } from '@/lib/model/query';
import { TARGET_COUNTRIES, type Resume, type TargetCountry } from '@/lib/model/schema';
import { getResume, logActivity, saveResume, saveVersion } from '@/lib/storage/repo';
import { loadPreferences } from '@/lib/storage/settings';
import { buildDocument } from '@/lib/templates/document';
import { COUNTRY_GUIDANCE, COUNTRY_LABELS, countryFlags, type CountryFlagLevel } from '@/lib/target/country';
import { grammarIssues, textFields } from '@/lib/writing/review';
import { checkSpelling, wordsToCheck, type Misspelling } from '@/lib/writing/spelling';
import { errorMessage, plural } from '@/lib/utils';
import { DiffText } from '../ai/diff-text';
import { AiProofreading, type AiProofState } from './ai-proofreading';

type Tab = 'checks' | 'proofread' | 'readback' | 'ats';

export function CheckPage() {
  const { id = '' } = useParams();
  const stored = useStored(['resumes'], () => getResume(id), [id]);
  const resume = stored.data;
  useDocumentTitle(resume ? `Check ${resume.name}` : 'Resume check');

  if (stored.loading) return <Spinner />;
  if (!resume) {
    return (
      <EmptyState icon={ScanSearch} title="Resume not found" action={<Button asChild><Link to="/dashboard">Back to your resumes</Link></Button>}>
        {stored.error?.message}
      </EmptyState>
    );
  }
  return <CheckResults key={id} resume={resume} />;
}

function useLayoutInfo(resume: Resume): LayoutInfo | undefined {
  const [info, setInfo] = useState<LayoutInfo>();
  useEffect(() => {
    let active = true;
    computeLayout(buildDocument(resume), resume.design).then(
      (layout) => active && setInfo({ pages: layout.pages.length, missingGlyphs: layout.missingGlyphs }),
      () => active && setInfo(undefined),
    );
    return () => {
      active = false;
    };
  }, [resume]);
  return info;
}

function CheckResults({ resume }: { resume: Resume }) {
  const [tab, setTab] = useState<Tab>('checks');
  // Kept here so switching tabs doesn't throw away an AI check.
  const [aiProof, setAiProof] = useState<AiProofState>({ status: 'idle' });
  const layout = useLayoutInfo(resume);
  const analysis = useMemo(() => analyzeResume(resume, layout), [resume, layout]);
  const grammar = useMemo(() => grammarIssues(resume), [resume]);
  const logged = useRef(false);

  useEffect(() => {
    if (logged.current || !layout) return;
    logged.current = true;
    void logActivity('ats', `Checked “${resume.name}”: ${analysis.score}/100`, resume.id);
  }, [layout, analysis.score, resume]);

  return (
    <>
      <Button asChild variant="link" size="inline" className="mb-3">
        <Link to={`/resumes/${resume.id}`}>
          <ArrowLeft /> Back to editor
        </Link>
      </Button>
      <PageHeader
        title="Resume check"
        description={`“${resume.name}” — how clearly it reads to applicant tracking systems and recruiters.`}
        actions={
          <Button asChild variant="primary">
            <Link to={`/match?resume=${resume.id}`}>
              <Target /> Compare with a job
            </Link>
          </Button>
        }
      />

      <Card className="mb-4">
        <CardBody className="flex flex-col items-center gap-5 sm:flex-row">
          <ScoreRing score={analysis.score} size={112} label="Resume health score" />
          <div className="grid grid-cols-1 w-full flex-1 gap-3 sm:grid-cols-2">
            {analysis.categories.map((category) => (
              <div key={category.id}>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span className="text-slate-700">{category.label}</span>
                  <span className="text-slate-500 tabular-nums">{category.score}</span>
                </div>
                <Meter value={category.score} label={category.label} />
              </div>
            ))}
            <p className="text-xs text-slate-500 sm:col-span-2">
              {plural(analysis.stats.words, 'word')} · {plural(analysis.stats.bullets, 'achievement bullet')}
              {layout && ` · ${plural(layout.pages, 'page')}`}
            </p>
          </div>
        </CardBody>
      </Card>
      <p className="mb-4 text-xs text-slate-500">
        The score is a guide based on common best practice. No tool can guarantee how a particular employer’s software will rank you.
      </p>

      <CountryCard
        resume={resume}
        onCountryChange={(country) =>
          saveResume({ ...resume, target: { ...resume.target, country } }).catch((e: unknown) => toast.error(errorMessage(e)))
        }
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'checks', label: <>Checklist</> },
          { value: 'proofread', label: <>Proofreading {grammar.length > 0 && <Badge tone="amber">{grammar.length}</Badge>}</> },
          { value: 'readback', label: <>PDF read-back</> },
          { value: 'ats', label: <>ATS view</> },
        ]}
      >
        <TabPanel value="checks">
          <Checklist analysis={analysis} resume={resume} />
        </TabPanel>
        <TabPanel value="proofread">
          <Proofreading resume={resume} aiProof={aiProof} onAiProof={setAiProof} />
        </TabPanel>
        <TabPanel value="readback">
          <ReadbackTest resume={resume} />
        </TabPanel>
        <TabPanel value="ats">
          <ParseVision resume={resume} />
        </TabPanel>
      </Tabs>
    </>
  );
}

const FLAG_ICON: Record<CountryFlagLevel, ReactNode> = {
  remove: <XCircle className="mt-0.5 size-4.5 shrink-0 text-rose-500" aria-label="Remove" />,
  add: <AlertTriangle className="mt-0.5 size-4.5 shrink-0 text-amber-500" aria-label="Add" />,
  fix: <Wrench className="mt-0.5 size-4.5 shrink-0 text-amber-500" aria-label="Fix" />,
};

/** "Japa mode": how this CV fits the conventions of its target country. */
export function CountryCard({ resume, onCountryChange }: { resume: Resume; onCountryChange: (country: TargetCountry) => void }) {
  const guidance = COUNTRY_GUIDANCE[resume.target.country];
  const flags = countryFlags(resume);
  return (
    <Card className="mb-4">
      {/* Stacked on phones: the country picker gets its own full-width row instead of crushing the title. */}
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          <Globe className="mt-0.5 size-4.5 shrink-0 text-brand-600" aria-hidden />
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">Japa mode — market fit</h2>
            <p className="mt-0.5 text-[13px] text-slate-500">{`Aimed at ${guidance.name}. ${guidance.length}`}</p>
          </div>
        </div>
        <Select
          aria-label="Target country"
          className="w-full shrink-0 sm:w-auto"
          value={resume.target.country}
          onChange={(e) => onCountryChange(e.target.value as TargetCountry)}
        >
          {TARGET_COUNTRIES.map((country) => (
            <option key={country} value={country}>
              {COUNTRY_LABELS[country]}
            </option>
          ))}
        </Select>
      </div>
      <CardBody className="space-y-3">
        {flags.length ? (
          <ul className="space-y-2">
            {flags.map((flag, index) => (
              <li key={index} className="flex items-start gap-2 text-sm text-slate-700">
                {FLAG_ICON[flag.level]}
                <span>{flag.message}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Callout tone="success" title="Fits this market">
            Nothing in this CV contradicts {guidance.name} conventions.
          </Callout>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Leave out</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] text-slate-600">
              {guidance.remove.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Keep in</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] text-slate-600">
              {guidance.keep.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-xs text-slate-500">{guidance.note}</p>
      </CardBody>
    </Card>
  );
}

const statusIcon = {
  fail: <XCircle className="mt-0.5 size-4.5 shrink-0 text-rose-500" aria-label="Problem" />,
  warn: <AlertTriangle className="mt-0.5 size-4.5 shrink-0 text-amber-500" aria-label="Could be better" />,
  pass: <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-500" aria-label="Good" />,
};

function CheckRow({ check, resume }: { check: Check; resume: Resume }) {
  const href =
    check.status === 'pass' || !check.target
      ? null
      : check.target === 'design'
        ? `/resumes/${resume.id}?tab=design`
        : `/resumes/${resume.id}?focus=${check.target}`;
  return (
    <li className="flex items-start gap-3 py-3">
      {statusIcon[check.status]}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-800">{check.title}</p>
        {check.detail && <p className="mt-0.5 text-[13px] text-slate-500">{check.detail}</p>}
        {check.status !== 'pass' && check.examples?.length ? (
          <ul className="mt-1.5 space-y-1">
            {check.examples.map((e, i) => (
              <li key={i} className="truncate rounded bg-slate-50 px-2 py-1 text-xs text-slate-600">
                {e}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {href && (
        <Button asChild size="sm" variant="ghost">
          <Link to={href}>
            <PencilLine /> Fix
          </Link>
        </Button>
      )}
    </li>
  );
}

function StuffingGuard({ resume }: { resume: Resume }) {
  const report = useMemo(() => analyzeStuffing(resume), [resume]);
  const tone = report.risk === 'low' ? 'green' : report.risk === 'moderate' ? 'amber' : 'red';
  return (
    <Card>
      <CardHeader
        icon={report.risk === 'low' ? ShieldCheck : ShieldAlert}
        title="Keyword stuffing guard"
        description="Modern screening software penalises repetition, keyword walls and skills with no proof behind them. The winning pattern: one mention in your skills list, one as evidence in a bullet."
        action={<Badge tone={tone}>{report.risk === 'low' ? 'Low risk' : `${report.risk} risk`}</Badge>}
      />
      <CardBody>
        {report.issues.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden /> Your keywords are used naturally — no repetition, walls or padding detected.
          </p>
        ) : (
          <ul className="space-y-3">
            {report.issues.map((issue) => (
              <li key={issue.id} className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-hidden /> {issue.title}
                </p>
                <p className="mt-1 text-[13px] text-slate-500">{issue.detail}</p>
                {issue.examples.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {issue.examples.map((e, i) => (
                      <span key={i} className="max-w-full truncate rounded bg-slate-50 px-2 py-1 text-xs text-slate-600">{e}</span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function Checklist({ analysis, resume }: { analysis: Analysis; resume: Resume }) {
  const [showPassed, setShowPassed] = useState(false);
  const order = { fail: 0, warn: 1, pass: 2 };
  const sorted = [...analysis.checks].sort((a, b) => order[a.status] - order[b.status] || b.weight - a.weight);
  const problems = sorted.filter((c) => c.status !== 'pass');
  const passed = sorted.filter((c) => c.status === 'pass');
  return (
    <div className="space-y-4">
      <StuffingGuard resume={resume} />
      {problems.length ? (
        <Card>
          <CardHeader title={`${plural(problems.length, 'thing')} to improve`} description="Most important first." />
          <ul className="divide-y divide-slate-100 px-4 sm:px-5">
            {problems.map((c) => (
              <CheckRow key={c.id} check={c} resume={resume} />
            ))}
          </ul>
        </Card>
      ) : (
        <Callout tone="success" title="Everything checked looks good">
          Now tailor it to each job with “Compare with a job”.
        </Callout>
      )}
      <Card>
        <button type="button" className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold sm:px-5" aria-expanded={showPassed} onClick={() => setShowPassed(!showPassed)}>
          {plural(passed.length, 'check')} passed
          <ChevronDown className={showPassed ? 'size-4' : 'size-4 -rotate-90'} aria-hidden />
        </button>
        {showPassed && (
          <ul className="divide-y divide-slate-100 border-t border-slate-100 px-4 sm:px-5">
            {passed.map((c) => (
              <CheckRow key={c.id} check={c} resume={resume} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Proofreading({ resume, aiProof, onAiProof }: { resume: Resume; aiProof: AiProofState; onAiProof: (next: AiProofState) => void }) {
  const preferences = useStored(['settings'], loadPreferences);
  const lang = preferences.data?.spelling;
  const fields = useMemo(() => textFields(resume), [resume]);
  const issues = useMemo(() => grammarIssues(resume), [resume]);
  const words = useMemo(() => wordsToCheck(fields.map((f) => f.text), allSkills(resume)), [fields, resume]);
  const wordsKey = words.join(' ');
  const [spelling, setSpelling] = useState<{ key: string; results?: Misspelling[]; error?: string }>({ key: '' });
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const versioned = useRef(false);
  const key = `${lang}:${wordsKey}`;

  useEffect(() => {
    if (!lang) return;
    const controller = new AbortController();
    checkSpelling(wordsKey ? wordsKey.split(' ') : [], lang, controller.signal).then(
      (results) => setSpelling({ key, results }),
      (error: unknown) => setSpelling({ key, error: errorMessage(error) }),
    );
    return () => controller.abort();
  }, [wordsKey, lang, key]);

  const [applying, setApplying] = useState(false);
  const [fixed, setFixed] = useState<Set<string>>(new Set());
  const resumeRef = useRef(resume);
  useEffect(() => {
    resumeRef.current = resume;
  }, [resume]);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  // Applies a proofreading fix. Fixes are serialized through a chain (each
  // builds on the last saved text, so rapid clicks can't overwrite each
  // other). The safety snapshot is best-effort: it must never block the fix
  // itself, and failures are reported, never silent.
  const change = (recipe: (draft: Resume) => void): Promise<boolean> => {
    setApplying(true);
    const run = async (): Promise<boolean> => {
      try {
        const current = resumeRef.current;
        if (!versioned.current) {
          versioned.current = true;
          try {
            await saveVersion(current, 'manual', 'Before proofreading fixes');
          } catch {
            // no snapshot this time — applying the fix still matters more
          }
        }
        const next = structuredClone(current);
        recipe(next);
        resumeRef.current = await saveResume(next);
        return true;
      } catch (error) {
        toast.error(`Could not apply the fix: ${errorMessage(error)}`);
        return false;
      }
    };
    const result = chain.current.then(run, run);
    chain.current = result;
    void result.then(() => {
      if (chain.current === result) setApplying(false);
    });
    return result;
  };

  const fixWord = (word: string, replacement: string) => {
    // Hide the row instantly (like Ignore); it comes back if saving fails, or
    // if nothing actually matched — never claim a replacement that didn't happen.
    const lower = word.toLowerCase();
    setFixed((prev) => new Set(prev).add(lower));
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu');
    const matchCase = (found: string) => (/^\p{Lu}/u.test(found) ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement);
    let changed = false;
    void change((draft) => {
      for (const field of textFields(draft)) {
        const fixedText = field.text.replace(pattern, matchCase);
        pattern.lastIndex = 0;
        if (fixedText !== field.text) {
          changed = true;
          field.apply(draft, fixedText);
        }
      }
    }).then((ok) => {
      if (ok && changed) {
        toast.success(`Replaced “${word}”`);
        return;
      }
      setFixed((prev) => {
        const next = new Set(prev);
        next.delete(lower);
        return next;
      });
      if (ok) toast.error(`Couldn’t find “${word}” in your text — it may have already changed.`);
    });
  };

  // Words that a grammar fix above already corrects are not listed a second time.
  const corrected = fields.map((f) => issues.find((i) => i.field.key === f.key)?.corrected ?? f.text);
  const remaining = new Set(wordsToCheck(corrected, allSkills(resume)).map((w) => w.toLowerCase()));
  const misspelled =
    spelling.results?.filter((m) => !ignored.has(m.word) && !fixed.has(m.word.toLowerCase()) && remaining.has(m.word.toLowerCase())) ?? [];
  const checkingSpelling = spelling.key !== key;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Grammar and punctuation"
          description="Built-in rules; they catch common slips, not every error."
          action={
            issues.length > 1 && (
              <Button
                size="sm"
                variant="secondary"
                loading={applying}
                onClick={() =>
                  void change((d) => issues.forEach((i) => i.field.apply(d, i.corrected))).then((ok) => ok && toast.success('All fixes applied'))
                }
              >
                Fix all
              </Button>
            )
          }
        />
        <CardBody>
          {issues.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" aria-hidden /> No common grammar or punctuation problems found.
            </p>
          ) : (
            <ul className="space-y-3">
              {issues.map((issue) => (
                <li key={issue.field.key} className="rounded-lg border border-slate-200 p-3">
                  <p className="mb-1 text-xs font-medium text-slate-500">
                    {issue.field.where} · {issue.reasons.join(', ')}
                  </p>
                  <DiffText before={issue.field.text} after={issue.corrected} />
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2"
                    loading={applying}
                    onClick={() => void change((d) => issue.field.apply(d, issue.corrected)).then((ok) => ok && toast.success('Fix applied'))}
                  >
                    Apply fix
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          icon={SpellCheck2}
          title="Spelling"
          description={`${lang === 'en-US' ? 'American' : 'British'} English dictionary (change in Settings). Names, acronyms and tools are skipped.`}
        />
        <CardBody>
          {checkingSpelling ? (
            <Spinner label="Checking spelling…" className="py-4" />
          ) : spelling.error ? (
            <Callout tone="warning">{spelling.error}</Callout>
          ) : misspelled.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" aria-hidden /> No spelling mistakes found.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {misspelled.map((m) => (
                <li key={m.word} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="mr-auto text-sm font-medium text-rose-700">{m.word}</span>
                  {m.suggestions.map((s) => (
                    <Button key={s} size="sm" variant="outline" onClick={() => fixWord(m.word, s)}>
                      {s}
                    </Button>
                  ))}
                  <Button size="sm" variant="ghost" onClick={() => setIgnored(new Set([...ignored, m.word]))}>
                    Ignore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <AiProofreading fields={fields} state={aiProof} onState={onAiProof} change={change} />
    </div>
  );
}

function ParseVision({ resume }: { resume: Resume }) {
  const simulations = useMemo(() => simulateParsing(resume), [resume]);
  return (
    <div className="space-y-4">
      <Callout tone="info" title="A simulation, labelled honestly">
        Each card estimates what one system would extract from this resume, based on its known strictness about headings, symbols and
        dates. Our single-column templates with standard headings parse cleanly everywhere — run the PDF read-back tab for the exact
        text your file contains.
      </Callout>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {simulations.map((sim) => (
          <AtsCard key={sim.id} sim={sim} />
        ))}
      </div>
    </div>
  );
}

function AtsCard({ sim }: { sim: AtsSimulation }) {
  const fields: [string, string][] = [
    ['Name', sim.contact.name],
    ['Email', sim.contact.email],
    ['Phone', sim.contact.phone],
    ['Headline', sim.contact.headline],
    ['Location', sim.contact.location],
  ];
  return (
    <Card>
      <CardHeader
        icon={Eye}
        title={sim.label}
        description={`${sim.experienceCount} experience ${sim.experienceCount === 1 ? 'entry' : 'entries'} · ${sim.skillsCount} skills extracted`}
        action={<ScoreRing score={sim.score} size={64} label={`${sim.label} extraction score`} />}
      />
      <CardBody className="space-y-3">
        <dl className="divide-y divide-slate-100 rounded-lg border border-slate-100">
          {fields.map(([label, value]) => (
            <div key={label} className="flex items-center gap-2 px-3 py-1.5 text-[13px]">
              {value ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-label={`Found ${label}`} />
              ) : (
                <XCircle className="size-4 shrink-0 text-rose-400" aria-label={`Missing ${label}`} />
              )}
              <dt className="w-20 shrink-0 text-slate-500">{label}</dt>
              <dd className="min-w-0 flex-1 truncate text-slate-800">{value || 'Not found'}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-1.5">
          {sim.sections.map((section, i) => (
            <Badge key={i} tone={section.recognised ? 'green' : 'amber'} title={section.recognised ? undefined : 'Not recognised — lands in “Other”'}>
              {section.title}
              {section.itemCount > 0 && ` (${section.itemCount})`}
              {!section.recognised && ' → Other'}
            </Badge>
          ))}
          {!sim.sections.length && <span className="text-[13px] text-slate-500">No visible sections.</span>}
        </div>
        {sim.warnings.length > 0 ? (
          <ul className="space-y-1.5">
            {sim.warnings.map((warning, i) => (
              <li key={i} className="flex gap-2 text-[13px] text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden /> {warning}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden /> Everything extracted cleanly.
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function ReadbackTest({ resume }: { resume: Resume }) {
  const [state, setState] = useState<{ result?: Readback; error?: string; running: boolean }>({ running: false });

  const run = async () => {
    setState({ running: true });
    try {
      const { verifyPdf } = await import('@/lib/ats/verify');
      setState({ result: await verifyPdf(resume), running: false });
    } catch (error) {
      setState({ error: errorMessage(error), running: false });
    }
  };

  const result = state.result;
  const missing = result?.items.filter((i) => !i.found) ?? [];
  return (
    <Card>
      <CardHeader
        icon={FileSearch}
        title="Does your PDF read correctly?"
        description="Creates your PDF, extracts its text the way screening software does, and checks that your content was recovered."
      />
      <CardBody className="space-y-4">
        <Button variant="primary" loading={state.running} onClick={() => void run()}>
          {result ? 'Run again' : 'Run the test'}
        </Button>
        {state.error && <Callout tone="error">{state.error}</Callout>}
        {result && (
          <>
            {missing.length === 0 ? (
              <Callout tone="success" title={`All ${result.items.length} pieces of information were recovered`}>
                {result.sections.length ? `Sections recognised: ${result.sections.join(', ')}.` : 'No sections were recognised — add headings such as Experience and Education.'}
              </Callout>
            ) : (
              <Callout tone="warning" title={`${result.found} of ${result.items.length} recovered`}>
                Not found: {missing.slice(0, 8).map((m) => `${m.label} “${m.value.slice(0, 40)}”`).join('; ')}
              </Callout>
            )}
            {result.structured ? (
              <p className="flex items-center gap-2 text-[13px] text-emerald-700">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                Structured data embedded — “{result.structured.name}”, {result.structured.sections} sections, {result.structured.entries} entries and{' '}
                {result.structured.bullets} bullets travel inside the PDF as machine-readable data, so supporting tools can read every field exactly.
              </p>
            ) : (
              <p className="flex items-center gap-2 text-[13px] text-amber-800">
                <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-hidden />
                No structured data was found inside this PDF. Export it again from SmartResume to embed it.
              </p>
            )}
            <details className="rounded-lg border border-slate-200">
              <summary className="px-3 py-2 text-sm font-medium">Show the extracted text</summary>
              <pre className="max-h-96 overflow-auto border-t border-slate-200 p-3 text-xs whitespace-pre-wrap text-slate-600">{result.text}</pre>
            </details>
          </>
        )}
      </CardBody>
    </Card>
  );
}
