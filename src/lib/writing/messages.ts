/**
 * Ready-to-send follow-up, thank-you, and application messages built from the
 * user's resume and tracked job details. Works offline without AI.
 */
import { formatDay } from '@/lib/applications';
import type { JobPosting, Resume } from '@/lib/model/schema';

export type MessageKind = 'follow-up' | 'thank-you' | 'apply';

export const MESSAGE_LABELS: Record<MessageKind, string> = {
  'follow-up': 'Follow up',
  'thank-you': 'Thank you',
  apply: 'Send CV / WhatsApp',
};

export interface ApplicationMessage {
  subject: string;
  body: string;
}

export function buildApplicationMessage(kind: MessageKind, job: JobPosting, resume?: Resume): ApplicationMessage {
  const name = resume?.profile.fullName.trim() || 'Your Name';
  const email = resume?.profile.email.trim() || '';
  const phone = resume?.profile.phone.trim() || '';
  const role = job.title.trim() || 'the role';
  const company = job.company.trim() || 'your team';
  const appliedDate = job.appliedOn ? ` on ${formatDay(job.appliedOn)}` : '';
  const signOff = [name, email, phone].filter(Boolean).join('\n');

  if (kind === 'follow-up') {
    return {
      subject: `Following up: ${role} application`,
      body: [
        `Hello Hiring Team,`,
        '',
        `I hope you're doing well. I applied for the ${role} position at ${company}${appliedDate}, and I'm writing to follow up and reaffirm my interest in the role.`,
        '',
        `Please let me know if there is any additional information I can share to support my application. I look forward to hearing from you.`,
        '',
        `Best regards,`,
        signOff,
      ].join('\n'),
    };
  }

  if (kind === 'thank-you') {
    return {
      subject: `Thank you — ${role} interview`,
      body: [
        `Hello,`,
        '',
        `Thank you for taking the time to speak with me about the ${role} role at ${company}. I enjoyed learning more about the team and the work ahead.`,
        '',
        `Our conversation made me even more excited about the opportunity to contribute. Please reach out if you need any extra details or references.`,
        '',
        `Best regards,`,
        signOff,
      ].join('\n'),
    };
  }

  const headline = resume?.profile.headline.trim();
  const intro = headline ? `I'm a ${headline} applying for` : `I'd like to apply for`;
  return {
    subject: `Application: ${role} — ${name}`,
    body: [
      `Hello,`,
      '',
      `${intro} the ${role} role at ${company}. I've attached my CV for your review.`,
      '',
      `I'd be glad to discuss how my background fits what you're looking for. Thank you for your time and consideration.`,
      '',
      `Best regards,`,
      signOff,
    ].join('\n'),
  };
}

/** Build a mailto: URL that opens the user's email client with the draft prefilled. */
export function mailtoUrl(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
