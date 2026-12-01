import { expect, test, type Page } from '@playwright/test';
import { activate, apiPost, expectNoAxeViolations, signIn, tenantWithAdmin } from './real-users';

/*
 * Publishing on the real API (Slice 3.6b; spec §6 AC "publishing creates a stable version number and records
 * publisher/time", "editing published course creates new draft", "archived course cannot receive new enrollments";
 * D-140–D-142): the checklist names what is missing and links to it; a complete draft is published as version 1 after
 * a confirmation; "Edit course" opens a new draft; version 2 joins the history; archive and restore take a reason.
 * Runs at desktop width and at 360 px (Playwright projects).
 */

type Outline = { version: number; modules: { id: string; lessons: { id: string }[] }[] };

async function draftVersion(page: Page, courseId: string) {
  return page.evaluate(async (id) => {
    const course = (await (await fetch(`/api/v1/courses/${id}`)).json()) as {
      draft: { version: number } | null;
    };
    return course.draft!.version;
  }, courseId);
}

test('publish version 1 from the checklist, edit, publish version 2, then archive and restore', async ({
  page,
}) => {
  test.slow();
  const { admin } = await tenantWithAdmin(page, 'publish');
  await activate(page, admin);
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });

  // A course with content but no summary or category (the editors are covered by their own specs).
  const created = await apiPost(page, '/courses', { title: 'Lockout tagout (Demo)' });
  expect(created.status).toBe(201);
  const courseId = (created.body as { id: string }).id;
  const draft = `/courses/${courseId}/draft`;
  let outline = (await page.evaluate(
    async (path) => (await fetch(`/api/v1${path}/content`)).json(),
    draft,
  )) as Outline;
  const add = async (path: string, body: Record<string, unknown>) => {
    const res = await apiPost(page, `${draft}${path}`, { version: outline.version, ...body });
    expect(res.status, path).toBe(201);
    outline = res.body as unknown as Outline;
  };
  await add('/modules', { title: 'Prepare' });
  await add(`/modules/${outline.modules[0]!.id}/lessons`, {
    title: 'Why isolate',
    type: 'text',
    body: 'Stored energy can move.',
  });
  expect(
    (
      await apiPost(
        page,
        draft,
        { version: outline.version, objectives: ['Apply a personal lock'] },
        'PATCH',
      )
    ).status,
  ).toBe(200);

  // The checklist: each problem, with a link to where it is fixed.
  await page.goto(`/admin/courses/${courseId}/publishing`);
  await expect(page.getByRole('heading', { name: 'Before you can publish' })).toBeVisible();
  await expect(page.getByText('Fix 2 problems to publish:')).toBeVisible();
  await expect(page.getByText('Add a summary.')).toBeVisible();
  await expect(page.getByText('Choose a category.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Publish version/ })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Go to basic information' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/admin/courses/${courseId}$`));

  // Fix them (category through the API; the basics form is covered by course-drafts.spec.ts).
  const category = await apiPost(page, '/categories', { name: 'Safety (Demo)' });
  expect(category.status).toBe(201);
  const fixed = await apiPost(
    page,
    draft,
    {
      version: await draftVersion(page, courseId),
      summary: 'Isolate hazardous energy before work',
      categoryId: (category.body as { id: string }).id,
    },
    'PATCH',
  );
  expect(fixed.status).toBe(200);

  // Publish version 1 with a note, after a confirmation that states the impact.
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Publishing' })
    .click();
  await expect(page.getByRole('heading', { name: 'Ready to publish as version 1' })).toBeVisible();
  await page.getByLabel('What changed (optional)').fill('First release');
  await page.getByRole('button', { name: 'Publish version 1' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Publish version 1?' });
  await expect(confirm).toContainText('A published version cannot be changed');
  await confirm.getByRole('button', { name: 'Publish version 1' }).click();
  await expect(page).toHaveURL(/notice=published/);
  const done = page.getByRole('status').filter({ hasText: 'Version 1 is published.' });
  await expect(done).toBeFocused();
  await expect(page.getByText('Version 1 published', { exact: true })).toBeVisible();
  const history = page.getByRole('table', { name: 'Published versions, newest first' });
  await expect(history.getByRole('rowheader')).toHaveText(['Version 1Current']);
  await expect(history.getByText('First release')).toBeVisible();
  await expectNoAxeViolations(page);

  // No draft now: Basic information shows the published version read-only and offers "Edit course".
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Basic information' })
    .click();
  await expect(page.getByText(/This is published version 1, read-only/)).toBeVisible();
  await page.getByRole('button', { name: 'Edit course' }).click();
  await expect(page).toHaveURL(/notice=draft-started/);
  await expect(page.getByRole('status').filter({ hasText: 'A new draft is open.' })).toBeFocused();
  await expect(page.getByLabel(/Course title/)).toHaveValue('Lockout tagout (Demo)');
  await expect(page.getByText('Unpublished changes')).toBeVisible();

  // Change the title in the form, save, and publish version 2.
  await page.getByLabel(/Course title/).fill('Lockout tagout 2027 (Demo)');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Publishing' })
    .click();
  await page.getByRole('button', { name: 'Publish version 2' }).click();
  await page
    .getByRole('alertdialog', { name: 'Publish version 2?' })
    .getByRole('button', { name: 'Publish version 2' })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Version 2 is published.' }),
  ).toBeFocused();
  await expect(history.getByRole('rowheader')).toHaveText(['Version 2Current', 'Version 1']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lockout tagout 2027 (Demo)');

  // Archive with a reason; the course can no longer be edited; restore it.
  await page.getByRole('button', { name: 'Archive course' }).click();
  const archive = page.getByRole('alertdialog', { name: /^Archive Lockout tagout 2027/ });
  await archive.getByLabel(/Reason/).fill('Replaced by the classroom course');
  await archive.getByRole('button', { name: 'Archive course' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Course archived.' })).toBeFocused();
  await expect(page.getByText('Reason: Replaced by the classroom course')).toBeVisible();
  await expect(page.getByText('This course is archived.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit course' })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Restore course' }).click();
  const restore = page.getByRole('alertdialog', { name: /^Restore Lockout tagout 2027/ });
  await restore.getByLabel(/Reason/).fill('Still needed this quarter');
  await restore.getByRole('button', { name: 'Restore course' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Course restored.' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Edit course' })).toBeVisible();
});
