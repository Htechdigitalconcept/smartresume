import { ChevronLeft, ChevronRight, PenLine, Star } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/card';
import { Textarea } from '@/components/ui/form';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { useSync } from '@/hooks/use-sync';
import { cn } from '@/lib/utils';
import {
  fetchMyReview,
  fetchReviews,
  fetchReviewSummary,
  submitReview,
  type Review,
  type ReviewSummary,
} from '@/lib/reviews';
import { Reveal } from './landing-page';

const AUTOPLAY_MS = 5000;

function Stars({ value, size = 'size-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden
          className={cn(size, star <= value ? 'fill-amber-400 text-amber-500' : 'text-slate-300')}
        />
      ))}
    </span>
  );
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];

/**
 * Homepage reviews: an auto-sliding carousel of signed-in users' reviews,
 * plus the form for signed-in users to write (or update) their own.
 * Renders nothing until reviews exist or the visitor can write one.
 */
export function ReviewsSection() {
  const { email, enabled } = useSync();
  const auth = useAuthDialog();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [ownReview, setOwnReview] = useState<Review | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchReviews(), fetchReviewSummary()]).then(([list, totals]) => {
      if (cancelled) return;
      setReviews(list);
      setSummary(totals);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    void fetchMyReview().then((mine) => {
      if (cancelled || !mine) return;
      setOwnReview(mine);
      setRating(mine.rating);
      setMessage(mine.message);
    });
    return () => {
      cancelled = true;
    };
  }, [email]);

  const count = reviews.length;

  // Gentle auto-slide, paused by hover/focus/touch and for reduced-motion users.
  useEffect(() => {
    if (paused || count < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [paused, count]);

  if (!loaded) return null;
  if (count === 0 && !email) return null;

  const go = (delta: number) => setIndex((i) => (i + delta + count) % count);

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
    setOwnReview(outcome.review);
    toast.success('Thanks — your review is on the homepage now.');
    const [list, totals] = await Promise.all([fetchReviews(), fetchReviewSummary()]);
    setReviews(list);
    setSummary(totals);
    if (list.length > 0) setIndex(0);
  };

  const heading: ReactNode = (
    <div className="mb-6 text-center">
      <p className="text-xs font-bold tracking-[0.18em] text-brand-600 uppercase">Reviews</p>
      <h2 id="landing-reviews" className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
        Word from real job hunters
      </h2>
      {summary && summary.count > 0 && (
        <p className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-600">
          <Stars value={Math.round(summary.average)} />
          <span>
            <strong className="text-slate-900">{summary.average.toFixed(1)}</strong> from {summary.count}{' '}
            {summary.count === 1 ? 'review' : 'reviews'}
          </span>
        </p>
      )}
    </div>
  );

  return (
    <Reveal>
    <section aria-labelledby="landing-reviews">
      {heading}

      {count > 0 && (
        <div
          className="mx-auto max-w-3xl"
          role="region"
          aria-roledescription="carousel"
          aria-label="User reviews"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
            setPaused(true);
          }}
          onTouchEnd={(e) => {
            const start = touchStartX.current;
            const end = e.changedTouches[0]?.clientX ?? start;
            touchStartX.current = null;
            if (start !== null && end !== null && Math.abs(end - start) > 48) go(end < start ? 1 : -1);
            setPaused(false);
          }}
        >
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card">
            <div
              className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {reviews.map((review, i) => (
                <figure
                  key={review.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Review ${i + 1} of ${count}`}
                  aria-hidden={i !== index}
                  className="w-full shrink-0 px-5 py-8 text-center sm:px-10"
                >
                  <Stars value={review.rating} size="size-5" />
                  <blockquote className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-slate-800 sm:text-lg">
                    “{review.message}”
                  </blockquote>
                  <figcaption className="mt-4 text-sm text-slate-500">
                    <span className="font-semibold text-slate-900">{review.author_name}</span>
                    {' · '}
                    {fmtDate(review.created_at)}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>

          {count > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <Button type="button" variant="outline" size="icon" onClick={() => go(-1)} aria-label="Previous review">
                <ChevronLeft />
              </Button>
              <div className="flex items-center gap-1.5">
                {reviews.map((review, i) => (
                  <button
                    key={review.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Go to review ${i + 1}`}
                    aria-current={i === index}
                    className={cn(
                      'h-2 rounded-full transition-all',
                      i === index ? 'w-6 bg-brand-600' : 'w-2 bg-slate-300 hover:bg-slate-400',
                    )}
                  />
                ))}
              </div>
              <Button type="button" variant="outline" size="icon" onClick={() => go(1)} aria-label="Next review">
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      )}

      {enabled && (
        <div className="mx-auto mt-8 max-w-2xl rounded-3xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          {email ? (
            <form onSubmit={(e) => void publish(e)}>
              <h3 className="flex items-center gap-2 font-semibold text-slate-900">
                <PenLine className="size-4 text-brand-600" aria-hidden />
                {ownReview ? 'Your review' : 'Review SmartResume'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {ownReview
                  ? `You reviewed this app on ${fmtDate(ownReview.updated_at)}. Submit again to update it.`
                  : 'Signed in as you — your name comes from your account. It shows on the homepage carousel above.'}
              </p>

              <div className="mt-4 flex items-center gap-2">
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
                          'size-7',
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

              <div className="mt-3">
                <label htmlFor="review-message" className="text-sm font-medium text-slate-900">
                  Your review
                </label>
                <Textarea
                  id="review-message"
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

              <Button type="submit" className="mt-3" disabled={submitting || !message.trim()}>
                {submitting ? 'Posting…' : ownReview ? 'Update my review' : 'Post my review'}
              </Button>
            </form>
          ) : (
            <div className="text-center">
              <h3 className="font-semibold text-slate-900">Tried SmartResume?</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                Sign in (it’s free) to leave a-star review and see it here on the homepage.
              </p>
              <Button className="mt-3" onClick={() => auth?.openAuth('signin')}>
                Sign in to review
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
    </Reveal>
  );
}
