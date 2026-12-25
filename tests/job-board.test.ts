import { describe, expect, it } from 'vitest';
import {
  addContact,
  BOARD_LABELS,
  contactLabel,
  contactsForJob,
  groupJobsByStatus,
  jobsForContact,
  removeContact,
  sortBoardColumn,
  toggleContact,
  updateContact,
  withoutContact,
} from '@/lib/applications';
import { createJob } from '@/lib/model/factory';
import type { ApplicationStatus, JobPosting } from '@/lib/model/schema';
import { preferencesSchema, type Contact } from '@/lib/storage/settings';

const job = (partial: Partial<JobPosting>): JobPosting => createJob(partial);

const CRM = '2026-01-01T00:00:00.000Z';
const contact = (partial: Partial<Contact>): Contact => ({
  id: 'c1',
  name: '',
  role: '',
  company: '',
  email: '',
  phone: '',
  notes: '',
  createdAt: CRM,
  ...partial,
});

describe('board grouping', () => {
  it('groups into every stage column, even empty ones', () => {
    const jobs = [
      job({ title: 'A', status: 'saved' }),
      job({ title: 'B', status: 'applied' }),
      job({ title: 'C', status: 'applied' }),
      job({ title: 'D', status: 'offer' }),
    ];
    const groups = groupJobsByStatus(jobs);
    expect(Object.keys(groups).sort()).toEqual(['applied', 'closed', 'interview', 'offer', 'saved']);
    expect(groups.saved.map((j) => j.title)).toEqual(['A']);
    expect(groups.applied).toHaveLength(2);
    expect(groups.interview).toHaveLength(0);
    expect(groups.offer.map((j) => j.title)).toEqual(['D']);
    expect(groups.closed).toHaveLength(0);
  });

  it('orders columns by closing date (no date last), then most recently updated', () => {
    const jobs = [
      job({ title: 'NoDate', status: 'saved', closingOn: '', updatedAt: '2026-12-20T00:00:00.000Z' }),
      job({ title: 'LateClose', status: 'saved', closingOn: '2026-12-30', updatedAt: '2026-12-21T00:00:00.000Z' }),
      job({ title: 'SoonCloseOld', status: 'saved', closingOn: '2026-12-28', updatedAt: '2026-12-01T00:00:00.000Z' }),
      job({ title: 'SoonCloseNew', status: 'saved', closingOn: '2026-12-28', updatedAt: '2026-12-22T00:00:00.000Z' }),
    ];
    expect(sortBoardColumn(jobs).map((j) => j.title)).toEqual(['SoonCloseNew', 'SoonCloseOld', 'LateClose', 'NoDate']);
    expect(groupJobsByStatus(jobs).saved.map((j) => j.title)).toEqual(['SoonCloseNew', 'SoonCloseOld', 'LateClose', 'NoDate']);
  });

  it('labels every stage for the board headers', () => {
    const stages: ApplicationStatus[] = ['saved', 'applied', 'interview', 'offer', 'closed'];
    for (const s of stages) expect(BOARD_LABELS[s]).toBeTruthy();
    expect(BOARD_LABELS.saved).toBe('Saved');
  });
});

describe('contacts', () => {
  it('adds newest-first with generated id and defaults', () => {
    const first = addContact([], { name: 'Mrs Bello' });
    expect(first.contact.name).toBe('Mrs Bello');
    expect(first.contact.id).not.toBe('');
    expect(first.contact.company).toBe('');
    const second = addContact(first.contacts, { name: 'Mr Eze', role: 'Referrer' });
    expect(second.contacts.map((c) => c.name)).toEqual(['Mr Eze', 'Mrs Bello']);
  });

  it('updates fields without changing identity or creation date', () => {
    const contacts = [contact({ name: 'Mrs Bello' })];
    const updated = updateContact(contacts, 'c1', { role: 'HR Manager', id: 'hacked', createdAt: '2000-01-01T00:00:00.000Z' });
    expect(updated[0]).toMatchObject({ id: 'c1', name: 'Mrs Bello', role: 'HR Manager', createdAt: CRM });
    expect(updateContact(contacts, 'missing', { role: 'X' })).toEqual(contacts);
  });

  it('removes contacts and unlinks them from jobs', () => {
    const contacts = [contact({ id: 'c1', name: 'A' }), contact({ id: 'c2', name: 'B' })];
    expect(removeContact(contacts, 'c1').map((c) => c.id)).toEqual(['c2']);
    const j = job({ title: 'T', contactIds: ['c1', 'c2'] });
    expect(withoutContact(j, 'c1').contactIds).toEqual(['c2']);
    expect(j.contactIds).toEqual(['c1', 'c2']); // original untouched
  });

  it('toggles links and resolves them in link order, skipping deleted contacts', () => {
    const contacts = [contact({ id: 'c1', name: 'A' }), contact({ id: 'c2', name: 'B' })];
    let j = job({ title: 'T' });
    j = toggleContact(j, 'c2');
    j = toggleContact(j, 'c1');
    expect(j.contactIds).toEqual(['c2', 'c1']);
    expect(contactsForJob(j, contacts).map((c) => c.id)).toEqual(['c2', 'c1']);
    j = toggleContact(j, 'c2');
    expect(j.contactIds).toEqual(['c1']);

    const ghost = job({ title: 'G', contactIds: ['gone', 'c1'] });
    expect(contactsForJob(ghost, contacts).map((c) => c.id)).toEqual(['c1']);
    expect(jobsForContact('c1', [j, ghost])).toHaveLength(2);
    expect(jobsForContact('c2', [j, ghost])).toHaveLength(0);
  });

  it('labels contacts readably, with a fallback', () => {
    expect(contactLabel(contact({ name: 'Mrs Bello', role: 'HR Manager', company: 'Acme' }))).toBe('Mrs Bello · HR Manager · Acme');
    expect(contactLabel(contact({ name: 'Mrs Bello' }))).toBe('Mrs Bello');
    expect(contactLabel(contact({}))).toBe('Unnamed contact');
  });

  it('defaults contacts on preferences and contactIds on jobs for older saved data', () => {
    expect(preferencesSchema.parse({}).contacts).toEqual([]);
    expect(createJob({ title: 'T' }).contactIds).toEqual([]);
    const parsed = preferencesSchema.parse({ contacts: [{ id: 'c9', name: 'Saved Person' }] });
    expect(parsed.contacts[0]).toMatchObject({ id: 'c9', name: 'Saved Person', role: '' });
  });
});
