// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ExampleDetailPage } from '@/features/examples/example-detail-page';

afterEach(() => cleanup());

const renderAt = (path: string) =>
  render(
    createElement(
      MemoryRouter,
      { initialEntries: [path] },
      createElement(Routes, null, createElement(Route, { path: '/examples/:id', element: createElement(ExampleDetailPage) })),
    ),
  );

describe('example detail page', () => {
  it('shows the role heading, summary, sections checklist, preview CTA and related roles', async () => {
    renderAt('/examples/nurse');

    expect(await screen.findByRole('heading', { name: 'Nurse CV Example' }, { timeout: 8000 })).toBeTruthy();
    // The summary paragraph (and the same words inside the CV preview) must be present.
    expect(screen.getAllByText(/Registered nurse with 5 years/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /Start from this example/ })).toBeTruthy();

    // "What's in this CV" checklist reflects the role sections from the library data.
    expect(screen.getByText("What's in this CV")).toBeTruthy();
    expect(screen.getByText('Licences & certifications (2)')).toBeTruthy();
    expect(screen.getByText('Volunteer experience (1)')).toBeTruthy();

    // Live preview + template card links.
    expect(screen.getByText('Live preview')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /templates/i }).length).toBeGreaterThanOrEqual(1);

    // Same-category related examples link to their own pages.
    const pharmacist = screen.getByRole('link', { name: /Pharmacist CV Example/ });
    expect(pharmacist.getAttribute('href')).toBe('/examples/pharmacist');
    const doctor = screen.getByRole('link', { name: /Medical Doctor CV Example/ });
    expect(doctor.getAttribute('href')).toBe('/examples/medical-doctor');

    // Tab title follows the prerendered page title.
    expect(document.title).toContain('Nurse CV Example');
  });

  it('shows a friendly not-found state for unknown example ids', async () => {
    renderAt('/examples/does-not-exist');
    expect(await screen.findByText('Example not found')).toBeTruthy();
    const browse = screen.getByRole('link', { name: /Browse all examples/ });
    expect(browse.getAttribute('href')).toBe('/examples');
  });
});
