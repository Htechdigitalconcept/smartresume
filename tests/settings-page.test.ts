// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { DialogProvider } from '@/components/ui/confirm';
import { SettingsPage } from '@/features/settings/settings-page';
import { loadAiSettings } from '@/lib/ai/settings';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/settings');
});

const renderSettings = (hash = '') => {
  window.history.replaceState(null, '', `/settings${hash}`);
  return render(
    createElement(
      MemoryRouter,
      { initialEntries: [`/settings${hash}`] },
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
};

describe('settings page tabs', () => {
  it('shows one section at a time and switches panels from the tablist', async () => {
    renderSettings();

    for (const label of ['AI assistant', 'Defaults & contact', 'Your data', 'Privacy & help']) {
      expect(await screen.findByRole('tab', { name: label })).toBeTruthy();
    }
    expect(screen.getByRole('tab', { name: 'AI assistant' }).getAttribute('aria-selected')).toBe('true');

    expect(await screen.findByRole('heading', { name: 'AI writing assistant' }, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Your data' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Your data' }));
    expect(await screen.findByRole('heading', { name: 'Your data' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download backup/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'AI writing assistant' })).toBeNull();
    expect(document.getElementById('settings-data')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Privacy & help' }));
    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Help & support' })).toBeTruthy();
  });

  it('arrow keys move between tabs', async () => {
    renderSettings();
    const aiTab = await screen.findByRole('tab', { name: 'AI assistant' }, { timeout: 8000 });

    fireEvent.keyDown(aiTab, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Defaults & contact' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('heading', { name: 'Defaults' })).toBeTruthy();

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Defaults & contact' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Privacy & help' }).getAttribute('aria-selected')).toBe('true');
  });

  it('keeps typed values when switching tabs away and back', async () => {
    renderSettings();
    fireEvent.click(await screen.findByRole('tab', { name: 'Defaults & contact' }, { timeout: 8000 }));

    const name = await screen.findByLabelText('Full name', undefined, { timeout: 8000 });
    fireEvent.change(name, { target: { value: 'Ada Lovelace' } });

    fireEvent.click(screen.getByRole('tab', { name: 'Your data' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Defaults & contact' }));

    expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe('Ada Lovelace');
  });

  it('opens on the tab named in the URL hash', async () => {
    renderSettings('#data');
    expect(await screen.findByRole('heading', { name: 'Your data' }, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Your data' }).getAttribute('aria-selected')).toBe('true');
  });

  it('debounces AI settings writes instead of saving on every keystroke', async () => {
    renderSettings();

    fireEvent.change(await screen.findByLabelText('Provider', undefined, { timeout: 8000 }), { target: { value: 'custom' } });
    const model = await screen.findByLabelText('Model');
    fireEvent.change(model, { target: { value: 'test-model-1' } });

    // The field updates instantly, but nothing has been written yet.
    expect((model as HTMLInputElement).value).toBe('test-model-1');
    expect((await loadAiSettings()).configs.custom?.model ?? '').not.toBe('test-model-1');

    // Shortly after, the debounced write lands with both changes.
    await vi.waitFor(
      async () => {
        const saved = await loadAiSettings();
        expect(saved.provider).toBe('custom');
        expect(saved.configs.custom?.model).toBe('test-model-1');
      },
      { timeout: 3000, interval: 100 },
    );
  });
});
