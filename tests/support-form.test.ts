// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const submitSupportMessage = vi.fn();

vi.mock('@/lib/support', async (importOriginal) => {
  const actual = await importOriginal<typeof SupportModule>();
  return {
    ...actual,
    submitSupportMessage: (...args: unknown[]) => submitSupportMessage(...args),
  };
});

import { SupportForm } from '@/features/support/support-form';
import type * as SupportModule from '@/lib/support';

afterEach(() => cleanup());

describe('support form', () => {
  it('prefills name/email from the account and sends the message', async () => {
    submitSupportMessage.mockResolvedValue({ status: 'ok' });
    render(createElement(SupportForm, { defaultName: 'Adaeze Obi', defaultEmail: 'ada@example.com' }));

    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Adaeze Obi');
    expect((screen.getByLabelText('Email for a reply') as HTMLInputElement).value).toBe('ada@example.com');
    expect((screen.getByRole('button', { name: /Send message/ }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'The download button does nothing.' } });
    fireEvent.click(screen.getByRole('button', { name: /Send message/ }));

    expect(await screen.findByText(/Message sent — thank you/)).toBeTruthy();
    expect(submitSupportMessage).toHaveBeenCalledWith({
      name: 'Adaeze Obi',
      email: 'ada@example.com',
      message: 'The download button does nothing.',
    });
    // The message box clears after sending; name/email stay for a follow-up.
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toBe('');
  });

  it('shows the server-side reason when sending fails', async () => {
    submitSupportMessage.mockResolvedValue({ status: 'error', message: 'You’re offline — reconnect and try again in a moment.' });
    render(createElement(SupportForm, { defaultName: '', defaultEmail: '' }));

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Funmi' } });
    fireEvent.change(screen.getByLabelText('Email for a reply'), { target: { value: 'funmi@example.com' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Help please.' } });
    fireEvent.click(screen.getByRole('button', { name: /Send message/ }));

    expect(await screen.findByText(/You’re offline/)).toBeTruthy();
  });
});
