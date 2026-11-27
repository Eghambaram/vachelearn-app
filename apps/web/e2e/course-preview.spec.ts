import { expect, test, type Page } from '@playwright/test';
import {
  activate,
  apiPost,
  createAccount,
  expectNoAxeViolations,
  grantRole,
  signIn,
  tenantWithAdmin,
  uniqueEmail,
} from './real-users';

/*
 * The course preview on the real API (Slice 3.5c; spec §6 AC "reorder persists and is reflected in preview order;
 * broken asset shows recoverable error in preview"; D-137, D-138): a Tenant Admin reorders in Content and the preview
 * follows; text renders as text; a link opens its https address; a video that cannot play shows a recoverable error
 * with "Try again" and "Fix in Content"; a document opens through the asset route. A Branch Admin previews read-only.
 * Runs at desktop width and at 360 px (Playwright projects).
 */

const PDF = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n';
// Passes the API's content check (an MP4 header) but holds no playable media: the browser refuses it — a broken file.
const MP4 = [
  0,
  0,
  0,
  0x18,
  ...Buffer.from('ftypisom'),
  0,
  0,
  2,
  0,
  ...Buffer.from('isomiso2'),
  0,
  0,
  0,
  8,
  ...Buffer.from('free'),
];

type Outline = {
  version: number;
  modules: { id: string; lessons: { id: string; title: string }[] }[];
};

/** Uploads a file from inside the signed-in page (as the lesson panel does) and returns the asset id. */
async function upload(
  page: Page,
  kind: 'video' | 'document',
  name: string,
  type: string,
  bytes: number[],
) {
  return page.evaluate(
    async ({ kind, name, type, bytes }) => {
      const me = (await (await fetch('/api/v1/auth/me')).json()) as { csrfToken: string };
      const form = new FormData();
      form.append('file', new File([new Uint8Array(bytes)], name, { type }));
      const res = await fetch(`/api/v1/assets?kind=${kind}`, {
        method: 'POST',
        headers: { 'x-csrf-token': me.csrfToken },
        body: form,
      });
      return ((await res.json()) as { id: string }).id;
    },
    { kind, name, type, bytes },
  );
}

const lessonsInPreview = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Lessons in this course' })
    .getByRole('link')
    .allTextContents();

