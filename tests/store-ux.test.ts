// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ApplicationsPage } from '@/features/applications/applications-page';
import { PrivacyPage } from '@/features/privacy/privacy-page';
import { TermsPage } from '@/features/terms/terms-page';
import { wipeAllData } from '@/lib/storage/backup';

beforeEach(async () => {
  await wipeAllData();
});
afterEach(() => cleanup());

describe('store install UX', () => {
  it('privacy page explains the extension data flow', async () => {
    render(createElement(PrivacyPage));
    expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByText(/Job Saver browser extension/)).toBeTruthy();
    expect(screen.getByText(/only when you click its Save button/)).toBeTruthy();
  });

  it('terms page states that the core tools are free', async () => {
    render(createElement(MemoryRouter, null, createElement(TermsPage)));
    expect(await screen.findByRole('heading', { name: 'Terms of Use' })).toBeTruthy();
    expect(screen.getAllByText(/core tools are free/)).toHaveLength(2);
    expect(screen.getByText(/Your content is yours/)).toBeTruthy();
  });

  it('save dialog leads with the extension download and simple steps', async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/applications'] },
        createElement(Routes, null, createElement(Route, { path: '/applications', element: createElement(ApplicationsPage) })),
      ),
    );

    const trigger = await screen.findByRole('button', { name: /Save from web/ }, { timeout: 8000 });
    fireEvent.click(trigger);

    const download = await screen.findByRole('link', { name: /Download extension/ }, { timeout: 8000 });
    expect(download.getAttribute('href')).toContain('/smartresume-job-saver.zip');
    expect(screen.getByText(/Load unpacked/)).toBeTruthy();
    // No Web Store listing yet — the one-click button appears only after publishing.
    expect(screen.queryByRole('link', { name: /Add to Chrome/ })).toBeNull();
  });
});
