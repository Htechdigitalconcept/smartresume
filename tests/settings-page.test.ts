// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { DialogProvider } from '@/components/ui/confirm';
import { SettingsPage } from '@/features/settings/settings-page';
import { loadAiSettings } from '@/lib/ai/settings';

beforeAll(() => {
  // jsdom has no scrollIntoView; stub it so jump-link clicks are observable.
  (Element.prototype as { scrollIntoView: unknown }).scrollIntoView = vi.fn();
});

afterEach(() => cleanup());

const renderSettings = () =>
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

describe('settings page layout', () => {
  it('renders every section with jump links to reach them', async () => {
    renderSettings();

    expect(await screen.findByRole('heading', { name: 'AI writing assistant' }, { timeout: 8000 })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Defaults' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Your contact details' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Application answers' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Your data' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Help & support' })).toBeTruthy();

    for (const label of ['AI assistant', 'Defaults & contact', 'Your data', 'Privacy', 'Help & support']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    // Each jump target exists in the page.
    for (const id of ['ai', 'defaults', 'data', 'privacy', 'help']) {
      expect(document.getElementById(`settings-${id}`)).toBeTruthy();
    }
  });

  it('jump link scrolls to its section (expanding it first when collapsed)', async () => {
    renderSettings();
    await screen.findByRole('heading', { name: 'Your data' }, { timeout: 8000 });

    const scrollIntoView = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;
    scrollIntoView.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Your data' }));
    expect(screen.queryByRole('button', { name: /Download backup/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Your data' }));
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
    // Collapsed section was re-expanded by the jump.
    expect(screen.getByRole('button', { name: /Download backup/ })).toBeTruthy();
  });

  it('collapses a card to its header and expands it again', async () => {
    renderSettings();

    expect(await screen.findByRole('button', { name: /Download backup/ }, { timeout: 8000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Your data' }));
    expect(screen.queryByRole('button', { name: /Download backup/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Your data' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Expand Your data' }));
    expect(screen.getByRole('button', { name: /Download backup/ })).toBeTruthy();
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
