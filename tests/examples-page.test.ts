// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ExamplesPage } from '@/features/examples/examples-page';
import { EXAMPLES, filterExamples } from '@/lib/examples/library';

afterEach(() => cleanup());

const renderPage = () =>
  render(
    createElement(
      MemoryRouter,
      { initialEntries: ['/examples'] },
      createElement(Routes, null, createElement(Route, { path: '/examples', element: createElement(ExamplesPage) })),
    ),
  );

const startButtons = () => screen.getAllByRole('button', { name: /Start from this example/ });

describe('examples smart filter UI', () => {
  it('shows every example by default and narrows by search words', async () => {
    renderPage();
    expect(await screen.findAllByRole('button', { name: /Start from this example/ }, { timeout: 8000 })).toHaveLength(
      EXAMPLES.length,
    );

    fireEvent.change(screen.getByLabelText('Search examples'), { target: { value: 'solidity' } });
    await waitFor(() => expect(startButtons()).toHaveLength(2));
    expect(screen.getByText(/Smart Contract Developer/)).toBeTruthy();
    expect(screen.queryByText(/Detail-driven accountant/)).toBeNull();

    fireEvent.change(screen.getByLabelText('Search examples'), { target: { value: '' } });
    await waitFor(() => expect(startButtons()).toHaveLength(EXAMPLES.length));
  });

  it('filters by category chip and clears back to All', async () => {
    renderPage();
    await screen.findAllByRole('button', { name: /Start from this example/ }, { timeout: 8000 });

    fireEvent.click(screen.getByRole('button', { name: /Web3 \(5\)/ }));
    await waitFor(() => expect(startButtons()).toHaveLength(5));
    expect(screen.getByText(/Tokenomics Analyst/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Web3 \(5\)/ }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /Clear filters/ }));
    await waitFor(() => expect(startButtons()).toHaveLength(EXAMPLES.length));
    expect(screen.getByRole('button', { name: /^All \(/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('sorts A-Z on request', async () => {
    renderPage();
    await screen.findAllByRole('button', { name: /Start from this example/ }, { timeout: 8000 });

    fireEvent.change(screen.getByLabelText('Sort examples'), { target: { value: 'az' } });
    const sorted = filterExamples(EXAMPLES, { sort: 'az' });
    const first = sorted[0]!.role;
    const last = sorted[sorted.length - 1]!.role;
    await waitFor(() => {
      const text = document.body.textContent ?? '';
      expect(text.indexOf(first)).toBeLessThan(text.indexOf(last));
    });
  });
});
