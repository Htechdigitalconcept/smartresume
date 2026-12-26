/** The welcome-email endpoint: who it mails, what it says, and that it can never break sign-up. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mailState = vi.hoisted(() => ({
  sent: [] as Array<Record<string, unknown>>,
  fail: false,
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail: async (mail: Record<string, unknown>) => {
        if (mailState.fail) throw new Error('SMTP connection refused');
        mailState.sent.push(mail);
        return { messageId: 'test-message' };
      },
    }),
  },
}));

const { POST, buildWelcomeEmail, extractRecipient } = await import('../api/welcome');

const call = (body: unknown, secret: string | null = 'test-secret') =>
  POST(
    new Request('http://localhost/api/welcome', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(secret ? { 'x-hook-secret': secret } : {}) },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  mailState.sent.length = 0;
  mailState.fail = false;
  process.env.WELCOME_HOOK_SECRET = 'test-secret';
  process.env.SMTP_USER = 'hello@example.com';
  process.env.SMTP_PASS = 'app-password';
  delete process.env.MAIL_FROM;
  delete process.env.APP_URL;
});

afterEach(() => {
  delete process.env.WELCOME_HOOK_SECRET;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
});

describe('extractRecipient', () => {
  it('reads the auth-hook user shape', () => {
    expect(
      extractRecipient({ user: { email: 'ada@example.com', user_metadata: { full_name: 'Ada Lovelace' } } }),
    ).toEqual({ email: 'ada@example.com', name: 'Ada Lovelace' });
  });

  it('reads database-webhook and plain shapes', () => {
    expect(extractRecipient({ record: { email: 'ada@example.com' } })).toEqual({ email: 'ada@example.com', name: null });
    expect(extractRecipient({ email: 'ada@example.com', name: 'Ada' })).toEqual({ email: 'ada@example.com', name: 'Ada' });
    expect(extractRecipient({ claims: { email: 'ada@example.com' } })).toEqual({ email: 'ada@example.com', name: null });
  });

  it('rejects missing or malformed addresses', () => {
    expect(extractRecipient({ user: { email: 'not-an-email' } })).toBeNull();
    expect(extractRecipient({ hello: 'world' })).toBeNull();
    expect(extractRecipient(null)).toBeNull();
    expect(extractRecipient('ada@example.com')).toBeNull();
  });
});

describe('buildWelcomeEmail', () => {
  it('greets by first name and links the starter actions', () => {
    const mail = buildWelcomeEmail({ name: 'Ada Lovelace', appUrl: 'https://smartresumes.vercel.app' });
    expect(mail.subject).toContain('Welcome to SmartResume');
    expect(mail.text).toContain('Hi Ada,');
    expect(mail.text).toContain('https://smartresumes.vercel.app/templates');
    expect(mail.html).toContain('Hi Ada,');
    expect(mail.html).toContain('href="https://smartresumes.vercel.app/import"');
  });

  it('falls back to a plain greeting and neutralises markup in names', () => {
    const anonymous = buildWelcomeEmail({ name: null, appUrl: 'https://x.example' });
    expect(anonymous.text).toContain('Hi there,');
    const hostile = buildWelcomeEmail({ name: '<script>alert(1)</script>', appUrl: 'https://x.example' });
    expect(hostile.html).not.toContain('<script>alert(1)</script>');
    expect(hostile.text).not.toContain('<script>');
  });
});

describe('POST /api/welcome', () => {
  const payload = { user: { email: 'ada@example.com', user_metadata: { full_name: 'Ada Lovelace' } } };

  it('sends a branded welcome to the new member', async () => {
    const res = await call(payload);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(mailState.sent).toHaveLength(1);
    expect(mailState.sent[0]).toMatchObject({ to: 'ada@example.com', from: '"SmartResume" <hello@example.com>' });
    expect(String(mailState.sent[0]!.subject)).toContain('Welcome to SmartResume');
  });

  it('refuses callers without the hook secret', async () => {
    expect((await call(payload, null)).status).toBe(401);
    expect((await call(payload, 'wrong-secret')).status).toBe(401);
    expect(mailState.sent).toHaveLength(0);
  });

  it('no-ops with 200 when nothing is configured, so sign-up is never blocked', async () => {
    delete process.env.SMTP_PASS;
    const res = await call(payload);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: false, reason: 'smtp-not-configured' });

    delete process.env.WELCOME_HOOK_SECRET;
    const res2 = await call(payload, null);
    expect(res2.status).toBe(200);
    await expect(res2.json()).resolves.toEqual({ ok: false, reason: 'not-configured' });
    expect(mailState.sent).toHaveLength(0);
  });

  it('answers 200 (never throws) when SMTP itself fails', async () => {
    mailState.fail = true;
    const res = await call(payload);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: false, reason: 'send-failed' });
  });

  it('ignores payloads with nobody to mail', async () => {
    const res = await call({ hello: 'world' });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: false, reason: 'no-recipient' });
    expect(mailState.sent).toHaveLength(0);
  });
});
