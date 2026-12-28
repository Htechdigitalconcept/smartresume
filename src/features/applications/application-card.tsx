/** One application in the tracker list: editable fields, stage moves, send/share actions. */

import {
  Calculator,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Mail,
  MessageCircleQuestion,
  Package,
  Target,
  Trash2,
  Wand2,
} from 'lucide-react';
import { memo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, PremiumBadge } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Select } from '@/components/ui/form';
import { useStored } from '@/hooks/use-stored';
import { useDeletionNote } from '@/hooks/use-sync';
import {
  closingSoon,
  contactLabel,
  contactsForJob,
  daysUntil,
  followUpDue,
  formatDay,
  jobLabel,
  localDate,
  moveTo,
  parseSalaryAmount,
  STATUS_LABELS,
} from '@/lib/applications';
import { APPLICATION_STATUSES, type ApplicationStatus, type JobPosting } from '@/lib/model/schema';
import { deleteJob, getVersion, logActivity } from '@/lib/storage/repo';
import { type Contact } from '@/lib/storage/settings';
import { cn, errorMessage, safeWebUrl } from '@/lib/utils';
import { download, resumeExport } from '../export/export-menu';
import { downloadApplyKit } from './apply-kit';
import { MessageDialog } from './message-dialog';
import { TailorBothDialog } from './tailor-both-dialog';
import { TONES, SavedInput, SavedTextarea, type Library } from './tracker-shared';
export const Application = memo(function Application({
  job,
  library,
  startOpen,
  narrow = false,
  run,
  contacts,
  onToggleContact,
}: {
  job: JobPosting;
  library: Library;
  startOpen: boolean;
  /** Board columns are narrow at every viewport: stack the Details fields in one column. */
  narrow?: boolean;
  run: (id: string, change: (job: JobPosting) => JobPosting) => Promise<unknown>;
  contacts: Contact[];
  onToggleContact: (jobId: string, contactId: string) => void;
}) {
  const [open, setOpen] = useState(startOpen);
  const [messaging, setMessaging] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [kitBusy, setKitBusy] = useState(false);
  const confirm = useConfirm();
  const deletionNote = useDeletionNote();
  const version = useStored(['versions'], async () => (job.sentVersionId ? await getVersion(job.sentVersionId) : undefined), [job.sentVersionId]);
  const patch = (values: Partial<JobPosting>) => void run(job.id, (j) => ({ ...j, ...values }));
  const resume = library.resumes.find((r) => r.id === job.resumeId);
  const letter = library.letters.find((l) => l.id === job.letterId);
  const sent = version.data;
  const linked = contactsForJob(job, contacts);
  const offeredAmount = parseSalaryAmount(job.offeredSalary);

  const summary = [
    job.appliedOn && `Applied ${formatDay(job.appliedOn)}`,
    job.followUpOn && `follow up ${formatDay(job.followUpOn)}`,
    job.status !== 'saved' && resume && `sent “${resume.name}”`,
    job.status !== 'saved' && letter && 'with a letter',
    job.offeredSalary && `offered ${job.offeredSalary}`,
    linked.length > 0 && `with ${linked.map((c) => c.name || 'a contact').join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const remove = async () => {
    const description = `The job advert, notes and interview prep are deleted. This cannot be undone.${deletionNote}`;
    if (await confirm({ title: 'Delete this application?', description, confirmLabel: 'Delete', danger: true })) await deleteJob(job.id);
  };

  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-start gap-2">
          <div className="mr-auto min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">{job.title || 'Untitled job'}</h3>
            <p className="truncate text-[13px] text-slate-500">{job.company || 'No company given'}</p>
          </div>
          {closingSoon(job) && (
            <Badge tone="amber">{daysUntil(job.closingOn) === 0 ? 'Closes today' : `Closes in ${daysUntil(job.closingOn)}d`}</Badge>
          )}
          {followUpDue(job) && <Badge tone="amber">Follow up</Badge>}
          <Badge tone={TONES[job.status]}>{STATUS_LABELS[job.status]}</Badge>
        </div>
        {summary && <p className="text-xs text-slate-500">{summary}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={`Stage of ${jobLabel(job)}`}
            className="w-auto"
            value={job.status}
            onChange={(e) => void run(job.id, (j) => moveTo(j, e.target.value as ApplicationStatus, library.resumes, library.letters))}
          >
            {APPLICATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronDown className={open ? '' : '-rotate-90'} /> Details
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMessaging(true)}>
            <Mail /> Draft message
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!library.resumes.length}
            title={library.resumes.length ? 'Reword your CV and draft the cover letter for this job in one go' : 'Add a resume first'}
            onClick={() => setTailoring(true)}
          >
            <Wand2 /> Tailor both <PremiumBadge />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            loading={kitBusy}
            disabled={!resume}
            title={resume ? 'CV + cover letter + checklist as one ZIP' : 'Choose the resume to send first (in Details)'}
            onClick={() => {
              if (!resume) return;
              setKitBusy(true);
              downloadApplyKit(job, resume, letter)
                .then(async (file) => {
                  await logActivity('export', `Downloaded apply kit for ${jobLabel(job)}`, resume.id);
                  toast.success(`Apply kit downloaded: ${file}`);
                })
                .catch((e: unknown) => toast.error(errorMessage(e)))
                .finally(() => setKitBusy(false));
            }}
          >
            <Package /> Apply kit
          </Button>
          {safeWebUrl(job.url) && (
            <Button asChild size="sm" variant="ghost">
              <a href={safeWebUrl(job.url)} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open advert
              </a>
            </Button>
          )}
          {offeredAmount !== null && (
            <Button asChild size="sm" variant="ghost">
              <Link to={`/paye?gross=${offeredAmount}`}>
                <Calculator /> Take-home check
              </Link>
            </Button>
          )}
          {job.status !== 'closed' && (
            <Button asChild size="sm" variant="ghost" className="ml-auto">
              <Link to={`/interview/${job.id}`}>
                <MessageCircleQuestion /> Interview prep
              </Link>
            </Button>
          )}
        </div>

        {tailoring && <TailorBothDialog job={job} resumes={library.resumes} onClose={() => setTailoring(false)} />}

        {messaging && (
          <MessageDialog
            job={job}
            resume={resume}
            initialKind={job.status === 'interview' ? 'thank-you' : job.status === 'saved' ? 'apply' : 'follow-up'}
            onClose={() => setMessaging(false)}
          />
        )}

        {open && (
          <div className={cn('grid grid-cols-1 gap-3 border-t border-slate-100 pt-3', !narrow && 'sm:grid-cols-2')}>
            <Field label="Job title">{(a11y) => <SavedInput {...a11y} value={job.title} commit={(title) => patch({ title })} />}</Field>
            <Field label="Company">{(a11y) => <SavedInput {...a11y} value={job.company} commit={(company) => patch({ company })} />}</Field>
            <Field label="Applied on">{(a11y) => <Input {...a11y} type="date" value={job.appliedOn} onChange={(e) => patch({ appliedOn: e.target.value })} />}</Field>
            <Field label="Follow up on">{(a11y) => <Input {...a11y} type="date" value={job.followUpOn} onChange={(e) => patch({ followUpOn: e.target.value })} />}</Field>
            <Field label="Closing date">{(a11y) => <Input {...a11y} type="date" value={job.closingOn} onChange={(e) => patch({ closingOn: e.target.value })} />}</Field>
            <Field label="Application URL">
              {(a11y) => <SavedInput {...a11y} type="url" value={job.url} commit={(url) => patch({ url })} placeholder="https://…" />}
            </Field>
            <Field label="Advertised pay">
              {(a11y) => <SavedInput {...a11y} value={job.advertisedSalary} commit={(advertisedSalary) => patch({ advertisedSalary })} placeholder="e.g. ₦300k–400k/month" />}
            </Field>
            <Field label="Your expected pay">
              {(a11y) => <SavedInput {...a11y} value={job.expectedSalary} commit={(expectedSalary) => patch({ expectedSalary })} placeholder="e.g. ₦450k/month" />}
            </Field>
            <Field label="Offered pay">
              {(a11y) => <SavedInput {...a11y} value={job.offeredSalary} commit={(offeredSalary) => patch({ offeredSalary })} placeholder="e.g. ₦400k/month" />}
            </Field>
            <Field label="Resume sent">
              {(a11y) => (
                <Select {...a11y} value={resume?.id ?? ''} onChange={(e) => patch({ resumeId: e.target.value })}>
                  <option value="">{job.resumeId && !resume ? 'A resume since deleted' : 'Not recorded'}</option>
                  {library.resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Cover letter sent">
              {(a11y) => (
                <Select {...a11y} value={letter?.id ?? ''} onChange={(e) => patch({ letterId: e.target.value })}>
                  <option value="">None</option>
                  {library.letters.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field
              label="Contacts"
              className={narrow ? undefined : 'sm:col-span-2'}
              hint={contacts.length ? undefined : 'Add people in the Contacts tab first, then link them here.'}
            >
              {(a11y) => (
                <div {...a11y} className="flex flex-wrap gap-1.5">
                  {contacts.map((c) => {
                    const active = job.contactIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleContact(job.id, c.id)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
                        )}
                      >
                        {active && <Check className="size-3.5" aria-hidden />}
                        {contactLabel(c)}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>
            <Field label="Notes" className={narrow ? undefined : 'sm:col-span-2'}>
              {(a11y) => <SavedTextarea {...a11y} rows={3} value={job.notes} commit={(notes) => patch({ notes })} placeholder="e.g. Spoke to Mrs Bello; interview at the Ikeja office" />}
            </Field>
            {sent && (
              <Callout tone="info" className={narrow ? undefined : 'sm:col-span-2'}>
                <p>A copy of the resume was saved on {formatDay(localDate(new Date(sent.createdAt)))}, so you can see what you sent even if you edit it later.</p>
                <Button size="sm" variant="secondary" className="mt-1" onClick={() => void download(resumeExport(sent.data), 'pdf').catch((e: unknown) => toast.error(errorMessage(e)))}>
                  <Download /> Download that copy
                </Button>
              </Callout>
            )}
            <div className={cn('flex flex-wrap gap-2', !narrow && 'sm:col-span-2')}>
              <Button asChild size="sm">
                <Link to={`/match?job=${job.id}${resume ? `&resume=${resume.id}` : ''}`}>
                  <Target /> Job advert and match
                </Link>
              </Button>
              {letter && (
                <Button asChild size="sm" variant="ghost">
                  <Link to={`/letters/${letter.id}`}>Open the letter</Link>
                </Button>
              )}
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => void remove()}>
                <Trash2 /> Delete
              </Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
});
