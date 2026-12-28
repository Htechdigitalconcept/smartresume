/**
 * End-to-end test in a real browser: builds the app, serves the production build and
 * walks the main flows, including sync between two devices against a mock Supabase.
 *
 *   npx playwright-core install chromium   (once)
 *   npm run e2e
 *
 * CHROMIUM_PATH / CHROMIUM_ARGS select another Chromium. Failure screenshots go to e2e/.output/.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { startMockSupabase } from './mock-supabase.mjs';

const EMAIL = 'ada@example.com';
const JOB = `We are hiring a Customer Success Manager to lead onboarding and retention for business clients.
Requirements:
- 5 years of experience in customer service or customer success
- Experience managing a team
- Excellent communication skills
- CRM tools such as Salesforce or HubSpot
- Data analysis and reporting in Excel`;

const work = await mkdtemp(join(tmpdir(), 'smartresume-e2e-'));
const output = new URL('./.output/', import.meta.url).pathname;
const mock = await startMockSupabase();
process.env.VITE_SUPABASE_URL = mock.url;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_e2e';
await build({ logLevel: 'error', build: { outDir: join(work, 'site'), emptyOutDir: true } });
const server = await preview({ logLevel: 'error', build: { outDir: join(work, 'site') }, preview: { host: '127.0.0.1', port: 4180 } });
const base = server.resolvedUrls.local[0].replace(/\/$/, '');

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: process.env.CHROMIUM_ARGS?.split(' ').filter(Boolean),
});
const errors = [];

async function device(name, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, locale: 'en-GB', timezoneId: 'Africa/Lagos' });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  // Background probes (AI status, notices, reviews) can be aborted by a fast
  // navigation; Chromium logs those as resource errors, which are not app
  // failures. Real HTTP errors (404 etc.) and JS errors still count.
  // Exceptions: anonymous traffic beacons — until the traffic migration runs
  // on the test project they 404 by design (best-effort reporting), and the
  // app stops sending after the first rejection. Install/support posts 404
  // here too: this static server has no functions, and both are best-effort
  // (their contracts are covered by unit tests).
  page.on(
    'console',
    (m) => {
      if (m.type() !== 'error') return;
      if (/Failed to load resource: net::ERR_(ABORTED|FAILED)/.test(m.text())) return;
      if (/\/(rest\/v1\/rpc\/record_visit|api\/(install|support))$/.test((m.location()?.url ?? '').split('?')[0])) return;
      errors.push(`${name}: ${m.text()}`);
    },
  );
  return page;
}

const laptop = await device('laptop', { width: 1366, height: 860 });
const phone = await device('phone', { width: 390, height: 844 });
let current = laptop;

async function step(title, run) {
  const started = Date.now();
  await run();
  console.log(`✓ ${title} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
}

const go = async (page, path) => {
  current = page;
  await page.goto(base + path);
};
/** Moves around without reloading, so no sync is triggered by a fresh page load. */
const nav = async (page, label) => {
  current = page;
  const back = page.getByRole('link', { name: 'Back to your resumes' });
  if (await back.isVisible()) {
    await back.click();
    await back.waitFor({ state: 'hidden' });
  }
  const menu = page.getByRole('button', { name: 'Open menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label, exact: true }).click();
};
const resumeCards = (page) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Actions for / }) });
const card = (page, id) => resumeCards(page).filter({ has: page.locator(`a[href$="/resumes/${id}"]`) });
const preview_ = (page) => page.locator('svg.resume-page').first();
const openEditor = async (page) => {
  await page.waitForURL(/\/resumes\/[^/]+$/);
  // On a phone the preview is behind a tab; the form is what appears first.
  await page.getByRole('textbox', { name: 'Professional Summary' }).waitFor();
  return new URL(page.url()).pathname.split('/')[2];
};
const eventually = async (check, message, timeout = 20_000) => {
  const end = Date.now() + timeout;
  while (!(await check())) {
    assert.ok(Date.now() < end, message);
    await new Promise((r) => setTimeout(r, 250));
  }
};
const serverHas = (text) => async () => JSON.stringify(await mock.rows()).includes(text);
const download = async (page, item, file) => {
  await page.getByRole('button', { name: 'Download' }).first().click();
  const [event] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: item }).click()]);
  await event.saveAs(join(work, file));
  return join(work, file);
};
const PASSWORD = 'correct-horse-1';
const signIn = async (page, { create = false } = {}) => {
  // Settings opens on the AI tab; #sync deep-links straight to the sync card.
  await go(page, '/settings#sync');
  await page.getByRole('button', { name: 'Sign in or create account' }).click();
  const dialog = page.getByRole('dialog');
  if (create) await dialog.getByRole('tab', { name: 'Create account' }).click();
  await dialog.getByLabel('Email').fill(EMAIL);
  await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await dialog.getByRole('button', { name: create ? 'Create free account' : 'Sign in', exact: true }).click();
  await page.getByText(`Signed in as ${EMAIL}`).waitFor();
  await page.getByText(/Last synced/).waitFor();
};
const syncNow = async (page, outcome) => {
  await nav(page, 'Settings');
  await page.getByRole('tab', { name: /cloud sync/i }).click();
  await page.getByRole('button', { name: 'Sync now' }).click();
  await page.getByText(outcome).waitFor();
};

