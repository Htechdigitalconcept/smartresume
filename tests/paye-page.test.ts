// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { PayePage } from '@/features/paye/paye-page';

afterEach(() => cleanup());

const renderPaye = (entry = '/paye') =>
  render(createElement(MemoryRouter, { initialEntries: [entry] }, createElement(PayePage)));

describe('PAYE checker page', () => {
  it('turns gross pay into take-home with pension, NHF and rent relief', async () => {
    renderPaye();
    expect(screen.getByText(/Enter your gross monthly pay/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Gross monthly pay/), { target: { value: '400000' } });
    fireEvent.change(screen.getByLabelText(/Annual rent paid/), { target: { value: '1500000' } });

    expect(await screen.findAllByText(/₦315,560/)).toHaveLength(2);
    expect(screen.getByText(/How the tax builds up/)).toBeTruthy();
    expect(screen.getByText(/₦509,280 \/year/)).toBeTruthy();
    expect(screen.getByText(/net monthly, after PAYE and pension/)).toBeTruthy();
  });

  it('prefills gross pay from the tracker take-home link', async () => {
    renderPaye('/paye?gross=250000');
    expect((screen.getByLabelText(/Gross monthly pay/) as HTMLInputElement).value).toBe('250000');
    // ₦250k gross, 8% pension, NHF on, no rent declared → ₦200,188 take-home.
    expect(await screen.findAllByText(/₦200,188/)).toHaveLength(2);
  });
});
