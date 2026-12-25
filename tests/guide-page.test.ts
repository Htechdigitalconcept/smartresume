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
  it('renders the flow from quick start to common questions', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: /User guide/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /first resume in 10 minutes/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Track your applications/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Common questions/ })).toBeTruthy();
  });

  it('narrows sections while searching and says so when nothing matches', () => {
    renderPage();
    const search = screen.getByLabelText('Search the guide');
    fireEvent.change(search, { target: { value: 'kanban' } });
    expect(screen.getByRole('heading', { name: /Track your applications/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /^Cover letters$/ })).toBeNull();

    fireEvent.change(search, { target: { value: 'zzzznomatch' } });
    expect(screen.getByText('Nothing matches that search')).toBeTruthy();
  });

  it('links each section to the feature it explains', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Open Job match' }).getAttribute('href')).toBe('/match');
    expect(screen.getByRole('link', { name: 'Open your tracker' }).getAttribute('href')).toBe('/applications');
    expect(screen.getByRole('link', { name: 'Open the Bullet Bank' }).getAttribute('href')).toBe('/bullets');
  });
});
