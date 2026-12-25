/**
 * Nigerian PAYE estimate under the Nigeria Tax Act 2025, effective 1 January 2026:
 * the first ₦800,000 of chargeable income is tax-free, then 15/18/21/23/25% bands.
 * Pension (typically 8%) and NHF (2.5%) contributions, plus rent relief
 * (20% of rent actually paid, capped at ₦500,000), reduce chargeable income
 * before the bands. An estimate for negotiation — payroll applies the rules
 * to actual pay; this is not tax advice.
 */

export interface PayeBand {
  /** band size in naira (Infinity for the top band) */
  width: number;
  label: string;
  /** 0–1 */
  rate: number;
}

export const PAYE_BANDS: PayeBand[] = [
  { width: 800_000, label: 'First ₦800,000', rate: 0 },
  { width: 2_200_000, label: 'Next ₦2.2m (up to ₦3m)', rate: 0.15 },
  { width: 9_000_000, label: 'Next ₦9m (up to ₦12m)', rate: 0.18 },
  { width: 13_000_000, label: 'Next ₦13m (up to ₦25m)', rate: 0.21 },
  { width: 25_000_000, label: 'Next ₦25m (up to ₦50m)', rate: 0.23 },
  { width: Number.POSITIVE_INFINITY, label: 'Above ₦50m', rate: 0.25 },
];

export const NHF_RATE = 0.025;
export const RENT_RELIEF_RATE = 0.2;
export const RENT_RELIEF_CAP = 500_000;

/** Tax on an annual chargeable income, in naira (rounded). */
export function taxOnTaxable(taxableAnnual: number): number {
  let remaining = Math.max(0, taxableAnnual);
  let tax = 0;
  for (const band of PAYE_BANDS) {
    const inBand = Math.min(remaining, band.width);
    tax += inBand * band.rate;
    remaining -= inBand;
    if (remaining <= 0) break;
  }
  return Math.round(tax);
}

export interface PayeInput {
  /** gross pay per month, in naira */
  grossMonthly: number;
  /** employee pension contribution as a share of gross (typically 8%) */
  pensionRate: number;
  /** include the 2.5% National Housing Fund contribution */
  includeNhf: boolean;
  /** annual rent actually paid, in naira (0 = none declared) */
  annualRent: number;
}

export interface PayeBandLine extends PayeBand {
  taxableInBand: number;
  taxInBand: number;
}

export interface PayeResult {
  grossAnnual: number;
  pensionAnnual: number;
  nhfAnnual: number;
  rentRelief: number;
  taxableAnnual: number;
  taxAnnual: number;
  netAnnual: number;
  netMonthly: number;
  payeMonthly: number;
  /** tax as a share of gross pay, 0–1 */
  effectiveRate: number;
  /** rate applying to the topmost naira of chargeable income */
  marginalRate: number;
  bands: PayeBandLine[];
}

const nonNegative = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function computePaye(input: PayeInput): PayeResult {
  const grossMonthly = nonNegative(input.grossMonthly);
  const grossAnnual = Math.round(grossMonthly * 12);
  const pensionRate = Math.min(0.5, Math.max(0, nonNegative(input.pensionRate)));
  const pensionAnnual = Math.round(grossAnnual * pensionRate);
  const nhfAnnual = input.includeNhf ? Math.round(grossAnnual * NHF_RATE) : 0;
  const rentRelief = Math.round(Math.min(nonNegative(input.annualRent) * RENT_RELIEF_RATE, RENT_RELIEF_CAP));
  const taxableAnnual = Math.max(0, grossAnnual - pensionAnnual - nhfAnnual - rentRelief);
  const taxAnnual = taxOnTaxable(taxableAnnual);
  const netAnnual = grossAnnual - pensionAnnual - nhfAnnual - taxAnnual;

  let remaining = taxableAnnual;
  let marginalRate = 0;
  const bands: PayeBandLine[] = PAYE_BANDS.map((band) => {
    const taxableInBand = Math.max(0, Math.min(remaining, band.width));
    remaining -= taxableInBand;
    if (taxableInBand > 0) marginalRate = band.rate;
    return { ...band, taxableInBand, taxInBand: Math.round(taxableInBand * band.rate) };
  });

  return {
    grossAnnual,
    pensionAnnual,
    nhfAnnual,
    rentRelief,
    taxableAnnual,
    taxAnnual,
    netAnnual,
    netMonthly: Math.round(netAnnual / 12),
    payeMonthly: Math.round(taxAnnual / 12),
    effectiveRate: grossAnnual > 0 ? taxAnnual / grossAnnual : 0,
    marginalRate,
    bands,
  };
}

/** "₦315,560" formatting for display. */
export const formatNaira = (amount: number): string => `₦${Math.round(amount).toLocaleString('en-US')}`;
