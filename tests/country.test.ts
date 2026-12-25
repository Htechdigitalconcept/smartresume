// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { CountryCard } from '@/features/check/check-page';
import { createSampleResume } from '@/lib/model/sample';
import { countryFlags } from '@/lib/target/country';
import type { Resume, TargetCountry } from '@/lib/model/schema';

afterEach(() => cleanup());

const aimed = (country: TargetCountry, mutate?: (r: Resume) => void): Resume => {
  const resume = createSampleResume('modern');
  resume.target = { ...resume.target, country };
  mutate?.(resume);
  return resume;
};

const messages = (resume: Resume) => countryFlags(resume).map((f) => f.message);

describe('Japa mode flags', () => {
  it('flags personal-detail extras in Nigeria and abroad, with different advice', () => {
    const withDob = (country: TargetCountry) =>
      aimed(country, (r) => {
        r.profile.extras = [{ id: 'e1', label: 'Date of birth', value: '1 May 1998' }];
      });
    expect(messages(withDob('NG'))).toContainEqual(expect.stringMatching(/Drop “Date of birth”/));
    expect(messages(withDob('US'))).toContainEqual(expect.stringMatching(/Remove “Date of birth”.*United States/));
    expect(messages(withDob('UK'))).toContainEqual(expect.stringMatching(/Remove “Date of birth”.*United Kingdom/));
  });

  it('asks Nigerian graduates for their NYSC status, and stops once it is set', () => {
    const unset = aimed('NG', (r) => {
      r.profile.nysc = '';
      r.sections = [];
    });
    expect(messages(unset)).toContainEqual(expect.stringMatching(/Add your NYSC status/));

    const set = aimed('NG', (r) => {
      r.profile.nysc = 'serving';
      r.sections = [];
    });
    expect(messages(set).join(' ')).not.toMatch(/NYSC status/);
  });

  it('never asks about NYSC outside Nigeria', () => {
    const uk = aimed('UK', (r) => {
      r.profile.nysc = '';
      r.sections = [];
      r.design = { ...r.design, paperSize: 'a4' };
    });
    expect(messages(uk).join(' ')).not.toMatch(/NYSC/);
  });

  it('flags a local-format phone for foreign markets only', () => {
    const local = (country: TargetCountry) =>
      aimed(country, (r) => {
        r.profile.phone = '08031234567';
      });
    expect(messages(local('UK'))).toContainEqual(expect.stringMatching(/internationally/));
    expect(messages(local('NG')).join(' ')).not.toMatch(/internationally/);
  });

  it('flags the wrong paper size for the market', () => {
    const usA4 = aimed('US', (r) => {
      r.design = { ...r.design, paperSize: 'a4' };
    });
    expect(messages(usA4)).toContainEqual(expect.stringMatching(/expect Letter/));

    const usLetter = aimed('US', (r) => {
      r.design = { ...r.design, paperSize: 'letter' };
    });
    expect(messages(usLetter).join(' ')).not.toMatch(/Paper is set to/);
  });

  it('a clean Nigerian CV has no flags', () => {
    const clean = aimed('NG', (r) => {
      r.profile.nysc = 'completed';
      r.profile.phone = '08031234567';
      r.profile.extras = [];
      r.design = { ...r.design, paperSize: 'a4' };
    });
    expect(countryFlags(clean)).toEqual([]);
  });
});

describe('Japa mode card', () => {
  it('shows the flags for the target country and reports switch changes', () => {
    const onCountryChange = vi.fn();
    const resume = aimed('US', (r) => {
      r.profile.extras = [{ id: 'e1', label: 'Date of birth', value: '1 May 1998' }];
      r.design = { ...r.design, paperSize: 'a4' };
    });
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(CountryCard, { resume, onCountryChange }),
      ),
    );
    expect(screen.getByText(/Japa mode — market fit/)).toBeTruthy();
    expect(screen.getByText(/Remove “Date of birth”/)).toBeTruthy();
    expect(screen.getByText(/expect Letter/)).toBeTruthy();
    expect(screen.getByText(/Leave out/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Target country'), { target: { value: 'UK' } });
    expect(onCountryChange).toHaveBeenCalledWith('UK');
  });
});
