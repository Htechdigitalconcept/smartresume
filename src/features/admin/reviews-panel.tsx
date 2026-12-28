/** Homepage reviews moderation, with the post-download prompt funnel. */

import { Eye, EyeOff, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge, Callout } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { type AdminReviewStats } from '@/lib/admin/stats';
import { deleteReview, setReviewHidden, type Review } from '@/lib/reviews';
import { fmtDate } from './admin-shared';
export function ReviewsPanel({
  reviews,
  error,
  promptStats,
  onChanged,
}: {
  reviews: Review[] | null;
  error: string | null;
  promptStats?: AdminReviewStats;
  onChanged: () => void;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleHidden = async (review: Review) => {
    const outcome = await setReviewHidden(review.id, !review.hidden);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  const remove = async (review: Review) => {
    const outcome = await deleteReview(review.id);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  if (error) {
    return <p className="mt-3 text-sm text-rose-700">Couldn’t load reviews: {error}. Have you run the latest migration?</p>;
  }
  if (reviews === null) return <p className="mt-3 text-sm text-muted-foreground">Loading reviews…</p>;
  const visible = reviews.filter((r) => !r.hidden);
  const average = visible.length ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length : 0;
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: reviews.filter((r) => r.rating === stars).length,
  }));
  const distMax = Math.max(1, ...distribution.map((d) => d.count));
  const summary = (
    <div className="rounded-xl bg-slate-50 p-4">
      <p className="text-sm">
        <strong>{visible.length ? average.toFixed(1) : '—'}</strong> average from {visible.length} public
        review{visible.length === 1 ? '' : 's'}
        {' · '}
        {reviews.length} total
        {reviews.length - visible.length > 0 && ` · ${reviews.length - visible.length} hidden`}
      </p>
      <div className="mt-3 space-y-1">
        {distribution.map(({ stars, count }) => (
          <div key={stars} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="w-7 shrink-0">{stars}★</span>
            <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200">
              <div className="h-full rounded bg-amber-400" style={{ width: `${(count / distMax) * 100}%` }} />
            </div>
            <span className="w-8 shrink-0 text-right tabular-nums">{count}</span>
          </div>
        ))}
      </div>
      {promptStats && (
        <p className="mt-3 text-xs text-muted-foreground">
          {promptStats.prompted > 0
            ? `Post-download prompt: ${promptStats.prompted_and_reviewed} of ${promptStats.prompted} prompted users have reviewed (${Math.round((promptStats.prompted_and_reviewed / promptStats.prompted) * 100)}%).`
            : 'No post-download review prompts recorded yet.'}
        </p>
      )}
    </div>
  );

  if (reviews.length === 0) {
    return (
      <div className="mt-3 space-y-3">
        {summary}
        <p className="text-sm text-muted-foreground">
          No reviews yet — they appear here once users rate the app (homepage or the post-download prompt).
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-3">
      {summary}
      {feedback && (
        <div className="mb-3">
          <Callout tone="error">{feedback}</Callout>
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {reviews.map((review) => (
          <li key={review.id} className="flex flex-wrap items-start gap-3 py-3">
            <div className="min-w-48 flex-1">
              <p className="text-sm font-medium">{review.author_name}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${review.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      aria-hidden
                      className={`size-3.5 ${star <= review.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`}
                    />
                  ))}
                </span>
                {fmtDate(review.created_at)}
                {review.hidden && <Badge tone="red">Hidden</Badge>}
              </p>
              <p className="mt-1 text-sm leading-relaxed">{review.message}</p>
            </div>
            <div className="flex gap-1">
              <Button type="button" variant="outline" size="sm" onClick={() => void toggleHidden(review)} aria-label={review.hidden ? 'Show review on homepage' : 'Hide review from homepage'}>
                {review.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {review.hidden ? 'Show' : 'Hide'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void remove(review)} aria-label="Delete review">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
