/** Contacts address book: add/edit/delete, linked to applications. */

import { Plus, Trash2, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Textarea, TextField } from '@/components/ui/form';
import { addContact, contactLabel, jobLabel, jobsForContact, updateContact } from '@/lib/applications';
import { type JobPosting } from '@/lib/model/schema';
import { type Contact } from '@/lib/storage/settings';
import { errorMessage } from '@/lib/utils';
const CONTACT_BLANK = { name: '', role: '', company: '', email: '', phone: '', notes: '' };

export function ContactsManager({
  contacts,
  jobs,
  onChange,
  onDelete,
}: {
  contacts: Contact[];
  jobs: JobPosting[];
  onChange: (next: Contact[]) => Promise<void>;
  onDelete: (contact: Contact) => void;
}) {
  const [form, setForm] = useState(CONTACT_BLANK);
  const [editingId, setEditingId] = useState('');
  const confirm = useConfirm();
  const set = (key: keyof typeof CONTACT_BLANK) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const handleDelete = async (c: Contact) => {
    const linked = jobsForContact(c.id, jobs).length;
    const ok = await confirm({
      title: 'Delete this contact?',
      description: `${contactLabel(c)}${linked ? ` will also be unlinked from ${linked} application${linked === 1 ? '' : 's'}` : ''}. This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (ok) onDelete(c);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      if (editingId) {
        await onChange(updateContact(contacts, editingId, form));
        toast.success('Contact updated.');
      } else {
        await onChange(addContact(contacts, form).contacts);
        toast.success('Contact added.');
      }
      setForm(CONTACT_BLANK);
      setEditingId('');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const edit = (c: Contact) => {
    setEditingId(c.id);
    setForm({ name: c.name, role: c.role, company: c.company, email: c.email, phone: c.phone, notes: c.notes });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          icon={Users}
          title={editingId ? 'Edit contact' : 'Add a contact'}
          description="Recruiters, hiring managers, referrers — anyone you may need to chase or thank. Link contacts to applications from each job's Details."
        />
        <CardBody>
          <form onSubmit={(e) => void submit(e)} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="Name" value={form.name} onValue={set('name')} placeholder="e.g. Mrs Bello" />
              <TextField label="Role" value={form.role} onValue={set('role')} placeholder="e.g. HR Manager" />
              <TextField label="Company" value={form.company} onValue={set('company')} placeholder="e.g. Acme Nigeria Ltd" />
              <TextField label="Email" type="email" value={form.email} onValue={set('email')} placeholder="name@company.com" />
              <TextField label="Phone" type="tel" value={form.phone} onValue={set('phone')} placeholder="0803…" />
            </div>
            <Field label="Notes">
              {(a11y) => <Textarea {...a11y} rows={2} value={form.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="e.g. Met at the Ikeja office; prefers email" />}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" disabled={!form.name.trim()}>
                <Plus /> {editingId ? 'Save changes' : 'Add contact'}
              </Button>
              {editingId && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditingId('');
                    setForm(CONTACT_BLANK);
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`Your contacts (${contacts.length})`} description="Saved on this device and included in backups, like everything else." />
        <CardBody>
          {contacts.length === 0 ? (
            <EmptyState icon={Users} title="No contacts yet">
              Add the first person above — for example the recruiter who called you — then link them to the application so their
              name is right there when you follow up.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {contacts.map((c) => {
                const linkedJobs = jobsForContact(c.id, jobs);
                const reach = [c.email, c.phone].filter(Boolean).join(' · ');
                return (
                  <li key={c.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">{contactLabel(c)}</p>
                      {reach && <p className="text-[13px] text-slate-500">{reach}</p>}
                      {c.notes && <p className="mt-0.5 text-sm text-slate-600">{c.notes}</p>}
                      <p className="mt-0.5 text-xs text-slate-400">
                        {linkedJobs.length ? `Linked: ${linkedJobs.map(jobLabel).join(' · ')}` : 'Not linked to any application yet'}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => edit(c)}>
                      Edit
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${contactLabel(c)}`} onClick={() => void handleDelete(c)}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
