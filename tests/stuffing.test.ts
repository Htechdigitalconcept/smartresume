import { describe, expect, it } from 'vitest';
import { analyzeResume } from '@/lib/ats/analyze';
import { analyzeStuffing } from '@/lib/ats/stuffing';
import { createResume } from '@/lib/model/factory';
import type { Resume } from '@/lib/model/schema';

function resumeWith(skills: string[], bullets: string[], summary = ''): Resume {
  return createResume({
    name: 'Test',
    profile: { fullName: 'Jane Doe', headline: 'Analyst', email: 'jane@example.com' },
    sections: [
      ...(summary ? [{ id: 'sec-sum', type: 'summary', title: 'Professional Summary', visible: true, content: summary }] : []),
      {
        id: 'sec-exp',
        type: 'experience',
        title: 'Work Experience',
        visible: true,
        items: [
          {
            id: 'exp-1',
            title: 'Analyst',
            organization: 'Acme',
            location: 'Lagos',
            start: '2021-01',
            end: '',
            current: true,
            bullets: bullets.map((text, i) => ({ id: `b-${i}`, text })),
          },
        ],
      },
      {
        id: 'sec-skills',
        type: 'skills',
        title: 'Skills',
        visible: true,
        items: [{ id: 'sk-1', name: '', skills }],
      },
    ] as Resume['sections'],
  });
}

const cleanBullets = [
  'Reduced report preparation time from 3 days to 4 hours by automating reconciliations',
  'Trained six new joiners on the filing system within their first month',
  'Resolved 40 customer queries each week, keeping satisfaction above 95%',
];

describe('stuffing guard', () => {
  it('rates a natural resume low risk with no issues', () => {
    const resume = resumeWith(['Excel', 'Reconciliation', 'Filing', 'Customer service', 'Typing', 'Scheduling'], cleanBullets, 'Careful administrator with six years of office experience in Lagos.');
    const report = analyzeStuffing(resume);
    expect(report.risk).toBe('low');
    expect(report.issues).toEqual([]);
  });

  it('flags a keyword repeated through every bullet', () => {
    const bullets = [
      'Built Excel reports for the finance team every Monday',
      'Used Excel to reconcile supplier accounts each month',
      'Shared Excel dashboards with department heads weekly',
      'Checked Excel figures before board meetings',
      'Kept Excel records for audits',
    ];
    const report = analyzeStuffing(resumeWith(['Excel', 'Reporting', 'Filing', 'Typing', 'Scheduling', 'Communication'], bullets));
    expect(report.stats.repeatedTerms).toContainEqual(expect.objectContaining({ count: expect.any(Number) }));
    expect(report.stats.repeatedTerms[0]!.count).toBeGreaterThanOrEqual(4);
    expect(report.issues.map((i) => i.id)).toContain('repeated-terms');
    expect(report.risk).not.toBe('low');
  });

  it('catches the same skill listed under two names', () => {
    const report = analyzeStuffing(resumeWith(['JavaScript', 'JS', 'Excel', 'excel', 'Typing'], cleanBullets));
    expect(report.issues.map((i) => i.id)).toContain('duplicate-skills');
    expect(report.stats.duplicateSkills.length).toBeGreaterThanOrEqual(2);
  });

  it('warns on a bloated skills list, harder past forty', () => {
    const many = Array.from({ length: 30 }, (_, i) => `Skill ${i + 1}`);
    const warn = analyzeStuffing(resumeWith(many, cleanBullets));
    expect(warn.issues.find((i) => i.id === 'skills-bloat')?.severity).toBe('warn');

    const lots = Array.from({ length: 45 }, (_, i) => `Skill ${i + 1}`);
    const high = analyzeStuffing(resumeWith(lots, cleanBullets));
    expect(high.issues.find((i) => i.id === 'skills-bloat')?.severity).toBe('high');
    expect(high.risk).toBe('high');
  });

  it('spots a keyword wall hiding inside a bullet', () => {
    const bullets = ['Handled Excel, Word, PowerPoint, payroll, reconciliation, filing, typing, scheduling and reporting daily for the whole office team'];
    const report = analyzeStuffing(resumeWith(['Excel', 'Typing', 'Filing', 'Scheduling', 'Reporting', 'Communication'], bullets));
    expect(report.issues.map((i) => i.id)).toContain('keyword-wall');
  });

  it('calls out bullets duplicated word for word', () => {
    const report = analyzeStuffing(resumeWith(['Excel', 'Typing', 'Filing', 'Scheduling', 'Reporting', 'Communication'], [cleanBullets[0]!, cleanBullets[1]!, cleanBullets[0]!]));
    const issue = report.issues.find((i) => i.id === 'repeated-phrases');
    expect(issue?.severity).toBe('high');
    expect(report.risk).toBe('high');
  });

  it('flags many listed skills with no evidence behind them', () => {
    const skills = ['Kubernetes', 'Docker', 'Terraform', 'Ansible', 'Jenkins', 'Prometheus', 'Grafana', 'Splunk', 'Kafka', 'Redis', 'Linux', 'Networking'];
    const bullets = ['Answered phone calls and greeted visitors at the front desk', 'Filed supplier invoices in date order every Friday'];
    const report = analyzeStuffing(resumeWith(skills, bullets));
    expect(report.issues.map((i) => i.id)).toContain('unevidenced-skills');
    expect(report.stats.unevidencedSkills.length).toBeGreaterThanOrEqual(8);
  });

  it('feeds the health check: a stuffing risk fails the keywords check', () => {
    const resume = resumeWith(['JavaScript', 'JS', 'Excel', 'excel', 'Typing', 'Filing'], cleanBullets);
    const check = analyzeResume(resume).checks.find((c) => c.id === 'stuffing');
    expect(check?.category).toBe('keywords');
    expect(check?.status).not.toBe('pass');

    const clean = resumeWith(['Excel', 'Typing', 'Filing', 'Scheduling', 'Reporting', 'Communication'], cleanBullets, 'Careful administrator with six years of office experience.');
    expect(analyzeResume(clean).checks.find((c) => c.id === 'stuffing')?.status).toBe('pass');
  });
});
