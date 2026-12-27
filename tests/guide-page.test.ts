// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { GuidePage } from '@/features/guide/guide-page';
import { filterGuideSections, GUIDE_SECTIONS } from '@/lib/guide/content';

afterEach(() => cleanup());

const renderPage = () =>
  render(createElement(MemoryRouter, null, createElement(GuidePage)));

const QUICK_START_STEP = /On the home page, choose a starting point/;
const TRACKER_STEP = /drag cards between columns/;
const LETTER_STEP = /Pick a tone/;

describe('guide content', () => {
  it('has unique section ids, real steps and in-app links throughout', () => {
    const ids = GUIDE_SECTIONS.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(GUIDE_SECTIONS.length).toBeGreaterThanOrEqual(12);
    for (const section of GUIDE_SECTIONS) {
      expect(section.steps.length, section.id).toBeGreaterThanOrEqual(3);
      expect(section.links.length, section.id).toBeGreaterThanOrEqual(1);
      for (const link of section.links) expect(link.to.startsWith('/'), `${section.id} -> ${link.to}`).toBe(true);
    }
  });

  it('filters by every token across titles, steps and keywords', () => {
    expect(filterGuideSections('').map((s) => s.id)).toEqual(GUIDE_SECTIONS.map((s) => s.id));
    expect(filterGuideSections('kanban').map((s) => s.id)).toContain('tracker');
    expect(filterGuideSections('ats parse').map((s) => s.id)).toContain('check');
    expect(filterGuideSections('follow up whatsapp').map((s) => s.id)).toContain('contacts');
    expect(filterGuideSections('zzzznomatch')).toEqual([]);
  });
});

describe('guide page', () => {
  it('renders every section heading in the flow from quick start to common questions', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: /User guide/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /first resume in 10 minutes/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Track your applications/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Common questions/ })).toBeTruthy();
  });

  it('summarises Free vs Premium, badging only the Premium items', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: /Free vs Premium/ })).toBeTruthy();
    expect(screen.getByText(/Resume builder & editor/)).toBeTruthy();
    expect(screen.getByText(/Test Sprint free sample question/)).toBeTruthy();
    expect(screen.getByText(/88 premium template designs \(of 100\)/)).toBeTruthy();
    expect(screen.getByText(/Full Test Sprint papers/)).toBeTruthy();
    expect(screen.getByText(/Word \(.docx\) downloads/)).toBeTruthy();
    expect(screen.getByText(/Hosted built-in AI/)).toBeTruthy();
    expect(screen.getByText(/starter template designs \(of 100\)/)).toBeTruthy();
    // Exactly one gold Premium badge per Premium item — free items carry none.
    // Badges are icon-only pills exposed as role="img" named "Premium"; the column heading does not count.
    expect(screen.getAllByRole('img', { name: 'Premium' })).toHaveLength(5);
  });

  it('opens the first section by default and keeps the rest collapsed', () => {
    renderPage();
    expect(screen.getByText(QUICK_START_STEP)).toBeTruthy();
    expect(screen.queryByText(TRACKER_STEP)).toBeNull();
    expect(screen.getByRole('button', { name: /first resume in 10 minutes/ }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /Track your applications/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('expands only one section at a time, and can collapse back to none', () => {
    renderPage();
    const trackerButton = screen.getByRole('button', { name: /Track your applications/ });
    fireEvent.click(trackerButton);
    expect(screen.getByText(TRACKER_STEP)).toBeTruthy();
    expect(queryQuickStart()).toBeNull();

    fireEvent.click(trackerButton);
    expect(screen.queryByText(TRACKER_STEP)).toBeNull();
    expect(queryQuickStart()).toBeNull();
  });

  it('searching auto-opens the first match; clearing restores the first section open', () => {
    renderPage();
    const search = screen.getByLabelText('Search the guide');
    fireEvent.change(search, { target: { value: 'kanban' } });
    expect(screen.getByText(TRACKER_STEP)).toBeTruthy();
    expect(screen.queryByText(LETTER_STEP)).toBeNull();

    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByText(QUICK_START_STEP)).toBeTruthy();
    expect(screen.queryByText(TRACKER_STEP)).toBeNull();
  });

  it('says so when nothing matches, and clearing brings the guide back', () => {
    renderPage();
    const search = screen.getByLabelText('Search the guide');
    fireEvent.change(search, { target: { value: 'zzzznomatch' } });
    expect(screen.getByText('Nothing matches that search')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText(QUICK_START_STEP)).toBeTruthy();
  });

  it('links each opened section to the feature it explains', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Tailor your resume/ }));
    expect(screen.getByRole('link', { name: 'Open Job match' }).getAttribute('href')).toBe('/match');

    fireEvent.click(screen.getByRole('button', { name: /Track your applications/ }));
    expect(screen.getByRole('link', { name: 'Open your tracker' }).getAttribute('href')).toBe('/applications');

    fireEvent.click(screen.getByRole('button', { name: /Bullet Bank/ }));
    expect(screen.getByRole('link', { name: 'Open the Bullet Bank' }).getAttribute('href')).toBe('/bullets');
  });

  function queryQuickStart() {
    return screen.queryByText(QUICK_START_STEP);
  }
});
