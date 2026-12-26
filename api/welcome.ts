/**
 * Welcome email for brand-new members: POST /api/welcome
 *
 * Supabase's post-sign-up Auth Hook calls this once per registration, with the new
 * user in the payload. We answer over SMTP (any provider configured by env vars —
 * a Gmail App Password works today; a service on your own domain later, no code
 * change). Browsers cannot speak SMTP and serverless functions cannot host a mail
 * server, so this thin relay is the "SMTP inside the app".
 *
 * Safety shape: a shared secret header gates the endpoint (401 when wrong, so a
 * misconfigured hook is visible in Supabase's logs); every other failure answers
 * 200 with ok:false — a lost welcome mail must never break or delay a sign-up.
 * Unconfigured (no env vars set) it quietly no-ops, so the hook can be enabled
 * before or after the credentials exist.
 */
import { timingSafeEqual } from 'node:crypto';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });

export interface WelcomeRecipient {
  email: string;
  name: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const firstString = (...values: unknown[]): string | null =>
  values.find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim() ?? null;

/**
 * Hook payloads have worn a few shapes across Supabase versions; fish the recipient
 * out of any of them (auth-hook user, database-webhook record, or a plain {email,name}).
 */
export function extractRecipient(payload: unknown): WelcomeRecipient | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  const user = (root.user ?? root.record ?? {}) as Record<string, unknown>;
  const claims = (root.claims ?? {}) as Record<string, unknown>;
  const meta = (user.user_metadata ?? root.user_metadata ?? {}) as Record<string, unknown>;
  const email = firstString(user.email, claims.email, root.email);
  if (!email || !EMAIL_RE.test(email)) return null;
  const name = firstString(meta.full_name, meta.name, user.name, claims.name, root.name);
  return { email, name };
}

const escapeHtml = (value: string) =>
  value.replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

export function buildWelcomeEmail({ name, appUrl }: { name: string | null; appUrl: string }): { subject: string; text: string; html: string } {
  const cleanName = name?.replace(/[<>&"']/g, '').trim() || null;
  const first = cleanName?.split(/\s+/)[0] ?? null;
  const greeting = first ? `Hi ${first},` : 'Hi there,';
  const subject = 'Welcome to SmartResume — your account is ready';
  const text = [
    greeting,
    '',
    'Welcome aboard! Your free SmartResume account is ready. Everything you create',
    'now backs up to the cloud, follows you across phone and laptop, and Premium',
    'templates are unlocked.',
    '',
    'Fastest start:',
    `  Create your first CV:  ${appUrl}/templates`,
    `  Import an existing CV: ${appUrl}/import`,
    `  Borrow a proven structure: ${appUrl}/examples`,
    '',
    'The ten-minute tour: ' + `${appUrl}/guide`,
    '',
    'Free forever for the core tools — no card, no trial trap.',
    '— The SmartResume team',
    '',
    'You are receiving this because a SmartResume account was just created with this',
    'email address. Signing in is all it takes; nothing here needs a reply.',
  ].join('\n');
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#4338ca;padding:22px 28px">
<span style="font-size:20px;font-weight:bold;color:#ffffff;letter-spacing:-0.02em">SmartResume</span>
</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 12px;font-size:17px;font-weight:bold">${escapeHtml(greeting)}</p>
<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#334155">Welcome aboard! Your free SmartResume account is ready &mdash; everything you create now backs up to the cloud, follows you across phone and laptop, and <strong>Premium templates are unlocked</strong>.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 20px">
<tr><td style="background:#4338ca;border-radius:10px">
<a href="${escapeHtml(appUrl)}/templates" style="display:inline-block;padding:12px 22px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">Create your first CV</a>
</td></tr>
</table>
<p style="margin:0 0 6px;font-size:15px;line-height:1.55;color:#334155">Or start another way:</p>
<ul style="margin:0 0 18px;padding-left:20px;font-size:15px;line-height:1.65;color:#334155">
<li><a href="${escapeHtml(appUrl)}/import" style="color:#4338ca">Import an existing CV</a> (PDF, Word, LinkedIn)</li>
<li><a href="${escapeHtml(appUrl)}/examples" style="color:#4338ca">Borrow a proven structure</a> from 50 complete examples</li>
<li><a href="${escapeHtml(appUrl)}/guide" style="color:#4338ca">Take the ten-minute tour</a></li>
</ul>
<p style="margin:0;font-size:14px;line-height:1.55;color:#64748b">Free forever for the core tools &mdash; no card, no trial trap.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e2e8f0">
<p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8">You are receiving this because a SmartResume account was just created with this email address. Just sign in &mdash; nothing here needs a reply. &middot; <a href="${escapeHtml(appUrl)}/privacy" style="color:#94a3b8">Privacy</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
  return { subject, text, html };
}

function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  const hookSecret = process.env.WELCOME_HOOK_SECRET ?? '';
  if (!hookSecret) return json({ ok: false, reason: 'not-configured' });
  if (!secretMatches(request.headers.get('x-hook-secret'), hookSecret)) return json({ ok: false, reason: 'unauthorized' }, 401);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, reason: 'bad-payload' });
  }
  const recipient = extractRecipient(payload);
  if (!recipient) return json({ ok: false, reason: 'no-recipient' });

  const smtpUser = process.env.SMTP_USER ?? '';
  const smtpPass = process.env.SMTP_PASS ?? '';
  if (!smtpUser || !smtpPass) return json({ ok: false, reason: 'smtp-not-configured' });

  try {
    const nodemailer = (await import('nodemailer')).default;
    const port = Number(process.env.SMTP_PORT ?? 587);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    const appUrl = (process.env.APP_URL ?? 'https://smartresumes.vercel.app').replace(/\/$/, '');
    const fromName = (process.env.MAIL_FROM_NAME ?? 'SmartResume').replace(/["\r\n]/g, '');
    const fromAddress = process.env.MAIL_FROM || smtpUser;
    const { subject, text, html } = buildWelcomeEmail({ name: recipient.name, appUrl });
    await transport.sendMail({ from: `"${fromName}" <${fromAddress}>`, to: recipient.email, subject, text, html });
    return json({ ok: true });
  } catch (error) {
    console.error('welcome email failed:', error instanceof Error ? error.message : error);
    return json({ ok: false, reason: 'send-failed' });
  }
}