test('the preview follows the saved order; a broken file is a recoverable error; a Branch Admin previews it', async ({
  page,
}) => {
  test.slow();
  const { slug, admin } = await tenantWithAdmin(page, 'preview');
  await activate(page, admin);
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  expect(
    (await apiPost(page, '/branches', { code: 'PUN', name: 'Pune', timezone: 'Asia/Kolkata' }))
      .status,
  ).toBe(201);
  const branchAdmin = createAccount(uniqueEmail('ba'), 'Pune Admin (Demo)');
  grantRole(branchAdmin, 'branch_admin', slug, 'PUN');
  const created = await apiPost(page, '/courses', { title: 'Lockout tagout (Demo)' });
  expect(created.status).toBe(201);
  const courseId = (created.body as { id: string }).id;
  const draft = `/courses/${courseId}/draft`;

  // The outline, through the API (the editor itself is covered by course-content.spec.ts).
  let outline = (await page.evaluate(
    async (path) => (await fetch(`/api/v1${path}/content`)).json(),
    draft,
  )) as Outline;
  const change = async (path: string, body: Record<string, unknown>, method?: 'PATCH') => {
    const res = await apiPost(
      page,
      `${draft}${path}`,
      { version: outline.version, ...body },
      method,
    );
    expect(res.status, path).toBeLessThan(300);
    outline = res.body as unknown as Outline;
    return outline;
  };
  const lessonId = (title: string) =>
    outline.modules.flatMap((m) => m.lessons).find((l) => l.title === title)!.id;
  await change('/modules', { title: 'Prepare' });
  await change('/modules', { title: 'Practise' });
  const [prepare, practise] = outline.modules.map((m) => m.id);
  await change(`/modules/${prepare}/lessons`, { title: 'Why isolate', type: 'text' });
  await change(`/modules/${prepare}/lessons`, { title: 'Regulation', type: 'link' });
  await change(`/modules/${practise}/lessons`, { title: 'Walkthrough', type: 'video' });
  await change(`/modules/${practise}/lessons`, { title: 'Permit form', type: 'document' });
  await change(
    `/lessons/${lessonId('Why isolate')}`,
    { body: '## Hazards\n\nStored energy can move.\n<script>alert(1)</script>\n\n- Lock\n- Tag' },
    'PATCH',
  );
  await change(`/lessons/${lessonId('Regulation')}`, { url: 'https://example.com/loto' }, 'PATCH');
  const video = await upload(page, 'video', 'walk.mp4', 'video/mp4', MP4);
  await change(`/lessons/${lessonId('Walkthrough')}`, { assetId: video }, 'PATCH');
  const pdf = await upload(page, 'document', 'permit.pdf', 'application/pdf', [
    ...Buffer.from(PDF),
  ]);
  await change(`/lessons/${lessonId('Permit form')}`, { assetId: pdf }, 'PATCH');

  // Reorder in Content, then the preview shows the new order (spec §6 AC).
  await page.goto(`/admin/courses/${courseId}/content`);
  await page.getByRole('button', { name: 'Move Regulation up' }).click();
  await expect(page.locator('#outline-announcer')).toHaveText(
    'Regulation moved to position 1 of 2.',
  );
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Preview' })
    .click();
  await expect(page).toHaveURL(new RegExp(`/admin/courses/${courseId}/preview$`));
  await expect(page.getByText('Preview: progress is not recorded.')).toBeVisible();
  expect(await lessonsInPreview(page)).toEqual([
    '1.1Regulation',
    '1.2Why isolate',
    '2.1Walkthrough',
    '2.2Permit form',
  ]);

  // The first lesson: a link, opened in a new tab, host shown.
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1.1 Regulation');
  const open = page.getByRole('link', { name: 'Open example.com (opens in a new tab)' });
  await expect(open).toHaveAttribute('href', 'https://example.com/loto');
  await expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  await expectNoAxeViolations(page);

  // Next: text, rendered as text.
  await page.getByRole('link', { name: 'Next: Why isolate' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1.2 Why isolate');
  // Moving on names the lesson in the tab title and moves focus to its heading (UX review 3.5c).
  await expect(page).toHaveTitle(/^1\.2 Why isolate · Preview · Lockout tagout \(Demo\)/);
  await expect(page.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(page.getByRole('heading', { level: 3, name: 'Hazards' })).toBeVisible();
  await expect(page.getByText('<script>alert(1)</script>')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: /^Lock$/ })).toBeVisible();

  // The video: once the video job has marked it ready, the browser cannot play it — a recoverable error.
  await page.getByRole('link', { name: 'Next: Walkthrough' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('2.1 Walkthrough');
  const problem = page.getByRole('alert').filter({ hasText: 'The video could not be loaded.' });
  await expect(async () => {
    const processing = page.getByText('The video is still being processed.');
    if (await processing.isVisible()) await page.getByRole('button', { name: 'Try again' }).click();
    await expect(problem).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await problem.getByRole('button', { name: 'Try again' }).click();
  await expect(problem).toBeVisible();
  await expect(problem.getByRole('button', { name: 'Try again' })).toBeFocused();
  await expectNoAxeViolations(page);

  // The document: opens through the asset route, which checks access and redirects to a short-lived link.
  await page.getByRole('link', { name: 'Next: Permit form' }).click();
  const doc = page.getByRole('link', { name: 'Open permit.pdf (opens in a new tab)' });
  await expect(doc).toHaveAttribute('href', `/api/v1/assets/${pdf}/content`);
  expect(
    (await page.request.get(`/api/v1/assets/${pdf}/content`, { maxRedirects: 0 })).status(),
  ).toBe(302);

  // "Fix in Content" opens that lesson's panel.
  await page.getByRole('link', { name: 'Previous: Walkthrough' }).click();
  await expect(async () => {
    await expect(problem).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await problem.getByRole('link', { name: 'Fix in Content' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit lesson: Walkthrough' })).toBeVisible();
  // Opened once: the address drops ?edit=, so a reload shows the outline without the panel.
  await expect(page).toHaveURL(new RegExp(`/admin/courses/${courseId}/content$`));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Edit Walkthrough' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A Branch Admin previews the same order, read-only: no "Fix in Content" (D-137, D-138).
  await page.context().clearCookies();
  await activate(page, branchAdmin);
  await signIn(page, branchAdmin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  await page.goto(`/admin/courses/${courseId}/preview?lesson=${lessonId('Walkthrough')}`);
  await expect(page.getByText('Preview: progress is not recorded.')).toBeVisible();
  expect(await lessonsInPreview(page)).toEqual([
    '1.1Regulation',
    '1.2Why isolate',
    '2.1Walkthrough',
    '2.2Permit form',
  ]);
  await expect(problem).toBeVisible();
  await expect(page.getByRole('link', { name: 'Fix in Content' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // A lesson no longer in the draft: the first lesson, with a note.
  await page.goto(`/admin/courses/${courseId}/preview?lesson=0190f0a0-0000-7000-8000-000000000000`);
  await expect(
    page.getByText('That lesson is no longer in this draft.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1.1 Regulation');
});
