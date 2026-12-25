import { Link } from 'react-router';
import { Field, Input, Select } from '@/components/ui/form';
import { useStored } from '@/hooks/use-stored';
import { CAREER_LEVELS, TARGET_COUNTRIES, type CareerLevel, type Target, type TargetCountry } from '@/lib/model/schema';
import { listJobs } from '@/lib/storage/repo';
import { COUNTRY_LABELS } from '@/lib/target/country';

export const LEVEL_LABELS: Record<CareerLevel, string> = {
  student: 'Student',
  entry: 'Entry level / recent graduate',
  mid: 'Mid-level',
  senior: 'Senior',
  lead: 'Lead / manager',
  executive: 'Executive',
  'career-change': 'Changing career',
};

export const INDUSTRIES = [
  'Accounting and finance',
  'Administration',
  'Banking',
  'Customer service',
  'Education',
  'Engineering',
  'Healthcare',
  'Hospitality',
  'Human resources',
  'Information technology',
  'Legal',
  'Logistics and supply chain',
  'Manufacturing',
  'Marketing and communications',
  'NGO and development',
  'Oil and gas',
  'Sales',
  'Telecommunications',
];

export function TargetForm({ target, onChange }: { target: Target; onChange: (patch: Partial<Target>) => void }) {
  const jobs = useStored(['jobs'], listJobs);
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Used by the writing assistant and the ATS check to tailor suggestions. It does not appear on your resume.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Target job title">
          {(a11y) => <Input {...a11y} value={target.role} onChange={(e) => onChange({ role: e.target.value })} placeholder="e.g. Data Analyst" />}
        </Field>
        <Field label="Industry">
          {(a11y) => (
            <>
              <Input {...a11y} list="industries" value={target.industry} onChange={(e) => onChange({ industry: e.target.value })} placeholder="e.g. Banking" />
              <datalist id="industries">
                {INDUSTRIES.map((i) => (
                  <option key={i} value={i} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Career level">
          {(a11y) => (
            <Select {...a11y} value={target.level} onChange={(e) => onChange({ level: e.target.value as Target['level'] })}>
              <option value="">Not set</option>
              {CAREER_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {LEVEL_LABELS[level]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Target country (Japa mode)" hint="Tailors the market-fit guidance in Resume check. It does not appear on your resume.">
          {(a11y) => (
            <Select {...a11y} value={target.country} onChange={(e) => onChange({ country: e.target.value as TargetCountry })}>
              {TARGET_COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {COUNTRY_LABELS[country]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Job description"
          hint={
            !jobs.data?.length ? (
              <>
                Add one on the{' '}
                <Link to="/match" className="font-medium text-brand-700 underline">
                  Job match
                </Link>{' '}
                page.
              </>
            ) : undefined
          }
        >
          {(a11y) => (
            <Select {...a11y} value={target.jobId} onChange={(e) => onChange({ jobId: e.target.value })}>
              <option value="">None</option>
              {jobs.data?.map((job) => (
                <option key={job.id} value={job.id}>
                  {[job.title, job.company].filter(Boolean).join(' · ') || 'Untitled job'}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </div>
  );
}
