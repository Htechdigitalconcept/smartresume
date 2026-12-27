// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { CreateResumeFirst } from '@/features/dashboard/new-resume';
import { TEMPLATE_IDS } from '@/lib/model/schema';
import { NewLetterPage } from '@/features/letters/letters-page';
import { FileText } from 'lucide-react';

afterEach(() => cleanup());

describe('CreateResumeFirst empty state', () => {
  it('starts resume creation in place instead of linking away', async () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(CreateResumeFirst, { icon: FileText }, 'The letter is written from the facts in your resume.'),
      ),
    );
    expect(screen.getByText('Create a resume first')).toBeTruthy();

    // No dead-end link back to the resumes list.
    expect(screen.queryByRole('link', { name: /Go to your resumes/ })).toBeNull();

    // The creator opens right here.
    fireEvent.click(screen.getByRole('button', { name: /Create a resume/ }));
    await waitFor(() => expect(screen.getByText('New resume')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Create resume' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(TEMPLATE_IDS.length);
  });

  it('offers importing an existing CV for users who already have one', () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(CreateResumeFirst, { icon: FileText }, 'Needs a resume.'),
      ),
    );
    const importLink = screen.getByRole('link', { name: /Import an existing CV/ });
    expect(importLink.getAttribute('href')).toBe('/import');
  });

  it('New cover letter page leads straight into creating a resume when none exist', async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/letters/new'] },
        createElement(Routes, null, createElement(Route, { path: '/letters/new', element: createElement(NewLetterPage) })),
      ),
    );
    await waitFor(() => expect(screen.getByText('Create a resume first')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Create a resume/ }));
    await waitFor(() => expect(screen.getByText('New resume')).toBeTruthy());
  });
});
