/** In-app notices: publish, pause and delete scheduled banner messages. */

import { PauseCircle, PlayCircle, Send, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge, Callout } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form';
import { createNotice, deleteNotice, setNoticeActive, type Notice } from '@/lib/admin/notices';
import { fmtDateTime } from './admin-shared';
type NoticeStatus = { label: string; tone: 'green' | 'brand' | 'neutral' };

const noticeStatus = (notice: Notice, now: Date): NoticeStatus => {
  if (!notice.active) return { label: 'Off', tone: 'neutral' };
  if (now.getTime() < new Date(notice.starts_at).getTime()) return { label: 'Scheduled', tone: 'brand' };
  if (now.getTime() > new Date(notice.ends_at).getTime()) return { label: 'Ended', tone: 'neutral' };
  return { label: 'Showing now', tone: 'green' };
};

export function NoticesPanel({
  generatedAt,
  notices,
  error,
  onChanged,
}: {
  generatedAt: string;
  notices: Notice[] | null;
  error: string | null;
  onChanged: () => void;
}) {
  const [message, setMessage] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const now = new Date(generatedAt);

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    const startsAt = startLocal ? new Date(startLocal).toISOString() : new Date().toISOString();
    const endFallback = new Date();
    endFallback.setDate(endFallback.getDate() + 7);
    const endsAt = endLocal ? new Date(endLocal).toISOString() : endFallback.toISOString();
    const outcome = await createNotice({ message, startsAt, endsAt });
    setBusy(false);
    if (outcome.status === 'ok') {
      setFeedback({ tone: 'success', text: 'Notice published. It will appear in the app during its time window.' });
      setMessage('');
      setStartLocal('');
      setEndLocal('');
      onChanged();
    } else {
      setFeedback({ tone: 'error', text: outcome.message });
    }
  };

  const toggle = async (notice: Notice) => {
    const outcome = await setNoticeActive(notice.id, !notice.active);
    if (outcome.status === 'ok') onChanged();
    else setFeedback({ tone: 'error', text: outcome.message });
  };

  const remove = async (notice: Notice) => {
    const outcome = await deleteNotice(notice.id);
    if (outcome.status === 'ok') onChanged();
    else setFeedback({ tone: 'error', text: outcome.message });
  };

  return (
    <div className="mt-4">
      <form onSubmit={(e) => void publish(e)} className="space-y-3">
        <div>
          <label htmlFor="notice-message" className="text-sm font-medium">Message</label>
          <Textarea
            id="notice-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="e.g. We’ll be offline for maintenance Sunday 2–4am. Your work stays saved on your device."
            className="mt-1"
          />
          <p className="mt-1 text-xs text-muted-foreground">{message.length}/500</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="notice-start" className="text-sm font-medium">Show from</label>
            <Input id="notice-start" type="datetime-local" value={startLocal} onChange={(e) => setStartLocal(e.target.value)} className="mt-1" />
            <p className="mt-1 text-xs text-muted-foreground">Leave empty for right now.</p>
          </div>
          <div>
            <label htmlFor="notice-end" className="text-sm font-medium">Show until</label>
            <Input id="notice-end" type="datetime-local" value={endLocal} onChange={(e) => setEndLocal(e.target.value)} className="mt-1" />
            <p className="mt-1 text-xs text-muted-foreground">Leave empty for 7 days from the start.</p>
          </div>
        </div>
        {feedback && (
          <Callout tone={feedback.tone === 'success' ? 'success' : 'error'}>{feedback.text}</Callout>
        )}
        <Button type="submit" disabled={busy || !message.trim()}>
          <Send className="h-4 w-4" /> {busy ? 'Publishing…' : 'Publish notice'}
        </Button>
      </form>

      <h3 className="mt-6 font-medium">All notices</h3>
      {error ? (
        <p className="mt-2 text-sm text-rose-700">Couldn’t load notices: {error}. Have you run the latest migration?</p>
      ) : notices === null ? (
        <p className="mt-2 text-sm text-muted-foreground">Loading notices…</p>
      ) : notices.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No notices yet. Publish your first one above.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {notices.map((notice) => {
            const status = noticeStatus(notice, now);
            return (
              <li key={notice.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-48 flex-1">
                  <p className="text-sm">{notice.message}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {fmtDateTime(notice.starts_at)} → {fmtDateTime(notice.ends_at)}
                  </p>
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => void toggle(notice)} aria-label={notice.active ? 'Pause notice' : 'Resume notice'}>
                    {notice.active ? <PauseCircle className="h-3.5 w-3.5" /> : <PlayCircle className="h-3.5 w-3.5" />}
                    {notice.active ? 'Pause' : 'Resume'}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void remove(notice)} aria-label="Delete notice">
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
