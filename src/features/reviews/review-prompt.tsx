import { Star } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/card';
import { Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { cn } from '@/lib/utils';
import {
  OPEN_REVIEW_PROMPT_EVENT,
  rememberReviewPrompt,
  submitReview,
} from '@/lib/reviews';
import { getSyncState } from '@/lib/sync/controller';

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];

/**
 * Host for the one-time post-download review dialog. Mounted once at the app
 * root; the download toast's "Rate it" action opens it via a window event, so
 * the export flow never needs to know this component exists. Submitting posts
 * to the same public reviews the homepage carousel reads.
 */
export function ReviewPromptHost() {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const openPrompt = () => {
      setRating(0);
      setHoverRating(0);
      setMessage('');
      setFeedback(null);
      setSubmitting(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_REVIEW_PROMPT_EVENT, openPrompt);
    return () => window.removeEventListener(OPEN_REVIEW_PROMPT_EVENT, openPrompt);
  }, []);

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    if (rating < 1) {
      setFeedback('Tap the stars to pick a rating first.');
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const outcome = await submitReview(rating, message);
    setSubmitting(false);
    if (outcome.status !== 'ok') {
      setFeedback(outcome.message);
      return;
    }
    rememberReviewPrompt(getSyncState().email);
    setOpen(false);
    toast.success('Thanks — your review is on the homepage now.');
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Rate SmartResume"
      description="Thanks for downloading — tell other job hunters how it went. Your review shows on the homepage carousel."
    >
      <form onSubmit={(e) => void publish(e)}>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star === 1 ? '' : 's'} — ${RATING_WORDS[star]}`}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                onFocus={() => setHoverRating(star)}
                onBlur={() => setHoverRating(0)}
                onClick={() => setRating(star)}
                className="rounded p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                <Star
                  aria-hidden
                  className={cn(
                    'size-8',
                    star <= (hoverRating || rating) ? 'fill-amber-400 text-amber-500' : 'text-slate-300',
                  )}
                />
              </button>
            ))}
          </div>
          <span className="text-sm font-medium text-slate-600" aria-live="polite">
            {RATING_WORDS[hoverRating || rating]}
          </span>
        </div>

        <div className="mt-4">
          <label htmlFor="review-prompt-message" className="text-sm font-medium text-slate-900">
            Your review
          </label>
          <Textarea
            id="review-prompt-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="What helped you most? Templates, Test Sprint, the tracker…"
            className="mt-1"
          />
          <p className="mt-1 text-right text-xs text-slate-400">{message.length}/1000</p>
        </div>

        {feedback && (
          <div className="mt-3">
            <Callout tone="error">{feedback}</Callout>
          </div>
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Maybe later
          </Button>
          <Button type="submit" disabled={submitting || !message.trim()}>
            {submitting ? 'Posting…' : 'Post my review'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
