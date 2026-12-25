import { describe, expect, it } from 'vitest';
import { computePaye, formatNaira, taxOnTaxable } from '@/lib/tax/paye';

describe('Nigeria PAYE bands (Tax Act 2025, from January 2026)', () => {
  it('taxes the first ₦800,000 at zero, then 15/18/21/23/25%', () => {
    expect(taxOnTaxable(0)).toBe(0);
    expect(taxOnTaxable(800_000)).toBe(0);
    expect(taxOnTaxable(3_000_000)).toBe(330_000);
    expect(taxOnTaxable(5_000_000)).toBe(690_000);
    expect(taxOnTaxable(12_000_000)).toBe(1_950_000);
    expect(taxOnTaxable(25_000_000)).toBe(4_680_000);
    expect(taxOnTaxable(50_000_000)).toBe(10_430_000);
    expect(taxOnTaxable(60_000_000)).toBe(12_930_000);
  });

  it('minimum wage pays no PAYE once pension and NHF come off', () => {
    const result = computePaye({ grossMonthly: 70_000, pensionRate: 0.08, includeNhf: true, annualRent: 0 });
    expect(result.taxableAnnual).toBe(751_800);
    expect(result.taxAnnual).toBe(0);
    expect(result.netMonthly).toBe(62_650);
  });

  it('applies rent relief at 20% capped at ₦500,000', () => {
    const result = computePaye({ grossMonthly: 400_000, pensionRate: 0.08, includeNhf: false, annualRent: 4_000_000 });
    expect(result.rentRelief).toBe(500_000);
    expect(result.taxableAnnual).toBe(3_916_000);
    expect(result.taxAnnual).toBe(494_880);
    expect(result.netMonthly).toBe(326_760);
    expect(result.marginalRate).toBe(0.18);
    expect(result.effectiveRate).toBeCloseTo(0.1031, 3);
  });

  it('matches the worked example: ₦400k gross, 8% pension, NHF, ₦1.5m rent', () => {
    const result = computePaye({ grossMonthly: 400_000, pensionRate: 0.08, includeNhf: true, annualRent: 1_500_000 });
    expect(result.rentRelief).toBe(300_000);
    expect(result.taxAnnual).toBe(509_280);
    expect(result.netMonthly).toBe(315_560);
    expect(result.bands.filter((b) => b.taxableInBand > 0).map((b) => b.label)).toEqual([
      'First ₦800,000',
      'Next ₦2.2m (up to ₦3m)',
      'Next ₦9m (up to ₦12m)',
    ]);
  });

  it('clamps nonsense inputs to zero instead of producing negative pay', () => {
    const result = computePaye({ grossMonthly: -50_000, pensionRate: 2, includeNhf: false, annualRent: -1 });
    expect(result.grossAnnual).toBe(0);
    expect(result.netMonthly).toBe(0);
    expect(result.effectiveRate).toBe(0);
  });

  it('formats naira with thousand separators', () => {
    expect(formatNaira(315_560)).toBe('₦315,560');
    expect(formatNaira(0)).toBe('₦0');
  });
});
