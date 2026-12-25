// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { BulletBankPage } from '@/features/bullets/bullet-bank-page';
import { BulletLibrary } from '@/features/bullets/bullet-library';
import { normalize } from '@/lib/writing/bullet-bank';
import { buildBulletLibrary } from '@/lib/writing/bullet-library';

afterEach(() => cleanup());

const LIBRARY = buildBulletLibrary();

const renderLibrary = (bankedTexts: ReadonlySet<string> = new Set(), onSave = vi.fn()) =>
  render(
    createElement(
      MemoryRouter,
      null,
      createElement(BulletLibrary, { bankedTexts, onSave }),
    ),
  );

describe('bullet library UI', () => {
  it('shows library bullets with counts, then narrows by search words and category', async () => {
    renderLibrary();
    expect(await screen.findByText(/Showing 228 of 228 bullet examples/)).toBeTruthy();
    expect(screen.getByText(/Reconciled 200\+ supplier accounts/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search library bullets'), { target: { value: 'discord 85,000' } });
    await waitFor(() => expect(screen.getByText(/Showing 1 of 228 bullet examples/)).toBeTruthy());
    expect(screen.getByText(/Discord community from 2,000 to 85,000/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search library bullets'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Web3 \(20\)/ }));
    await waitFor(() => expect(screen.getByText(/Showing 20 of 228 bullet examples/)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Clear filters/ }));
    await waitFor(() => expect(screen.getByText(/Showing 228 of 228 bullet examples/)).toBeTruthy());
  });

  it('saves a bullet to the bank and reflects already-banked state', async () => {
    const onSave = vi.fn();
    const { rerender } = renderLibrary(new Set(), onSave);
    await screen.findByText(/Reconciled 200\+ supplier accounts/);

    const saveButtons = screen.getAllByRole('button', { name: /^Save$/ });
    expect(saveButtons.length).toBeGreaterThan(0);
    fireEvent.click(saveButtons[0]!);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0]).toMatchObject({ exampleId: 'accountant' });

    // Once banked (normalized text), the same row shows the banked state instead.
    rerender(
      createElement(
        MemoryRouter,
        null,
        createElement(BulletLibrary, {
          bankedTexts: new Set([normalize(LIBRARY[0]!.text)]),
          onSave,
        }),
      ),
    );
    expect(await screen.findByRole('button', { name: /Already in your bank/ })).toBeTruthy();
  });
});

describe('bullet bank page tabs', () => {
  it('switches from My Bullet Bank to the Bullet Library', async () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(BulletBankPage),
      ),
    );
    const libraryTab = await screen.findByRole('tab', { name: /Bullet Library/ }, { timeout: 8000 });
    fireEvent.click(libraryTab);
    expect(await screen.findByLabelText('Search library bullets')).toBeTruthy();
    expect(screen.getByText(/Reconciled 200\+ supplier accounts/)).toBeTruthy();
  });
});
