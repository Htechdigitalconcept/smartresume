/** User reviews of the app: signed-in users submit, everyone reads. */
import { supabase } from './sync/supabase';
import { syncConfig } from './sync/config';

export interface Review {
  id: string;
  user_id: string;
  author_name: string;
  rating: number;
  message: string;
  hidden: boolean;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id,user_id,author_name,rating,message,hidden,created_at,updated_at';
const offline = () => typeof navigator !== 'undefined' && !navigator.onLine;

/** Latest visible reviews for the homepage carousel. Empty when unavailable. */
export async function fetchReviews(limit = 12): Promise<Review[]> {
  if (!syncConfig || offline()) return [];
  try {
    const { data, error } = await supabase()
      .from('reviews')
      .select(COLUMNS)
      .eq('hidden', false)
      .order('created_at', { ascending: false })
      .limit(limit);
    return error || !data ? [] : (data as Review[]);
  } catch {
    return [];
  }
}

export interface ReviewSummary {
  count: number;
  average: number;
}

/** Headline count + average rating across all visible reviews. */
export async function fetchReviewSummary(): Promise<ReviewSummary | null> {
  if (!syncConfig || offline()) return null;
  try {
    const { data, error } = await supabase().rpc('review_summary');
    if (error || !data) return null;
    const summary = data as ReviewSummary;
    return { count: Number(summary.count) || 0, average: Number(summary.average) || 0 };
  } catch {
    return null;
  }
}

export type SubmitReviewResult =
  | { status: 'ok'; review: Review }
  | { status: 'error'; message: string };

/** Create or update the signed-in user's own review (one per account). */
export async function submitReview(rating: number, message: string): Promise<SubmitReviewResult> {
  if (!syncConfig) return { status: 'error', message: 'Reviews need accounts, which this site has turned off.' };
  const { data, error } = await supabase().rpc('submit_review', { p_rating: rating, p_message: message.trim() });
  if (error) {
    const friendly =
      error.code === '42501'
        ? 'You need to sign in to write a review.'
        : /rating|character/i.test(error.message)
          ? error.message
          : 'Couldn’t save your review. Please try again.';
    return { status: 'error', message: friendly };
  }
  return { status: 'ok', review: data as Review };
}

/** The signed-in user's own review, if they have written one. */
export async function fetchMyReview(): Promise<Review | null> {
  if (!syncConfig || offline()) return null;
  try {
    const db = supabase();
    const { data: userData } = await db.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return null;
    const { data, error } = await db.from('reviews').select(COLUMNS).eq('user_id', userId).maybeSingle();
    return error || !data ? null : (data as Review);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ owner console

export type AdminReviewsResult =
  | { status: 'ok'; reviews: Review[] }
  | { status: 'error'; message: string };

/** Every review including hidden ones, for moderation. */
export async function fetchAdminReviews(): Promise<AdminReviewsResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { data, error } = await supabase()
    .from('reviews')
    .select(COLUMNS)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', reviews: (data ?? []) as Review[] };
}

export type ReviewWriteResult = { status: 'ok' } | { status: 'error'; message: string };

const writeError = (message: string): ReviewWriteResult => ({
  status: 'error',
  message: /row-level security|permission/i.test(message) ? 'Only the admin account can moderate reviews.' : message,
});

/** Hide or show a review on the homepage. */
export async function setReviewHidden(id: string, hidden: boolean): Promise<ReviewWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('reviews').update({ hidden }).eq('id', id);
  return error ? writeError(error.message) : { status: 'ok' };
}

/** Remove a review for good. */
export async function deleteReview(id: string): Promise<ReviewWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('reviews').delete().eq('id', id);
  return error ? writeError(error.message) : { status: 'ok' };
}
