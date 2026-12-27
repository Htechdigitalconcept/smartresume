import { Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/form';
import { submitSupportMessage } from '@/lib/support';

/**
 * The in-app contact form (Settings → Privacy & help). Messages land in the
 * owner-only support inbox; name/email prefill from the signed-in account
 * once the session resolves, without overwriting anything typed meanwhile.
 */
export function SupportForm({ defaultName, defaultEmail }: { defaultName: string; defaultEmail: string }) {
  // Typed values win; until typed, the fields mirror the account defaults
  // (which arrive whenever the stored session resolves).
  const [typedName, setTypedName] = useState<string | null>(null);
  const [typedEmail, setTypedEmail] = useState<string | null>(null);
  const name = typedName ?? defaultName;
  const email = typedEmail ?? defaultEmail;
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setFeedback(null);
    const outcome = await submitSupportMessage({ name, email, message });
    setSending(false);
    if (outcome.status !== 'ok') {
      setFeedback({ tone: 'error', text: outcome.message });
      return;
    }
    setMessage('');
    setFeedback({ tone: 'success', text: 'Message sent — thank you. We usually reply within a couple of days.' });
  };

  return (
    <form onSubmit={(e) => void send(e)} className="space-y-3 border-t border-slate-100 pt-4">
      <h3 className="font-medium">Message the owner</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="support-name" className="text-sm font-medium text-slate-900">Your name</label>
          <Input
            id="support-name"
            value={name}
            onChange={(e) => setTypedName(e.target.value)}
            maxLength={80}
            autoComplete="name"
            className="mt-1"
          />
        </div>
        <div>
          <label htmlFor="support-email" className="text-sm font-medium text-slate-900">Email for a reply</label>
          <Input
            id="support-email"
            type="email"
            value={email}
            onChange={(e) => setTypedEmail(e.target.value)}
            maxLength={254}
            autoComplete="email"
            className="mt-1"
          />
        </div>
      </div>
      <div>
        <label htmlFor="support-message" className="text-sm font-medium text-slate-900">Message</label>
        <Textarea
          id="support-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="What happened? Which page were you on? (No need to paste your CV — just describe the problem.)"
          className="mt-1"
        />
        <p className="mt-1 text-right text-xs text-slate-400">{message.length}/2000</p>
      </div>
      {feedback && <Callout tone={feedback.tone}>{feedback.text}</Callout>}
      <Button type="submit" disabled={sending || !name.trim() || !email.trim() || !message.trim()}>
        <Send className="h-4 w-4" /> {sending ? 'Sending…' : 'Send message'}
      </Button>
      <p className="text-xs text-slate-500">
        Only the site owner reads these. Please don’t include passwords or other people’s personal details.
      </p>
    </form>
  );
}
