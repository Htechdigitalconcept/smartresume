/** User reviews of the app: signed-in users submit, everyone reads. */
import { supabase } from './sync/supabase';
import { syncConfig } from './sync/config';
import { logAdminAction } from './admin/audit';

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

/**
 * The one-time "enjoying SmartResume?" prompt, shown after a signed-in user's
 * first successful PDF/Word download. Account metadata (`review_prompted_at`,
 * read via the sync controller) makes it once per account on every device; a
 * per-device flag hides it instantly, before that metadata round-trip lands.
 */
export const OPEN_REVIEW_PROMPT_EVENT = 'smartresume:open-review-prompt';

const reviewPromptKey = (email: string) => `smartresume:review-prompt-seen:${email.trim().toLowerCase()}`;

/** Whether this device has already shown (or suppressed) the prompt for this account. */
export function reviewPromptSeenLocally(email: string | null): boolean {
  if (!email) return false;
  try {
    return localStorage.getItem(reviewPromptKey(email)) === '1';
  } catch {
    return false;
  }
}

/** Remember on this device that the prompt was shown (or is unnecessary) for this account. */
export function rememberReviewPrompt(email: string | null): void {
  if (!email) return;
  try {
    localStorage.setItem(reviewPromptKey(email), '1');
  } catch {
    // Private mode: the account flag still suppresses the prompt.
  }
}

export interface ReviewPromptInputs {
  /** The signed-in account's email, or null when signed out. */
  email: string | null;
  /** Whether accounts/sync are configured for this site. */
  enabled: boolean;
  /** When this account was last shown the prompt (account metadata ISO), if ever. */
  reviewPromptedAt: string | null;
  /** Whether this device already showed/suppressed the prompt for this account. */
  promptedLocally: boolean;
  /** Whether the account already has a review of its own. */
  alreadyReviewed: boolean;
  /** The download format that just succeeded. */
  format: string;
}

/**
 * Decides whether the post-download toast fires: signed-in only, PDF/Word
 * downloads only (plain text and print don't count as the value moment), never
 * twice for one account, and never for someone who already reviewed.
 */
export function reviewPromptDue(inputs: ReviewPromptInputs): boolean {
  if (!inputs.enabled || !inputs.email) return false;
  if (inputs.format !== 'pdf' && inputs.format !== 'docx') return false;
  if (inputs.reviewPromptedAt || inputs.promptedLocally || inputs.alreadyReviewed) return false;
  return true;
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
  if (error) return writeError(error.message);
  void logAdminAction(hidden ? 'review.hide' : 'review.show', id);
  return { status: 'ok' };
}

/** Remove a review for good. */
export async function deleteReview(id: string): Promise<ReviewWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('reviews').delete().eq('id', id);
  if (error) return writeError(error.message);
  void logAdminAction('review.delete', id);
  return { status: 'ok' };
}
