/** Test data only — never shipped in the app. */
import { bullet, createResume } from '@/lib/model/factory';
import type { Resume, Section } from '@/lib/model/schema';

let n = 0;
const id = () => `fx-${++n}`;

export function sampleSections(): Section[] {
  return [
    {
      id: id(),
      type: 'summary',
      title: 'Professional Summary',
      visible: true,
      content:
        'Software engineer with 5 years of experience building web applications in React, TypeScript and Node.js for fintech products.',
    },
    {
      id: id(),
      type: 'experience',
      title: 'Work Experience',
      visible: true,
      items: [
        {
          id: id(),
          title: 'Senior Software Engineer',
          organization: 'Kọ́là Payments',
          location: 'Lagos, Nigeria',
          start: '2022-03',
          end: '',
          current: true,
          bullets: [
            bullet('Lead a team of 4 engineers delivering the merchant dashboard used by 2,000 businesses'),
            bullet('Reduced API response time by 40% by introducing Redis caching and query optimisation'),
            bullet('Introduced CI/CD pipelines with GitHub Actions, cutting release time from 2 days to 2 hours'),
          ],
        },
        {
          id: id(),
          title: 'Frontend Developer',
          organization: 'Ọlámidé Digital',
          location: 'Ibadan, Nigeria',
          start: '2019-06',
          end: '2022-02',
          current: false,
          bullets: [
            bullet('Built responsive React interfaces for 12 client websites'),
            bullet('Mentored 3 interns on accessibility and testing with Jest'),
          ],
        },
      ],
    },
    {
      id: id(),
      type: 'education',
      title: 'Education',
      visible: true,
      items: [
        {
          id: id(),
          degree: 'B.Sc.',
          field: 'Computer Science',
          school: 'University of Lagos',
          location: 'Lagos',
          grade: 'Second Class Upper',
          start: '2014-09',
          end: '2018-07',
          current: false,
          bullets: [],
        },
      ],
    },
    {
      id: id(),
      type: 'skills',
      title: 'Skills',
      visible: true,
      items: [
        { id: id(), name: 'Languages', skills: ['TypeScript', 'JavaScript', 'SQL', 'Python'] },
        { id: id(), name: 'Frameworks', skills: ['React', 'Node.js', 'Express', 'Tailwind CSS'] },
      ],
    },
    {
      id: id(),
      type: 'projects',
      title: 'Projects',
      visible: true,
      items: [
        {
          id: id(),
          name: 'Owo Tracker',
          role: 'Creator',
          link: 'https://github.com/example/owo',
          technologies: ['React Native', 'SQLite'],
          start: '2023',
          end: '2023',
          current: false,
          bullets: [bullet('Budgeting app that helps users track spending in ₦ with offline storage')],
        },
      ],
    },
    {
      id: id(),
      type: 'certifications',
      title: 'Certifications',
      visible: true,
      items: [
        { id: id(), name: 'AWS Certified Developer – Associate', issuer: 'Amazon Web Services', date: '2023-05', expires: '', credentialId: '', link: '' },
      ],
    },
    {
      id: id(),
      type: 'languages',
      title: 'Languages',
      visible: true,
      items: [
        { id: id(), name: 'English', level: 'Fluent' },
        { id: id(), name: 'Yorùbá', level: 'Native' },
      ],
    },
  ];
}

export function sampleResume(overrides: Partial<Parameters<typeof createResume>[0]> = {}): Resume {
  return createResume({
    name: 'Engineering resume',
    profile: {
      fullName: 'Adébáyọ̀ Olúwaṣeun',
      headline: 'Senior Software Engineer',
      email: 'adebayo@example.com',
      phone: '+234 803 123 4567',
      location: 'Lagos, Nigeria',
      linkedin: 'https://www.linkedin.com/in/adebayo-example',
      github: 'github.com/adebayo-example',
    },
    sections: sampleSections(),
    ...overrides,
  });
}
