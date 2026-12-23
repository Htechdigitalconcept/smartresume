import { Check, Copy, Mail, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { jobLabel } from '@/lib/applications';
import type { JobPosting, Resume } from '@/lib/model/schema';
import { buildApplicationMessage, mailtoUrl, MESSAGE_LABELS, type MessageKind } from '@/lib/writing/messages';

const KINDS: MessageKind[] = ['follow-up', 'thank-you', 'apply'];

export function MessageDialog({
  job,
  resume,
  initialKind = 'follow-up',
  onClose,
}: {
  job: JobPosting;
  resume?: Resume;
  initialKind?: MessageKind;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<MessageKind>(initialKind);
  const initial = buildApplicationMessage(initialKind, job, resume);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [copied, setCopied] = useState<'none' | 'body' | 'wa'>('none');

  const switchKind = (next: MessageKind) => {
    const draft = buildApplicationMessage(next, job, resume);
    setKind(next);
    setSubject(draft.subject);
    setBody(draft.body);
    setCopied('none');
  };

  const copy = async (text: string, which: 'body' | 'wa') => {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied('none'), 2000);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Message drafts" description={jobLabel(job)}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <Button key={k} size="sm" variant={kind === k ? 'primary' : 'outline'} onClick={() => switchKind(k)}>
              {MESSAGE_LABELS[k]}
            </Button>
          ))}
        </div>

        <Field label="Subject">{(a11y) => <Input {...a11y} value={subject} onChange={(e) => setSubject(e.target.value)} />}</Field>

        <Field label="Message">{(a11y) => <Textarea {...a11y} rows={9} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => void copy(body, 'body')}>
            {copied === 'body' ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied === 'body' ? 'Copied' : 'Copy message'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void copy(`*${subject}*\n\n${body}`, 'wa')}>
            {copied === 'wa' ? <Check className="size-4" /> : <MessageSquare className="size-4" />}
            {copied === 'wa' ? 'Copied' : 'Copy for WhatsApp'}
          </Button>
          <a href={mailtoUrl(subject, body)}>
            <Button size="sm">
              <Mail className="size-4" />
              Open in email app
            </Button>
          </a>
        </div>
      </div>
    </Dialog>
  );
}
