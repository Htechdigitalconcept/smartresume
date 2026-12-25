// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { DialogProvider } from '@/components/ui/confirm';
import { SettingsPage } from '@/features/settings/settings-page';
import { SUPPORT_URL } from '@/lib/utils';

afterEach(() => cleanup());

describe('help & support links', () => {
  it('settings offers the guide and the public problem tracker, with a no-personal-data warning', async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/settings'] },
        createElement(
          Routes,
          null,
          createElement(Route, {
            path: '/settings',
            element: createElement(DialogProvider, null, createElement(SettingsPage)),
          }),
        ),
      ),
    );

    fireEvent.click(await screen.findByRole('tab', { name: 'Privacy & help' }, { timeout: 8000 }));
    expect(await screen.findByRole('heading', { name: /Help & support/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Report a problem' }).getAttribute('href')).toBe(SUPPORT_URL);
    expect(screen.getByRole('link', { name: 'Open the user guide' }).getAttribute('href')).toBe('/guide');
    expect(screen.getByText(/without pasting your CV or personal details/)).toBeTruthy();
  });
});
