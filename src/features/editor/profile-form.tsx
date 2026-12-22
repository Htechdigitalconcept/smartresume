import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/form';
import { newId } from '@/lib/model/ids';
import type { Profile } from '@/lib/model/schema';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ProfileForm({ profile, onChange }: { profile: Profile; onChange: (patch: Partial<Profile>) => void }) {
  const [more, setMore] = useState(() => Boolean(profile.timezone || profile.workAuthorization || profile.availability || profile.extras.length));
  const field = (key: Exclude<keyof Profile, 'extras'>, label: string, extra: Partial<Parameters<typeof TextField>[0]> = {}) => (
    <TextField label={label} value={profile[key]} onValue={(v) => onChange({ [key]: v })} {...extra} />
  );
  const emailError = profile.email && !EMAIL_OK.test(profile.email.trim()) ? 'Check the email address.' : undefined;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {field('fullName', 'Full name', { autoComplete: 'name', placeholder: 'e.g. Ada Obi' })}
        {field('headline', 'Professional title', { placeholder: 'e.g. Accountant, Software Engineer' })}
        {field('email', 'Email', { type: 'email', autoComplete: 'email', error: emailError })}
        {field('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
        {field('location', 'Location', { placeholder: 'City, Country' })}
        {field('linkedin', 'LinkedIn', { placeholder: 'linkedin.com/in/you' })}
        {field('github', 'GitHub', { placeholder: 'github.com/you' })}
        {field('portfolio', 'Portfolio', { placeholder: 'your-portfolio.com' })}
        {field('website', 'Website', { className: 'sm:col-span-2' })}
      </div>

      {!more ? (
        <Button variant="link" size="inline" onClick={() => setMore(true)}>
          Add time zone, work authorisation or other details
        </Button>
      ) : (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">
            Useful for remote or international roles. Leave out age, gender, marital status and religion unless an employer requires them.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {field('timezone', 'Time zone', { placeholder: 'e.g. WAT (UTC+1)' })}
            {field('availability', 'Availability', { placeholder: 'e.g. Available for remote work' })}
            {field('workAuthorization', 'Work authorisation', { placeholder: 'e.g. Right to work in the UK', className: 'sm:col-span-2' })}
          </div>
          {profile.extras.map((extra, i) => (
            <div key={extra.id} className="flex items-end gap-2">
              <TextField
                label="Label"
                value={extra.label}
                className="w-1/3"
                onValue={(label) => onChange({ extras: profile.extras.map((e, j) => (j === i ? { ...e, label } : e)) })}
              />
              <TextField
                label="Value"
                value={extra.value}
                className="flex-1"
                onValue={(value) => onChange({ extras: profile.extras.map((e, j) => (j === i ? { ...e, value } : e)) })}
              />
              <Button variant="ghost" size="icon" aria-label="Remove detail" onClick={() => onChange({ extras: profile.extras.filter((_, j) => j !== i) })}>
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => onChange({ extras: [...profile.extras, { id: newId(), label: '', value: '' }] })}>
            <Plus /> Add detail
          </Button>
        </div>
      )}
    </div>
  );
}
