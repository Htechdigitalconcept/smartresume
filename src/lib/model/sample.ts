/**
 * A fictional example resume for exploring the app and rendering template previews.
 * Every detail is made up; the reserved example.com domain and a dummy number are used.
 */
import { bullet, createResume } from './factory';
import { newId } from './ids';
import type { Resume, Section, TemplateId } from './schema';

export function sampleSections(): Section[] {
  const id = () => newId();
  return [
    {
      id: id(),
      type: 'summary',
      title: 'Professional Summary',
      visible: true,
      content:
        'Operations and customer service lead with 8 years of experience in fintech and retail. Skilled in process improvement, team coaching and reporting, with a record of faster issue resolution and higher customer satisfaction.',
    },
    {
      id: id(),
      type: 'experience',
      title: 'Work Experience',
      visible: true,
      items: [
        {
          id: id(),
          title: 'Customer Operations Lead',
          organization: 'Brightpath Payments',
          location: 'Lagos, Nigeria',
          start: '2022-02',
          end: '',
          current: true,
          bullets: [
            bullet('Lead a team of 9 officers handling about 300 customer enquiries a day by phone, chat and email'),
            bullet('Cut average resolution time from 26 hours to 9 hours by redesigning the escalation process'),
            bullet('Built weekly dashboards in Excel and Power BI that leadership uses to plan staffing'),
          ],
        },
        {
          id: id(),
          title: 'Operations Officer',
          organization: 'Greenfield Stores',
          location: 'Ibadan, Nigeria',
          start: '2018-11',
          end: '2022-01',
          current: false,
          bullets: [
            bullet('Reconciled daily sales across 4 branches, resolving discrepancies within 24 hours'),
            bullet('Trained 15 new staff on point-of-sale procedures and customer care standards'),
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
          field: 'Business Administration',
          school: 'University of Ibadan',
          location: 'Ibadan',
          grade: 'Second Class Upper',
          start: '2014-09',
          end: '2018-08',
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
        { id: id(), name: 'Operations', skills: ['Process improvement', 'Reconciliation', 'Reporting', 'Vendor management'] },
        { id: id(), name: 'Tools', skills: ['Excel', 'Power BI', 'Zendesk', 'Google Workspace'] },
        { id: id(), name: 'People', skills: ['Team leadership', 'Coaching', 'Communication'] },
      ],
    },
    {
      id: id(),
      type: 'certifications',
      title: 'Certifications',
      visible: true,
      items: [{ id: id(), name: 'Certified Customer Service Professional', issuer: 'Example Institute', date: '2023-05', expires: '', credentialId: '', link: '' }],
    },
  ];
}

export function createSampleResume(templateId: TemplateId = 'modern'): Resume {
  return createResume({
    name: 'Sample resume (replace with your details)',
    profile: {
      fullName: 'Amara Okeke',
      headline: 'Customer Operations Lead',
      email: 'amara.okeke@example.com',
      phone: '+234 800 000 0000',
      location: 'Lagos, Nigeria',
      linkedin: 'linkedin.com/in/amara-okeke-example',
    },
    design: { templateId },
    target: { level: 'mid' },
    sections: sampleSections(),
  });
}
