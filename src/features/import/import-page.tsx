import { BriefcaseBusiness, CheckCircle2, ClipboardPaste, FileUp, ShieldCheck, Upload } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ResumePreview } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, PageHeader, Spinner } from '@/components/ui/card';
import { Field, Select, TextField, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { extractCv, extractPlainText } from '@/lib/import/extract';
import { linkedInToResume, type LinkedInFiles } from '@/lib/import/linkedin';
import { parseResume, type ParseReport } from '@/lib/import/parse';
import type { ExtractedDocument } from '@/lib/import/types';
import type { TemplateId } from '@/lib/model/schema';
import { createAndSaveResume, logActivity, saveVersion } from '@/lib/storage/repo';
import { loadPreferences } from '@/lib/storage/settings';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { designForTemplate, TEMPLATES, TEMPLATE_LIST } from '@/lib/templates/registry';
import { cn, errorMessage } from '@/lib/utils';

interface Parsed {
  report: ParseReport;
  doc: ExtractedDocument;
}

export function ImportPage() {
  useDocumentTitle('Import CV');
  const [parsed, setParsed] = useState<Parsed | null>(null);
  return (
    <>
      <PageHeader title="Import your CV" description="Turn an existing CV into an editable resume. Check the result — no importer is perfect." />
      {parsed ? <Review {...parsed} onReset={() => setParsed(null)} /> : <UploadStep onParsed={setParsed} />}
    </>
  );
}

function UploadStep({ onParsed }: { onParsed: (p: Parsed) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const linkedinInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [pasted, setPasted] = useState('');
  const [progress, setProgress] = useState('');

  const finish = (doc: ExtractedDocument, name: string) => {
    if (!doc.text.trim()) {
      setError(
        doc.format === 'image'
          ? 'No text could be read. Take the photo flat, in good light, with the page filling the frame.'
          : 'No text was found in that file.',
      );
      return;
    }
    onParsed({ doc, report: parseResume(doc, name) });
  };

  const read = async (list: FileList | null | undefined) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    setBusy(true);
    setError('');
    setProgress('Reading your file…');
    try {
      const doc = await extractCv(files, setProgress);
      // Camera file names ("IMG_1234") make poor resume names.
      finish(doc, (doc.format !== 'image' && files[0]!.name.replace(/\.[^.]+$/, '')) || 'Imported resume');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const readLinkedIn = async (list: FileList | null | undefined) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    setBusy(true);
    setError('');
    setProgress('Reading your LinkedIn export…');
    try {
      const csvFiles: LinkedInFiles = new Map();
      const zips = files.filter((f) => /\.zip$/i.test(f.name) || f.type === 'application/zip');
      const csvs = files.filter((f) => /\.csv$/i.test(f.name) || f.type === 'text/csv');
      for (const csv of csvs) csvFiles.set(csv.name, await csv.text());
      for (const zipFile of zips) {
        const { default: JSZip } = await import('jszip');
        const zip = await JSZip.loadAsync(await zipFile.arrayBuffer());
        for (const entry of Object.values(zip.files)) {
          if (entry.dir || !/\.csv$/i.test(entry.name) || entry.name.split('/').length > 3) continue;
          csvFiles.set(entry.name, await entry.async('text'));
        }
      }
      if (!csvFiles.size) throw new Error('No CSV files were found. Upload the ZIP from LinkedIn, or the CSVs inside it.');
      const { report, text } = linkedInToResume(csvFiles);
      if (!report.resume.profile.fullName) throw new Error('That export has no Profile.csv with your name. Request the full archive from LinkedIn and try again.');
      onParsed({ doc: { format: 'zip', lines: [], text, warnings: [] }, report });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      if (linkedinInput.current) linkedinInput.current.value = '';
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void read(event.dataTransfer.files);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors',
            dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-white',
          )}
        >
          <Upload className="mb-3 size-8 text-brand-600" aria-hidden />
          <p className="text-sm font-medium text-slate-900">Drop your CV here</p>
          <p className="mt-1 text-xs text-slate-500">PDF, Word (.docx), text, or photos of a printed CV</p>
          <input ref={input} type="file" accept=".pdf,.docx,.txt,.md,image/*" multiple className="sr-only" id="cv-file" onChange={(e) => void read(e.target.files)} />
          <Button variant="primary" className="mt-4" loading={busy} onClick={() => input.current?.click()}>
            {!busy && <FileUp />} Choose file
          </Button>
        </div>
        {busy && <Spinner label={progress} className="py-2" />}
        {error && <Callout tone="error">{error}</Callout>}
        <p className="flex items-start gap-2 text-xs text-slate-500">
          <ShieldCheck className="size-4 shrink-0 text-emerald-600" aria-hidden />
          Your file is read on this device and is not uploaded anywhere. Reading photos and scans downloads about 7 MB the first time.
        </p>
        <Card>
          <CardHeader title="Import from LinkedIn" icon={BriefcaseBusiness} />
          <CardBody className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5 text-[13px] text-slate-600">
              <li>
                On LinkedIn, go to <span className="font-medium text-slate-800">Settings → Data privacy → Get a copy of your data</span>.
              </li>
              <li>Choose <span className="font-medium text-slate-800">Download the archive the way you want</span> and request it (CSV format).</li>
              <li>When LinkedIn emails the download link, save the ZIP and upload it here.</li>
            </ol>
            <input
              ref={linkedinInput}
              type="file"
              accept=".zip,.csv"
              multiple
              className="sr-only"
              id="linkedin-file"
              onChange={(e) => void readLinkedIn(e.target.files)}
            />
            <Button loading={busy} onClick={() => linkedinInput.current?.click()}>
              <BriefcaseBusiness /> Upload LinkedIn export
            </Button>
            <p className="text-[11px] text-slate-400">The raw CSVs inside the ZIP also work. Everything is parsed on this device.</p>
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Or paste the text" icon={ClipboardPaste} />
        <CardBody className="space-y-3">
          <Textarea aria-label="CV text" rows={10} className="max-h-80" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste your CV text here…" />
          <Button disabled={pasted.trim().length < 40} onClick={() => finish(extractPlainText(pasted), 'Imported resume')}>
            Read pasted text
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}

function Review({ report, doc, onReset }: Parsed & { onReset: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState(report.resume.name);
  const [templateId, setTemplateId] = useState<TemplateId>('modern');
  const premiumGate = usePremiumGate();
  const [busy, setBusy] = useState(false);
  const preview = { ...report.resume, design: designForTemplate(templateId, report.resume.design) };

  const create = async () => {
    setBusy(true);
    try {
      const preferences = await loadPreferences();
      const resume = {
        ...preview,
        name: name.trim() || 'Imported resume',
        design: { ...preview.design, paperSize: preferences.paperSize, dateFormat: preferences.dateFormat },
      };
      const saved = await createAndSaveResume(resume, `Imported “${resume.name}”`);
      await saveVersion(saved, 'imported');
      await logActivity(
        'import',
        doc.format === 'image' ? 'Imported a CV from a picture' : doc.format === 'zip' ? 'Imported from a LinkedIn export' : `Imported a ${doc.format.toUpperCase()} CV`,
        saved.id,
      );
      toast.success('Imported. Check each section.');
      await navigate(`/resumes/${saved.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card>
          <CardHeader title="What we found" icon={CheckCircle2} />
          <CardBody className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {report.detected.map((title, i) => (
                <Badge key={i} tone="green">
                  {title}
                </Badge>
              ))}
              {!report.detected.length && <p className="text-sm text-slate-500">No sections were recognised. You can add them in the editor.</p>}
            </div>
            {report.warnings.length > 0 && (
              <Callout tone="warning" title="Please check">
                <ul className="list-disc space-y-1 pl-4">
                  {report.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </Callout>
            )}
            <TextField label="Resume name" value={name} onValue={setName} />
            <Field label="Template">
              {(a11y) => (
                <Select
                  {...a11y}
                  value={templateId}
                  onChange={(e) => {
                    const next = e.target.value as TemplateId;
                    if (!premiumGate(TEMPLATES[next].premium)) setTemplateId(next);
                  }}
                >
                  {TEMPLATE_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.premium ? ' (Premium)' : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" loading={busy} onClick={() => void create()}>
                Create resume
              </Button>
              <Button onClick={onReset} disabled={busy}>
                Start over
              </Button>
            </div>
          </CardBody>
        </Card>
        <details className="rounded-xl border border-slate-200 bg-white">
          <summary className="px-4 py-3 text-sm font-semibold">Original text (copy anything that was missed)</summary>
          <pre className="max-h-96 overflow-auto border-t border-slate-100 px-4 py-3 text-xs whitespace-pre-wrap text-slate-600">{doc.text}</pre>
        </details>
      </div>
      <div className="min-w-0">
        <ResumePreview resume={preview} />
      </div>
    </div>
  );
}
