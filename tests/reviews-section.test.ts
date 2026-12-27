// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchReviews = vi.fn();
const fetchReviewSummary = vi.fn();
const fetchMyReview = vi.fn();
const submitReview = vi.fn();
let signedInEmail: string | null = 'ada@example.com';

vi.mock('@/hooks/use-sync', () => ({
  useSync: () => ({ email: signedInEmail, enabled: true }),
}));

vi.mock('@/lib/reviews', async (importOriginal) => {
  const actual = await importOriginal<typeof ReviewsModule>();
  return {
    ...actual,
    fetchReviews: (...args: unknown[]) => fetchReviews(...args),
    fetchReviewSummary: (...args: unknown[]) => fetchReviewSummary(...args),
    fetchMyReview: (...args: unknown[]) => fetchMyReview(...args),
    submitReview: (...args: unknown[]) => submitReview(...args),
  };
});

import { ReviewsSection } from '@/features/landing/reviews-section';
import type * as ReviewsModule from '@/lib/reviews';

afterEach(() => cleanup());

const review = (id: string, message: string, rating: number, created: string) => ({
  id,
  user_id: `u-${id}`,
  author_name: 'Adaeze',
  rating,
  message,
  hidden: false,
  created_at: created,
  updated_at: created,
});

describe('reviews section', () => {
  it('shows the carousel, summary and form to a signed-in user', async () => {
    signedInEmail = 'ada@example.com';
    fetchReviews.mockResolvedValue([
      review('r1', 'The Test Sprint got me hired', 5, '2026-12-20T10:00:00Z'),
      review('r2', 'Clean templates, zero tracking', 4, '2026-12-18T10:00:00Z'),
    ]);
    fetchReviewSummary.mockResolvedValue({ count: 2, average: 4.5 });
    fetchMyReview.mockResolvedValue(null);
    submitReview.mockResolvedValue({ status: 'ok', review: review('r3', 'x', 5, '2026-12-26T10:00:00Z') });

    render(createElement(ReviewsSection));

    expect(await screen.findByText(/The Test Sprint got me hired/)).toBeTruthy();
    expect(screen.getByText(/Clean templates, zero tracking/)).toBeTruthy();
    expect(screen.getByText(/4\.5/)).toBeTruthy();
    expect(screen.getByText(/from 2 reviews/)).toBeTruthy();
    expect(screen.getByLabelText('Previous review')).toBeTruthy();
    expect(screen.getByLabelText('Next review')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /5 stars — Excellent/ }));
    fireEvent.change(screen.getByLabelText('Your review'), { target: { value: 'Best CV builder, period.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post my review' }));

    expect(await screen.findByText('Your review')).toBeTruthy();
    expect(submitReview).toHaveBeenCalledWith(5, 'Best CV builder, period.');
  });

  it('stays hidden when there are no reviews and the visitor is signed out', async () => {
    signedInEmail = null;
    fetchReviews.mockResolvedValue([]);
    fetchReviewSummary.mockResolvedValue({ count: 0, average: 0 });
    fetchMyReview.mockResolvedValue(null);

    const { container } = render(createElement(ReviewsSection));
    // Loading finishes, then the section decides there is nothing to show.
    await vi.waitFor(() => expect(fetchReviews).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});
