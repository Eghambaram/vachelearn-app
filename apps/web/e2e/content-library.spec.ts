import { expect, test, type Page } from '@playwright/test';
import { activate, apiPost, expectNoAxeViolations, signIn, tenantWithAdmin } from './real-users';

/*
 * The Content library on the real API (Slices 3.9a/b; D-158): a Tenant Admin adds a document to the library with a
 * title, opens it, uses it in a lesson through "Choose from the library", sees where it is used, and archives it —
 * after which the picker no longer offers it. Runs at desktop width and at 360 px (Playwright projects).
 */

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n',
);

async function version(page: Page, courseId: string) {
  return page.evaluate(async (id) => {
    const res = await fetch(`/api/v1/courses/${id}/draft/content`);
    return ((await res.json()) as { version: number }).version;
  }, courseId);
}

test('a Tenant Admin adds a document to the library, uses it in a lesson, and archives it', async ({
  page,
}) => {
  test.slow();
  const { admin } = await tenantWithAdmin(page, 'library');
  await activate(page, admin);
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });

  // The library starts empty; Add content.
  // The menu is behind a button at 360 px; the shell e2e covers the menu item itself.
  await page.goto('/admin/library');
  await expect(page.getByRole('heading', { level: 1, name: 'Content library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No content yet' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Add content' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Add content' })).toBeVisible();
  await page.getByLabel(/^File/).setInputFiles({
    name: 'lockout-steps.pdf',
    mimeType: 'application/pdf',
    buffer: PDF,
  });
  await page.getByLabel(/^Title/).fill('Lockout steps (Demo)');
  await page.getByLabel(/^Duration/).fill('10');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Add to the library' }).click();

  // The new item.
  await expect(page.getByRole('heading', { level: 1, name: 'Lockout steps (Demo)' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('“Lockout steps (Demo)” was added to the library.')).toBeVisible();
  await expect(page.getByText(/Not used in any lesson yet/)).toBeVisible();
  await expectNoAxeViolations(page);
  const itemUrl = page.url();

  // A course with one document lesson (through the API: the outline editor has its own e2e).
  const created = await apiPost(page, '/courses', { title: 'Lockout tagout (Demo)' });
  expect(created.status).toBe(201);
  const courseId = (created.body as { id: string }).id;
  const withModule = await apiPost(page, `/courses/${courseId}/draft/modules`, {
    version: await version(page, courseId),
    title: 'Prepare',
  });
  const moduleId = (withModule.body as { modules: { id: string }[] }).modules[0]!.id;
  expect(
    (
      await apiPost(page, `/courses/${courseId}/draft/modules/${moduleId}/lessons`, {
        version: await version(page, courseId),
        title: 'Read the steps',
        type: 'document',
      })
    ).status,
  ).toBe(201);

  // Choose the file from the library in the lesson panel, and save.
  await page.goto(`/admin/courses/${courseId}/content`);
  await page.getByRole('button', { name: 'Edit Read the steps' }).click();
  const panel = page.getByRole('dialog', { name: 'Edit lesson: Read the steps' });
  await panel.getByRole('button', { name: 'Choose from the library' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a document from the library' });
  await expect(picker.getByText('Lockout steps (Demo)', { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);
  await picker.getByRole('button', { name: /Use this/ }).click();
  await expect(picker).toBeHidden();
  await expect(panel.getByText(/“Lockout steps \(Demo\)” chosen/)).toBeVisible();
  await panel.getByRole('button', { name: 'Save lesson' }).click();
  await expect(panel.getByText('Lesson saved.')).toBeVisible();
  await page.keyboard.press('Escape');

  // The item now says where it is used.
  await page.goto(itemUrl);
  const usage = page.getByRole('table', { name: 'Used in' });
  await expect(usage.getByRole('link', { name: 'Lockout tagout (Demo)' })).toBeVisible();
  await expect(usage.getByText('Read the steps')).toBeVisible();

  // Archive it: it stays on the lesson, but the picker no longer offers it.
  await page.getByRole('button', { name: 'Archive' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm.getByText(/stays on the lesson that uses it/)).toBeVisible();
  await confirm.getByLabel(/^Reason/).fill('Replaced by a new version');
  await confirm.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Archived. It stays on the lessons that use it.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();

  await page.goto(`/admin/courses/${courseId}/content`);
  await page.getByRole('button', { name: 'Edit Read the steps' }).click();
  await panel.getByRole('button', { name: 'Choose from the library' }).click();
  await expect(picker.getByText(/No document in the library yet/)).toBeVisible();
});
