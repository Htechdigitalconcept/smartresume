// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const submitReview = vi.fn();

vi.mock('@/lib/reviews', async (importOriginal) => {
  const actual = await importOriginal<typeof ReviewsModule>();
  return {
    ...actual,
    submitReview: (...args: unknown[]) => submitReview(...args),
  };
});

vi.mock('@/lib/sync/controller', () => ({
  getSyncState: () => ({ email: 'ada@example.com' }),
  markReviewPrompted: vi.fn(),
}));

import { ReviewPromptHost } from '@/features/reviews/review-prompt';
import {
  OPEN_REVIEW_PROMPT_EVENT,
  rememberReviewPrompt,
  reviewPromptDue,
  reviewPromptSeenLocally,
  type ReviewPromptInputs,
} from '@/lib/reviews';
import type * as ReviewsModule from '@/lib/reviews';

afterEach(() => cleanup());

beforeEach(() => {
  localStorage.clear();
  submitReview.mockReset();
});

const base: ReviewPromptInputs = {
  email: 'ada@example.com',
  enabled: true,
  reviewPromptedAt: null,
  promptedLocally: false,
  alreadyReviewed: false,
  format: 'pdf',
};

describe('reviewPromptDue', () => {
  it('fires for a signed-in user on a first PDF or Word download', () => {
    expect(reviewPromptDue(base)).toBe(true);
    expect(reviewPromptDue({ ...base, format: 'docx' })).toBe(true);
  });

  it('never fires when signed out, sync is off, or the format is txt', () => {
    expect(reviewPromptDue({ ...base, email: null })).toBe(false);
    expect(reviewPromptDue({ ...base, enabled: false })).toBe(false);
    expect(reviewPromptDue({ ...base, format: 'txt' })).toBe(false);
  });

  it('never fires twice for one account, whatever the device', () => {
    expect(reviewPromptDue({ ...base, reviewPromptedAt: '2026-12-26T10:00:00Z' })).toBe(false);
    expect(reviewPromptDue({ ...base, promptedLocally: true })).toBe(false);
  });

  it('never fires for someone who already reviewed', () => {
    expect(reviewPromptDue({ ...base, alreadyReviewed: true })).toBe(false);
  });
});

describe('per-device prompt flag', () => {
  it('remembers per account, case-insensitively', () => {
    expect(reviewPromptSeenLocally('Ada@Example.com')).toBe(false);
    rememberReviewPrompt('Ada@Example.com');
    expect(reviewPromptSeenLocally('ada@example.com')).toBe(true);
    expect(reviewPromptSeenLocally('other@example.com')).toBe(false);
    expect(reviewPromptSeenLocally(null)).toBe(false);
  });
});

describe('review prompt dialog', () => {
  it('opens on the event, collects stars + words, and posts the review', async () => {
    submitReview.mockResolvedValue({
      status: 'ok',
      review: {
        id: 'r9',
        user_id: 'u-9',
        author_name: 'Adaeze',
        rating: 5,
        message: 'Got my CV done in an evening.',
        hidden: false,
        created_at: '2026-12-26T10:00:00Z',
        updated_at: '2026-12-26T10:00:00Z',
      },
    });
    render(createElement(ReviewPromptHost));
    expect(screen.queryByText('Rate SmartResume')).toBeNull();

    fireEvent(window, new CustomEvent(OPEN_REVIEW_PROMPT_EVENT));
    expect(await screen.findByText('Rate SmartResume')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /5 stars — Excellent/ }));
    fireEvent.change(screen.getByLabelText('Your review'), {
      target: { value: 'Got my CV done in an evening.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post my review' }));

    await vi.waitFor(() => expect(submitReview).toHaveBeenCalledWith(5, 'Got my CV done in an evening.'));
  });

  it('asks for stars before posting', async () => {
    render(createElement(ReviewPromptHost));
    fireEvent(window, new CustomEvent(OPEN_REVIEW_PROMPT_EVENT));
    fireEvent.change(await screen.findByLabelText('Your review'), { target: { value: 'Nice.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post my review' }));
    expect(await screen.findByText('Tap the stars to pick a rating first.')).toBeTruthy();
    expect(submitReview).not.toHaveBeenCalled();
  });
});
