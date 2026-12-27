// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { DialogProvider } from '@/components/ui/confirm';
import { HomePage } from '@/features/dashboard/dashboard-page';
import { LandingPage } from '@/features/landing/landing-page';
import { TEMPLATE_LIST } from '@/lib/templates/registry';

afterEach(() => cleanup());

const renderLanding = () => {
  const onCreate = vi.fn();
  const onSample = vi.fn();
  render(
    createElement(
      MemoryRouter,
      null,
      createElement(LandingPage, { onCreate, onSample }),
    ),
  );
  return { onCreate, onSample };
};

describe('landing page', () => {
  it('makes the free-forever promise and wires both calls to action', () => {
    const { onCreate, onSample } = renderLanding();
    expect(screen.getByRole('heading', { level: 1, name: /Get past the software/ })).toBeTruthy();
    expect(screen.getByText(/no trial trap/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Create a resume — free/ }));
    expect(onCreate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Explore with a sample resume/ }));
    expect(onSample).toHaveBeenCalledTimes(1);
  });

  it('shows an animated build → check → track demo with switchable stages', () => {
    renderLanding();
    const build = screen.getByRole('button', { name: /Build/ });
    const check = screen.getByRole('button', { name: /Check/ });
    const track = screen.getByRole('button', { name: /Track/ });
    expect(build.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(check);
    expect(check.getAttribute('aria-pressed')).toBe('true');
    expect(build.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(track);
    expect(track.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Watch the loop:/)).toBeTruthy();
  });

  it('shows real templates and real example resumes, linked into the app', () => {
    renderLanding();
    for (const template of TEMPLATE_LIST.slice(0, 4)) {
      expect(screen.getByAltText(new RegExp(`${template.name} template with a sample resume`))).toBeTruthy();
    }
    const exampleLinks = screen.getAllByRole('link', { name: /View the full example/ });
    expect(exampleLinks.length).toBeGreaterThanOrEqual(4);
    expect(exampleLinks.map((link) => link.getAttribute('href'))).toContain('/examples/nurse');
    expect(screen.getByRole('link', { name: /Browse all \d+ example resumes/ }).getAttribute('href')).toBe('/examples');
    expect(screen.getByRole('link', { name: /Import my CV/ }).getAttribute('href')).toBe('/import');
  });

  it('answers the straight questions (AI, free, account, privacy, offline)', () => {
    renderLanding();
    for (const question of [
      'Why not just use ChatGPT or another AI?',
      'Is it free to start?',
      'Do I need an account?',
      'Is my CV private?',
    ]) {
      expect(screen.getByRole('heading', { name: question })).toBeTruthy();
    }
    expect(screen.getByText(/Use AI to draft — then make it hireable here/)).toBeTruthy();
  });
});

describe('home route behaviour', () => {
  it('shows the landing page at / for signed-out visitors', async () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(DialogProvider, null, createElement(HomePage)),
      ),
    );
    expect(await screen.findByRole('heading', { level: 1, name: /Get past the software/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Your resumes' })).toBeNull();
  });
});
