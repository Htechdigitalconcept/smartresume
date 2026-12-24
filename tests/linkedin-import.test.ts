import { describe, expect, it } from 'vitest';
import { csvRecords, linkedInToResume, monthYear, parseCsv } from '@/lib/import/linkedin';

const csv = (lines: string[]) => lines.join('\n');

describe('CSV parsing', () => {
  it('handles quoted commas, escaped quotes and embedded newlines', () => {
    const rows = parseCsv('a,b\r\n"x, y","say ""hi""\nsecond line"\r\nplain,2');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"\nsecond line'],
      ['plain', '2'],
    ]);
  });

  it('maps records by normalised header', () => {
    const [record] = csvRecords(csv(['First Name,Last Name', 'Jane,Doe']));
    expect(record).toMatchObject({ 'first name': 'Jane', 'last name': 'Doe' });
  });

  it('converts LinkedIn month dates to YYYY-MM', () => {
    expect(monthYear('Jun 2019')).toBe('2019-06');
    expect(monthYear('September 2024')).toBe('2024-09');
    expect(monthYear('2019-6')).toBe('2019-06');
    expect(monthYear('2019')).toBe('2019');
    expect(monthYear('')).toBe('');
  });
});

describe('LinkedIn export mapping', () => {
  const files = new Map<string, string>([
    [
      'Profile.csv',
      csv([
        'First Name,Last Name,Headline,Summary,Geo Location',
        'Jane,Doe,Accounts Officer,"Experienced accountant.",Lagos Nigeria',
      ]),
    ],
    ['Email Addresses.csv', csv(['Email Address', 'jane@example.com'])],
    ['Phone Numbers.csv', csv(['Phone Number,Phone Type', '+234 800 000 0000,Mobile'])],
    [
      'Position.csv',
      csv([
        'Company Name,Title,Location,Description,Start Date,End Date',
        'Acme,"Senior Accounts Officer",Ikeja,"• Reconciled 200 accounts monthly\n• Cut reporting time by 30%",Jan 2022,',
        'Beta Ltd,Accountant,Lagos,Prepared payroll,Mar 2019,Dec 2021',
      ]),
    ],
    [
      'Education.csv',
      csv(['School Name,Degree Name,Field of Study,Start Date,End Date', 'University of Lagos,B.Sc.,Accounting,2012,2016']),
    ],
    ['Skills.csv', csv(['Name', 'Sage', 'Excel', '"Payroll, VAT"'])],
    [
      'Certifications.csv',
      csv(['Name,Issuing Organization,Issue Date', 'ICAN Foundation,ICAN,May 2021']),
    ],
    ['Languages.csv', csv(['Name,Proficiency', 'English,Professional working proficiency', 'Yoruba,Native or bilingual proficiency'])],
  ]);

  const { report } = linkedInToResume(files);
  const resume = report.resume;

  it('builds the profile from Profile, Email and Phone files', () => {
    expect(resume.profile).toMatchObject({
      fullName: 'Jane Doe',
      headline: 'Accounts Officer',
      email: 'jane@example.com',
      phone: '+234 800 000 0000',
    });
  });

  it('maps positions to experience with bullets, dates and current flag', () => {
    const section = resume.sections.find((s) => s.type === 'experience');
    expect(section?.type).toBe('experience');
    if (section?.type !== 'experience') return;
    expect(section.items).toHaveLength(2);
    expect(section.items[0]).toMatchObject({ title: 'Senior Accounts Officer', organization: 'Acme', start: '2022-01', current: true });
    expect(section.items[0]!.bullets.map((b) => b.text)).toEqual([
      'Reconciled 200 accounts monthly',
      'Cut reporting time by 30%',
    ]);
    expect(section.items[1]).toMatchObject({ organization: 'Beta Ltd', start: '2019-03', end: '2021-12', current: false });
  });

  it('maps education, skills, certifications and languages', () => {
    const byType = Object.fromEntries(resume.sections.map((s) => [s.type, s]));
    expect(byType.education?.type).toBe('education');
    if (byType.education?.type === 'education') {
      expect(byType.education.items[0]).toMatchObject({ school: 'University of Lagos', degree: 'B.Sc.', field: 'Accounting' });
    }
    if (byType.skills?.type === 'skills') {
      expect(byType.skills.items[0]!.skills).toContain('Sage');
      expect(byType.skills.items[0]!.skills).toContain('Payroll');
      expect(byType.skills.items[0]!.skills).toContain('VAT');
    }
    if (byType.certifications?.type === 'certifications') {
      expect(byType.certifications.items[0]).toMatchObject({ name: 'ICAN Foundation', issuer: 'ICAN', date: '2021-05' });
    }
    if (byType.languages?.type === 'languages') {
      expect(byType.languages.items.map((i) => i.name)).toEqual(['English', 'Yoruba']);
    }
    expect(report.detected).toContain('Professional Summary');
  });
});
