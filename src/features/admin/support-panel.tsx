/** Support inbox panel: read messages, mark done, delete. */

import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge, Callout } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { deleteSupportMessage, setSupportDone, type SupportMessage } from '@/lib/support';
import { fmtDateTime } from './admin-shared';
export function SupportPanel({
  messages,
  error,
  onChanged,
}: {
  messages: SupportMessage[] | null;
  error: string | null;
  onChanged: () => void;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleDone = async (message: SupportMessage) => {
    const outcome = await setSupportDone(message.id, !message.done);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  const remove = async (message: SupportMessage) => {
    const outcome = await deleteSupportMessage(message.id);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  if (error) {
    return (
      <p className="mt-3 text-sm text-rose-700">
        Couldn’t load support messages: {error}. Have you run migration 20261231000000_support_messages.sql?
      </p>
    );
  }
  if (messages === null) return <p className="mt-3 text-sm text-muted-foreground">Loading support messages…</p>;
  if (messages.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">No support messages yet — they arrive from the contact form in Settings.</p>;
  }

  const openCount = messages.filter((m) => !m.done).length;
  return (
    <div className="mt-3">
      {feedback && (
        <div className="mb-3">
          <Callout tone="error">{feedback}</Callout>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {openCount} open of {messages.length} message{messages.length === 1 ? '' : 's'}
      </p>
      <ul className="mt-2 divide-y divide-slate-100">
        {messages.map((message) => (
          <li key={message.id} className="flex flex-wrap items-start gap-3 py-3">
            <div className="min-w-48 flex-1">
              <p className="text-sm font-medium">
                {message.name}{' '}
                <a href={`mailto:${message.email}`} className="font-normal text-brand-700 hover:underline">
                  {message.email}
                </a>{' '}
                <span className="font-normal text-muted-foreground">· {fmtDateTime(message.created_at)}</span>
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{message.message}</p>
              {message.done && (
                <p className="mt-1.5">
                  <Badge tone="green">Done</Badge>
                </p>
              )}
            </div>
            <div className="flex gap-1">
              <Button type="button" variant="outline" size="sm" onClick={() => void toggleDone(message)} aria-label={message.done ? 'Reopen message' : 'Mark message done'}>
                <Check className="h-3.5 w-3.5" /> {message.done ? 'Reopen' : 'Mark done'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void remove(message)} aria-label="Delete message">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
