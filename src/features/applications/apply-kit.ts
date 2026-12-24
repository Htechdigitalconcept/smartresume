/**
 * One-click "Apply kit": the CV and cover letter for one application, plus a
 * checklist text file, zipped with honest role/company file names — ready to
 * attach to a job portal or send by email.
 */
import { downloadBytes, exportDocument, exportFileName } from '@/lib/export';
import type { CoverLetter, JobPosting, Resume } from '@/lib/model/schema';
import { buildDocument } from '@/lib/templates/document';
import { buildLetterDocument } from '@/lib/writing/letter';
import { formatDay } from '@/lib/applications';

const slug = (text: string): string =>
  text
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');

export function letterPlainText(letter: CoverLetter, name: string): string {
  return [
    [letter.hiringManager, letter.company, letter.companyAddress].map((l) => l.trim()).filter(Boolean).join('\n'),
    letter.greeting.trim(),
    ...letter.paragraphs.map((p) => p.trim()).filter(Boolean),
    letter.signOff.trim(),
    name.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function applyKitChecklist(job: JobPosting, hasLetter: boolean): string {
  const lines = [
    'APPLICATION CHECKLIST',
    '',
    `Role: ${job.title || '—'}`,
    `Company: ${job.company || '—'}`,
    job.url ? `Advert: ${job.url}` : '',
    job.closingOn ? `Closing date: ${formatDay(job.closingOn)}` : '',
    job.appliedOn ? `Applied on: ${formatDay(job.appliedOn)}` : '',
    job.followUpOn ? `Follow up on: ${formatDay(job.followUpOn)}` : '',
    '',
    'In this kit:',
    '  [x] CV (PDF)',
    hasLetter ? '  [x] Cover letter (PDF + text)' : '  [ ] Cover letter — none linked to this application',
    '',
    'Before you submit:',
    '  [ ] CV is tailored to this advert (headline, summary and skills)',
    '  [ ] File names include your name and the role',
    '  [ ] Advert saved in SmartCV for interview prep',
    job.notes ? `\nNotes:\n${job.notes}` : '',
  ];
  return lines.filter((l) => l !== '').join('\n') + '\n';
}

export async function downloadApplyKit(job: JobPosting, resume: Resume, letter?: CoverLetter): Promise<string> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const person = resume.profile.fullName.trim() || resume.name;
  const role = job.title.trim() || 'Job';

  const cvPdf = await exportDocument(buildDocument(resume), resume.design, 'pdf');
  zip.file(exportFileName(person, `${role} CV`, 'pdf'), cvPdf);

  if (letter) {
    const letterModel = buildLetterDocument(letter, resume, new Date().toLocaleDateString('en-GB'));
    const letterPdf = await exportDocument(letterModel, resume.design, 'pdf');
    zip.file(exportFileName(person, `${role} Cover Letter`, 'pdf'), letterPdf);
    zip.file(
      exportFileName(person, `${role} Cover Letter`, 'txt'),
      letterPlainText(letter, resume.profile.fullName.trim()),
    );
  }

  zip.file('Application-checklist.txt', applyKitChecklist(job, Boolean(letter)));

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const fileName = `${slug(person) || 'Resume'}_${slug(job.company.trim() || role)}_Application_Kit.zip`;
  downloadBytes(bytes, fileName, 'application/zip');
  return fileName;
}
