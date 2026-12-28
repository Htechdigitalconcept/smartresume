/** Add/edit dialog for a tracked application. */

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea, TextField } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { moveTo, STATUS_LABELS } from '@/lib/applications';
import { createJob } from '@/lib/model/factory';
import { APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/model/schema';
import { saveJob } from '@/lib/storage/repo';
import { errorMessage } from '@/lib/utils';
import { changeJob, type Library } from './tracker-shared';
const blank = { title: '', company: '', description: '', url: '', closingOn: '', advertisedSalary: '', status: 'applied' as ApplicationStatus };

export function AddDialog({
  open,
  onOpenChange,
  library,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library: Library;
  initial?: Partial<typeof blank>;
}) {
  const [form, setForm] = useState(() => (initial ? { ...blank, ...initial, status: 'saved' as ApplicationStatus } : blank));
  const set = (values: Partial<typeof blank>) => setForm((f) => ({ ...f, ...values }));

  const add = async () => {
    try {
      const { status, ...details } = form;
      const job = await saveJob(createJob(details));
      await changeJob(job.id, (j) => moveTo(j, status, library.resumes, library.letters), library);
      setForm(blank);
      onOpenChange(false);
      toast.success('Application added');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Add an application">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <TextField label="Job title" value={form.title} onValue={(title) => set({ title })} placeholder="e.g. Accounts Officer" />
        <TextField label="Company" value={form.company} onValue={(company) => set({ company })} placeholder="e.g. Acme Nigeria Ltd" />
        <Field label="Stage">
          {(a11y) => (
            <Select {...a11y} value={form.status} onChange={(e) => set({ status: e.target.value as ApplicationStatus })}>
              {APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="Closing date (optional)" type="date" value={form.closingOn} onValue={(closingOn) => set({ closingOn })} />
          <TextField label="Application URL (optional)" type="url" value={form.url} onValue={(url) => set({ url })} placeholder="https://…" />
          <TextField label="Advertised pay (optional)" value={form.advertisedSalary} onValue={(advertisedSalary) => set({ advertisedSalary })} placeholder="e.g. ₦300k–400k/month" />
        </div>
        <Field label="Job advert (optional)" hint="Needed for matching and interview prep.">
          {(a11y) => <Textarea {...a11y} rows={4} value={form.description} onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!form.title.trim() && !form.company.trim()}>
            Add
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
