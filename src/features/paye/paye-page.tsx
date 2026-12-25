import { Calculator } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Callout, Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Switch, TextField } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { computePaye, formatNaira } from '@/lib/tax/paye';

const amount = (value: string): number => {
  const n = Number(value.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const percent = (rate: number): string => `${Math.round(rate * 1000) / 10}%`;

/**
 * Gross-to-net PAYE estimate under the Nigeria Tax Act 2025 (from January 2026).
 * Opened from the tracker when an offer is recorded (?gross=350000), otherwise
 * straight from the nav. Pure client-side — nothing leaves the device.
 */
export function PayePage() {
  useDocumentTitle('PAYE checker');
  const [params] = useSearchParams();
  const [gross, setGross] = useState(() => params.get('gross') ?? '');
  const [pensionPct, setPensionPct] = useState('8');
  const [includeNhf, setIncludeNhf] = useState(true);
  const [rent, setRent] = useState('');

  const grossMonthly = amount(gross);
  const result = computePaye({
    grossMonthly,
    pensionRate: amount(pensionPct) / 100,
    includeNhf,
    annualRent: amount(rent),
  });
  const hasGross = result.grossAnnual > 0;

  const rows: { label: string; value: string }[] = hasGross
    ? [
        { label: 'Gross pay', value: `${formatNaira(grossMonthly)} /month` },
        { label: `Pension (${pensionPct || '0'}%)`, value: `− ${formatNaira(result.pensionAnnual / 12)}` },
        ...(includeNhf ? [{ label: 'NHF (2.5%)', value: `− ${formatNaira(result.nhfAnnual / 12)}` }] : []),
        { label: 'PAYE', value: `− ${formatNaira(result.payeMonthly)}` },
        ...(result.rentRelief > 0 ? [{ label: 'Rent relief (per year)', value: formatNaira(result.rentRelief) }] : []),
        { label: 'Chargeable income (per year)', value: formatNaira(result.taxableAnnual) },
        { label: 'Effective tax rate', value: percent(result.effectiveRate) },
        { label: 'Top marginal band', value: percent(result.marginalRate) },
      ]
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Nigerian PAYE checker"
        description="Turn a gross offer into true take-home under the Nigeria Tax Act 2025 (from January 2026): the first ₦800,000 a year is tax-free, then 15–25% bands after pension, NHF and rent relief."
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={Calculator} title="Your pay" description="Use the gross figure from the offer — the one before any deductions." />
          <CardBody className="space-y-4">
            <TextField
              label="Gross monthly pay (₦)"
              type="number"
              min="0"
              value={gross}
              onValue={setGross}
              placeholder="e.g. 400000"
            />
            <TextField
              label="Pension contribution (%)"
              type="number"
              min="0"
              value={pensionPct}
              onValue={setPensionPct}
              hint="Most employers deduct 8% of pensionable pay. Set 0 if the offer already quotes your take-home."
            />
            <Switch
              label="National Housing Fund (NHF)"
              description="2.5% of gross pay, deducted before tax."
              checked={includeNhf}
              onCheckedChange={setIncludeNhf}
            />
            <TextField
              label="Annual rent paid (₦, optional)"
              type="number"
              min="0"
              value={rent}
              onValue={setRent}
              placeholder="e.g. 1500000"
              hint="20% of rent you actually pay comes off before tax, capped at ₦500,000. Leave blank if you don't pay rent."
            />
            <p className="text-xs text-slate-500">
              Self-employed? The same bands apply to your chargeable income — enter as “pension” whatever you pay
              into a pension yourself.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your take-home" description="What actually lands in your account each month." />
          <CardBody className="space-y-4">
            {hasGross ? (
              <>
                <div>
                  <p className="text-3xl font-extrabold tracking-tight text-slate-900">
                    {formatNaira(result.netMonthly)}
                    <span className="ml-1.5 text-sm font-medium text-slate-500">/month take-home</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatNaira(result.netAnnual)} a year after pension{includeNhf ? ', NHF' : ''} and PAYE.
                  </p>
                </div>
                <dl className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <dt className="text-slate-600">{row.label}</dt>
                      <dd className="font-medium whitespace-nowrap text-slate-900">{row.value}</dd>
                    </div>
                  ))}
                </dl>
                {result.taxableAnnual > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">How the tax builds up</h3>
                    <table className="mt-2 w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-slate-500 uppercase">
                          <th className="py-1 font-medium">Band</th>
                          <th className="py-1 text-right font-medium">Taxable</th>
                          <th className="py-1 text-right font-medium">Rate</th>
                          <th className="py-1 text-right font-medium">Tax</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.bands
                          .filter((band) => band.taxableInBand > 0)
                          .map((band) => (
                            <tr key={band.label} className="border-t border-slate-100">
                              <td className="py-1.5 text-slate-700">{band.label}</td>
                              <td className="py-1.5 text-right whitespace-nowrap text-slate-700">{formatNaira(band.taxableInBand)}</td>
                              <td className="py-1.5 text-right text-slate-700">{percent(band.rate)}</td>
                              <td className="py-1.5 text-right font-medium whitespace-nowrap text-slate-900">{formatNaira(band.taxInBand)}</td>
                            </tr>
                          ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-200 font-semibold">
                          <td className="py-1.5">Total PAYE</td>
                          <td className="py-1.5 text-right whitespace-nowrap">{formatNaira(result.taxableAnnual)}</td>
                          <td />
                          <td className="py-1.5 text-right whitespace-nowrap">{formatNaira(result.taxAnnual)} /year</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500">
                Enter your gross monthly pay to see your true take-home.
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      {hasGross && (
        <Callout tone="info" title="Negotiating? Say it this way">
          <p>
            “{formatNaira(result.netMonthly)} net monthly, after PAYE and pension” — on a {formatNaira(grossMonthly)}{' '}
            gross. Quoting the net figure people actually compare stops offers being quietly trimmed by deductions
            later.
          </p>
        </Callout>
      )}

      <Callout tone="info" title="Estimate only — not tax advice">
        <p>
          Bands under the Nigeria Tax Act 2025 from 1 January 2026: first ₦800,000 at 0%, then 15% to ₦3m, 18% to
          ₦12m, 21% to ₦25m, 23% to ₦50m and 25% above. Pension, NHF and rent relief (20% of rent paid, capped at
          ₦500,000) reduce chargeable income first. Your employer's payroll applies the rules to your actual pay
          structure, and allowances treated differently can shift the result.
        </p>
      </Callout>
    </div>
  );
}
