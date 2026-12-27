// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { TemplatesPage } from '@/features/templates/templates-page';
import { createResume } from '@/lib/model/factory';
import { wipeAllData } from '@/lib/storage/backup';
import { saveResume } from '@/lib/storage/repo';
import { RECOMMENDATION_LIMIT } from '@/lib/templates/recommend';
import { TEMPLATE_LIST } from '@/lib/templates/registry';

beforeEach(async () => {
  await wipeAllData();
});
afterEach(() => cleanup());

const renderPage = () =>
  render(createElement(MemoryRouter, null, createElement(TemplatesPage)));

const startButtons = () => screen.getAllByRole('button', { name: 'Use this template' });

describe('template gallery categories', () => {
  it('opens on a shortlist instead of dumping every template', async () => {
    renderPage();
    const buttons = await screen.findAllByRole('button', { name: 'Use this template' });
    expect(buttons).toHaveLength(RECOMMENDATION_LIMIT);
    expect(screen.getByText(/single-column templates with real, selectable text/)).toBeTruthy();
    expect(screen.getByText('Start with a shortlist')).toBeTruthy();
    expect(screen.getByText(new RegExp(`Showing ${RECOMMENDATION_LIMIT} of ${TEMPLATE_LIST.length} templates`))).toBeTruthy();
  });

  it('shows the full library only after See all is selected', async () => {
    renderPage();
    await screen.findByText('Start with a shortlist');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`See all ${TEMPLATE_LIST.length} templates`) }));
    expect(startButtons()).toHaveLength(TEMPLATE_LIST.length);
    expect(screen.getByText('All templates', { selector: 'h2' })).toBeTruthy();
  });

  it('filters to the templates of the chosen category', async () => {
    renderPage();
    await screen.findByText('Start with a shortlist');
    fireEvent.click(screen.getByRole('button', { name: /Quiet & Minimal/ }));
    const expected = TEMPLATE_LIST.filter((t) => t.category === 'Quiet & Minimal').length;
    expect(expected).toBe(13);
    expect(startButtons()).toHaveLength(expected);
    expect(screen.queryByText(/Onyx/)).toBeTruthy();
    expect(screen.queryByText(/Academic Serif/)).toBeNull();
  });

  it('filters to just the free starter templates', async () => {
    renderPage();
    await screen.findByText('Start with a shortlist');
    fireEvent.click(screen.getByRole('button', { name: /Free only/ }));
    const starters = TEMPLATE_LIST.filter((t) => !t.premium);
    expect(starters).toHaveLength(12);
    expect(startButtons()).toHaveLength(starters.length);
    expect(screen.getByText('Free templates', { selector: 'h2' })).toBeTruthy();
    expect(screen.getByText(/no account or sign-in needed/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Modern Professional' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Onyx' })).toBeNull();
  });

  it('switches back to every template with the All filter', async () => {
    renderPage();
    await screen.findByText('Start with a shortlist');
    fireEvent.click(screen.getByRole('button', { name: /Classic & Serif/ }));
    expect(startButtons()).toHaveLength(20);
    fireEvent.click(screen.getByRole('button', { name: /All templates/ }));
    expect(startButtons()).toHaveLength(TEMPLATE_LIST.length);
  });

  it('adapts the shortlist to the templates in the user resumes', async () => {
    const resume = createResume({ name: 'Developer CV' });
    resume.design.templateId = 'binary';
    await saveResume(resume);
    renderPage();
    expect(await screen.findByText('Recommended for you')).toBeTruthy();
    expect(screen.getByText(/you lean on Technical & Dense designs/)).toBeTruthy();
    expect(screen.getAllByText('In your resumes')).toHaveLength(1);
    const cardHeadings = screen.getAllByRole('heading', { level: 3 });
    expect(cardHeadings[0].textContent).toBe('Binary');
    expect(startButtons()).toHaveLength(RECOMMENDATION_LIMIT);
  });
});
