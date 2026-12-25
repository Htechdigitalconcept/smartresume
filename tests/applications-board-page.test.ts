// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ApplicationsPage } from '@/features/applications/applications-page';
import { DialogProvider } from '@/components/ui/confirm';
import { createJob } from '@/lib/model/factory';
import { deleteJob, listJobs, saveJob } from '@/lib/storage/repo';
import { defaultPreferences, savePreferences, type Contact } from '@/lib/storage/settings';

const BELLO: Contact = {
  id: 'c-bello',
  name: 'Mrs Bello',
  role: 'HR Manager',
  company: 'Acme Ltd',
  email: 'bello@acme.ng',
  phone: '',
  notes: 'Prefers email',
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(async () => {
  localStorage.clear();
  const jobs = await listJobs();
  await Promise.all(jobs.map((j) => deleteJob(j.id)));
  await savePreferences({ ...defaultPreferences(), contacts: [BELLO] });
});

afterEach(() => cleanup());

const renderPage = () =>
  render(
    createElement(
      MemoryRouter,
      null,
      createElement(DialogProvider, null, createElement(ApplicationsPage)),
    ),
  );

describe('tracker board view', () => {
  it('moves a job between columns via its stage menu, then links a contact in Details', async () => {
    await saveJob(createJob({ title: 'Accountant', company: 'Acme Ltd', status: 'saved' }));
    renderPage();

    expect(await screen.findByText('Accountant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Board/ }));
    const savedColumn = await screen.findByRole('region', { name: 'Saved' });
    expect(within(savedColumn).getByText('Accountant')).toBeTruthy();

    fireEvent.change(within(savedColumn).getByLabelText(/Stage of/), { target: { value: 'applied' } });
    const appliedColumn = await screen.findByRole('region', { name: 'Applied' });
    await waitFor(() => expect(within(appliedColumn).getByText('Accountant')).toBeTruthy());
    expect(within(savedColumn).queryByText('Accountant')).toBeNull();

    // Expand the card in the board and link Mrs Bello from Details.
    fireEvent.click(within(appliedColumn).getByRole('button', { name: /^Details/ }));
    const chip = await within(appliedColumn).findByRole('button', { name: /Mrs Bello/ });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip);
    await waitFor(() => expect(chip.getAttribute('aria-pressed')).toBe('true'));

    // Back in list view the card summary names the linked contact.
    fireEvent.click(screen.getByRole('button', { name: /^List/ }));
    await waitFor(() => expect(screen.getByText(/with Mrs Bello/)).toBeTruthy());
  });
});

describe('contacts tab', () => {
  it('lists contacts with link status and adds new ones from the form', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: /Contacts/ }));

    expect(await screen.findByText(/Mrs Bello/)).toBeTruthy();
    expect(screen.getByText(/Not linked to any application yet/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mr Eze' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Referrer' } });
    fireEvent.click(screen.getByRole('button', { name: /Add contact/ }));

    await waitFor(() => expect(screen.getByText(/Mr Eze/)).toBeTruthy());
    expect(screen.getByText(/Your contacts \(2\)/)).toBeTruthy();
  });
});

describe('tracker board responsiveness', () => {
  it('hides empty stage columns on small screens and stacks expanded Details fields', async () => {
    await saveJob(createJob({ title: 'Accountant', company: 'Acme Ltd', status: 'saved' }));
    renderPage();
    expect(await screen.findByText('Accountant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Board/ }));
    const savedColumn = await screen.findByRole('region', { name: 'Saved' });
    // Empty stages are collapsed away below md (shown again from md up).
    expect(screen.getByRole('region', { name: 'Offer' }).className).toContain('hidden');

    // Expanded in a board column, the editor fields stack in one column.
    fireEvent.click(within(savedColumn).getByRole('button', { name: /^Details/ }));
    await within(savedColumn).findByLabelText('Job title');
    expect(savedColumn.querySelector('.sm\\:grid-cols-2')).toBeNull();
  });

  it('caps the list grid at viewport width so long titles truncate instead of overflowing', async () => {
    await saveJob(
      createJob({
        title: 'vProxify is hiring a Remote Senior WordPress Developer to join their growing distributed team',
        company: '',
        status: 'saved',
      }),
    );
    renderPage();
    const title = await screen.findByText(/vProxify is hiring/);
    // A bare `grid` sizes its implicit column to the widest card (this title),
    // pushing the card past a phone screen. grid-cols-1 (minmax(0,1fr)) caps it.
    expect(title.closest('ul')?.className).toContain('grid-cols-1');
    expect(title.closest('ul')?.className).toContain('md:grid-cols-2');
  });
});

describe('tracker list search', () => {
  it('filters applications by title or company as you type', async () => {
    await saveJob(createJob({ title: 'Accountant', company: 'Acme Ltd', status: 'applied' }));
    await saveJob(createJob({ title: 'Teacher', company: 'Bright School', status: 'applied' }));
    renderPage();

    expect(await screen.findByText('Accountant')).toBeTruthy();
    expect(screen.getByText('Teacher')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search applications'), { target: { value: 'bright' } });
    await waitFor(() => expect(screen.queryByText('Accountant')).toBeNull());
    expect(screen.getByText('Teacher')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search applications'), { target: { value: 'zzzznomatch' } });
    await waitFor(() => expect(screen.getByText('No applications match your search.')).toBeTruthy());
  });
});

describe('tracker salary fields and stats', () => {
  it('records advertised/expected/offered pay and summarises the pipeline', async () => {
    await saveJob(
      createJob({
        title: 'Accountant',
        company: 'Acme Ltd',
        status: 'applied',
        appliedOn: '2020-01-01',
        followUpOn: '2020-01-05',
        advertisedSalary: '₦300k–400k/month',
        expectedSalary: '₦450k/month',
      }),
    );
    await saveJob(
      createJob({
        title: 'Designer',
        company: 'Beta Studio',
        status: 'offer',
        appliedOn: '2020-01-02',
        offeredSalary: '₦450k/month',
      }),
    );
    renderPage();

    expect(await screen.findByText('Accountant')).toBeTruthy();
    // Analytics-lite strip: 2 sent, 1 reached interview/offer (50%), 1 overdue follow-up.
    expect(screen.getByText('Reached interview')).toBeTruthy();
    expect(screen.getByText('1 (50%)')).toBeTruthy();
    expect(screen.getByText('Follow-ups overdue')).toBeTruthy();
    expect(screen.getByText('Highest offer')).toBeTruthy();
    expect(screen.getByText('₦450k/month')).toBeTruthy();
    // Offered pay also shows in the card summary line.
    expect(screen.getByText(/offered ₦450k\/month/)).toBeTruthy();

    // Details exposes the three pay fields with their saved values (one set per card).
    for (const button of screen.getAllByRole('button', { name: /Details/ })) fireEvent.click(button);
    const values = (label: string) => screen.getAllByLabelText(label).map((el) => (el as HTMLInputElement).value);
    expect(values('Advertised pay')).toContain('₦300k–400k/month');
    expect(values('Your expected pay')).toContain('₦450k/month');
    expect(values('Offered pay')).toContain('₦450k/month');
  });
});

describe('tracker take-home hook', () => {
  it('links a parseable offer to the PAYE checker with the amount prefilled', async () => {
    await saveJob(
      createJob({ title: 'Designer', company: 'Beta Studio', status: 'offer', offeredSalary: '₦450k/month' }),
    );
    renderPage();
    expect(await screen.findByText('Designer')).toBeTruthy();
    const link = screen.getByRole('link', { name: /Take-home check/ });
    expect(link.getAttribute('href')).toBe('/paye?gross=450000');
  });
});