let resumeId;
let pdf;
try {
  await step('create the sample resume and edit it', async () => {
    await go(laptop, '/');
    await laptop.getByRole('button', { name: /sample resume/i }).click();
    resumeId = await openEditor(laptop);
    const summary = laptop.getByRole('textbox', { name: 'Professional Summary' });
    await summary.fill(`${await summary.inputValue()} Zebra crossing.`);
    await preview_(laptop).getByText('Zebra crossing').first().waitFor();
  });

  await step('download PDF and text', async () => {
    pdf = await download(laptop, /PDF/, 'resume.pdf');
    const txt = await readFile(await download(laptop, /Plain text/, 'resume.txt'), 'utf8');
    assert.match(txt, /Zebra crossing/);
  });

  await step('import the PDF back', async () => {
    await go(laptop, '/import');
    await laptop.locator('#cv-file').setInputFiles(pdf);
    await laptop.getByText('What we found').waitFor();
    await laptop.getByRole('button', { name: 'Create resume' }).click();
    await openEditor(laptop);
    await preview_(laptop).getByText('Zebra crossing').first().waitFor();
  });

  await step('check the resume and read the PDF back', async () => {
    await go(laptop, `/resumes/${resumeId}/check`);
    await laptop.getByRole('img', { name: /Resume health score: \d+ out of 100/ }).waitFor();
    await laptop.getByRole('tab', { name: /read-back/i }).click();
    await laptop.getByRole('button', { name: 'Run the test' }).click();
    await laptop.getByText(/pieces of information were recovered/).waitFor();
  });

  await step('match a job and draft a cover letter', async () => {
    await go(laptop, `/match?resume=${resumeId}`);
    await laptop.getByRole('textbox', { name: 'Job title' }).fill('Customer Success Manager');
    await laptop.getByRole('textbox', { name: 'Company' }).fill('Paystream Africa');
    await laptop.getByRole('textbox', { name: 'Description and requirements' }).fill(JOB);
    await laptop.getByRole('button', { name: 'Save and analyse' }).click();
    await laptop.getByRole('img', { name: /Job match score/ }).waitFor();
    await laptop.getByRole('link', { name: /Write a cover letter/ }).click();
    await laptop.getByRole('button', { name: 'Create draft' }).click();
    await laptop.waitForURL(/\/letters\/(?!new)/);
    await laptop.getByLabel('Company', { exact: true }).waitFor();
  });

  await step('sign in and upload everything', async () => {
    await signIn(laptop, { create: true });
    // Word (.docx) downloads are Premium: available now that we're signed in.
    await go(laptop, `/resumes/${resumeId}`);
    await download(laptop, /Word/, 'resume.docx');
    await eventually(async () => (await mock.rows()).length === 4, 'expected 2 resumes, 1 job and 1 letter on the server');
  });

  await step('a second device signs in and receives it all', async () => {
    await signIn(phone);
    await phone.getByText(/4 downloaded/).waitFor();
    await nav(phone, 'Resumes');
    await resumeCards(phone).nth(1).waitFor();
    assert.equal(await resumeCards(phone).count(), 2);
  });

  await step('an edit on the phone reaches the laptop', async () => {
    await card(phone, resumeId).getByRole('link', { name: /^Edit / }).click();
    await openEditor(phone);
    await phone.getByRole('textbox', { name: 'Professional Summary' }).fill('Edited on the phone today.');
    await eventually(serverHas('Edited on the phone today.'), 'the edit never reached the server');
    await syncNow(laptop, /1 downloaded/);
    await nav(laptop, 'Resumes');
    await card(laptop, resumeId).getByRole('link', { name: /^Edit / }).click();
    await openEditor(laptop);
    await preview_(laptop).getByText('Edited on the phone today.').first().waitFor();
  });

  await step('a deletion on the laptop reaches the phone', async () => {
    await nav(laptop, 'Resumes');
    await laptop.getByText('Saved on this device and synced to your account.').waitFor();
    await resumeCards(laptop).nth(1).waitFor();
    // Delete the imported copy, not the resume edited above.
    const imported = resumeCards(laptop).filter({ hasNot: laptop.locator(`a[href$="/resumes/${resumeId}"]`) });
    await imported.getByRole('button', { name: /^Actions for / }).click();
    await laptop.getByRole('menuitem', { name: 'Delete' }).click();
    // Signed in, the confirmation warns that the deletion travels.
    await laptop.getByRole('alertdialog').getByText(/your account and your other devices/).waitFor();
    await laptop.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await eventually(async () => (await mock.rows()).some((r) => r.kind === 'resume' && r.deleted), 'the deletion never reached the server');
    await syncNow(phone, /1 removed/);
    await nav(phone, 'Resumes');
    await card(phone, resumeId).waitFor();
    assert.equal(await resumeCards(phone).count(), 1);
  });

  await step('delete the cloud copy and sign out', async () => {
    await nav(laptop, 'Settings');
    await laptop.getByRole('tab', { name: /cloud sync/i }).click();
    await laptop.getByRole('button', { name: 'Delete cloud copy' }).click();
    await laptop.getByRole('alertdialog').getByRole('button', { name: 'Delete cloud copy' }).click();
    await laptop.getByRole('button', { name: 'Sign in or create account' }).waitFor();
    assert.deepEqual(await mock.rows(), []);
    await nav(laptop, 'Resumes');
    await card(laptop, resumeId).waitFor();
  });

  await step('tailor a copy without AI, choosing the wording', async () => {
    await go(laptop, `/match?resume=${resumeId}`);
    await laptop.getByRole('button', { name: 'Review a tailored copy' }).click();
    const review = laptop.getByRole('dialog');
    await review.getByRole('radio', { name: /Keep my current summary/ }).check();
    await review.getByRole('button', { name: 'Create tailored copy' }).click();
    assert.notEqual(await openEditor(laptop), resumeId);
    await preview_(laptop).getByText('Edited on the phone today.').first().waitFor();
    assert.equal(await preview_(laptop).getByText('Customer Success Manager').count(), 0, 'the job title was presented as the person’s own');
  });

  await step('tailor a copy with the built-in AI, which invents things', async () => {
    // The hosted built-in AI is Premium: signed in (free while Premium launches) it activates.
    await signIn(laptop);
    const sent = [];
    await laptop.route('**/api/ai', async (route) => {
      if (route.request().method() === 'GET')
        return route.fulfill({ json: { available: true, service: 'gemini', remaining: 9, limit: 15, resetsAt: '2030-01-01T00:00:00.000Z' } });
      const { task, input } = route.request().postDataJSON();
      sent.push(task);
      const answer =
        task === 'summary'
          ? { summaries: ['Manager who served 987654 customers at Zylotronics.'] }
          : { bullets: input.bullets.map((b, i) => ({ improved: i === 0 ? `Proudly ${b}` : `${b} and raised revenue by 73%` })) };
      await route.fulfill({ json: { text: JSON.stringify(answer), remaining: 8 } });
    });
    await go(laptop, `/match?resume=${resumeId}`);
    await laptop.getByText(/sent to Google’s Gemini AI/).waitFor();
    await laptop.getByRole('button', { name: 'Use built-in AI' }).click();
    await laptop.getByText(/are sent to Google’s Gemini AI/).waitFor();
    assert.deepEqual(sent, [], 'text was sent before the user asked for suggestions');
    await laptop.getByRole('button', { name: 'Review a tailored copy' }).click();
    const review = laptop.getByRole('dialog');
    await review.getByText(/Not found in your resume: 987654, Zylotronics/).waitFor();
    assert.ok(await review.getByRole('radio', { name: /Keep my current summary/ }).isChecked());
    await review.getByText(/Not found in your resume: 73%/).first().waitFor();
    assert.ok(await review.getByRole('checkbox', { name: 'Apply to bullet 1' }).isChecked());
    assert.ok(!(await review.getByRole('checkbox', { name: 'Apply to bullet 2' }).isChecked()));
    await review.getByRole('button', { name: 'Create tailored copy' }).click();
    await openEditor(laptop);
    await preview_(laptop).getByText('Proudly').first().waitFor();
    const text = await preview_(laptop).textContent();
    assert.ok(!/73%|987654|Zylotronics/.test(text), 'an invented claim reached the resume');
    await laptop.unroute('**/api/ai');
    await nav(laptop, 'Settings');
    await laptop.getByRole('tab', { name: /cloud sync/i }).click();
    await laptop.getByRole('button', { name: 'Sign out' }).click();
    await laptop.getByRole('button', { name: 'Sign in or create account' }).waitFor();
  });

  await step('say when a saved document cannot be opened', async () => {
    await laptop.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open('smartresume');
          open.onerror = reject;
          open.onsuccess = () => {
            const put = open.result.transaction('resumes', 'readwrite').objectStore('resumes').put({ id: 'damaged', name: 'Damaged' });
            put.onsuccess = () => (open.result.close(), resolve());
          };
        }),
    );
    await go(laptop, '/dashboard');
    await laptop.getByText(/1 resume: damaged/).waitFor();
    await laptop.getByRole('button', { name: 'Remove them' }).click();
    await laptop.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    await laptop.getByText(/1 resume: damaged/).waitFor({ state: 'hidden' });
  });

  await step('try the Premium Test Sprint sample while signed out', async () => {
    await go(laptop, '/test-sprint');
    await laptop.getByRole('heading', { name: /Test Sprint/ }).waitFor();
    await laptop.getByRole('heading', { name: /Choose your career/ }).waitFor();
    await laptop.getByRole('button', { name: '₦270,000' }).click();
    await laptop.getByText(/8% of ₦250,000 is ₦20,000/).waitFor();
    await laptop.getByRole('button', { name: /Sign in free to unlock/ }).click();
    await laptop.getByText(/Full Test Sprint papers are Premium/).waitFor();
    assert.equal(await laptop.getByText(/Question 1 of 12/).count(), 0, 'a signed-out visitor entered a Premium paper');
  });

  await step('open the app offline after one visit', async () => {
    const visitor = await device('visitor', { width: 390, height: 844 });
    await go(visitor, '/');
    await visitor.evaluate(() => navigator.serviceWorker.ready);
    await eventually(() => visitor.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'the service worker never took over');
    await visitor.context().setOffline(true);
    const known = errors.length;
    await go(visitor, '/match');
    // Polled, because waitFor() needs painted frames and some headless browsers pause those.
    await eventually(() => visitor.getByRole('heading', { name: 'Job match' }).isVisible(), 'a page did not open offline');
    await go(visitor, '/');
    await eventually(() => visitor.getByRole('button', { name: /sample resume/i }).isVisible(), 'the start page did not open offline');
    errors.length = known; // requests that need the internet are expected to fail here
    await visitor.context().close();
  });

  assert.deepEqual(errors, [], 'the browser console reported errors');
  console.log('All end-to-end checks passed.');
} catch (error) {
  await mkdir(output, { recursive: true });
  await current.screenshot({ path: join(output, 'failure.png'), fullPage: true }).catch(() => {});
  console.error(error);
  if (errors.length) console.error('Browser errors:\n' + errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
  await mock.close();
  await rm(work, { recursive: true, force: true });
}
