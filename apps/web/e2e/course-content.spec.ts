import { expect, test, type Locator, type Page } from '@playwright/test';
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
 * The content editor on the real API (Slice 3.5b; spec §6 AC "reorder persists"; D-136, D-137, D-139): a Tenant Admin
 * builds modules and lessons, reorders them with the buttons, "Move to module" and drag, edits each type's content
 * (text, address, file), and deletes; the order survives a reload. A change made elsewhere meanwhile is a 409 with a
 * reload. A Branch Admin reads the outline without controls. Runs at desktop width and at 360 px (Playwright
 * projects).
 */

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n',
);

/** The lesson titles of one module, in order (each row starts with its number, e.g. "1.2"). */
async function lessonsOf(page: Page, module: string) {
  // A module's list item is named by its heading (aria-labelledby); its lessons are the rows of its own list.
  return moduleCard(page, module)
    .locator('ol > li')
    .evaluateAll((rows) =>
      rows.map((r) => r.querySelector('p')?.textContent?.replace(/^\S+\s/, '')),
    );
}

const announced = (page: Page) => page.locator('#outline-announcer');
const moduleCard = (page: Page, heading: string): Locator =>
  page.getByRole('listitem', { name: heading, exact: true });

test('a Tenant Admin builds and reorders a course outline; it persists; a Branch Admin reads it', async ({
  page,
}, testInfo) => {
  test.slow();
  const { slug, admin } = await tenantWithAdmin(page, 'content');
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

  // From the basics page to Content.
  await page.goto(`/admin/courses/${courseId}`);
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Content' })
    .click();
  await expect(page).toHaveURL(new RegExp(`/admin/courses/${courseId}/content$`));
  await expect(page.getByRole('heading', { name: 'No modules yet' })).toBeVisible();
  await expectNoAxeViolations(page);

  // Modules and lessons.
  for (const title of ['Prepare', 'Practise']) {
    await page.getByLabel(/^New module title/).fill(title);
    await page.getByRole('button', { name: 'Add module' }).click();
    await expect(announced(page)).toHaveText(`Module ${title} added.`);
  }
  const addLesson = async (module: string, title: string, type: string) => {
    const form = page.getByRole('form', { name: `Add a lesson to ${module}` });
    await form.getByLabel(/^Lesson title/).fill(title);
    await form.getByLabel(/^Lesson type/).click();
    await page.getByRole('option', { name: type }).click();
    await form.getByRole('button', { name: 'Add lesson' }).click();
    await expect(announced(page)).toHaveText(`Lesson ${title} added to ${module}.`);
  };
  await addLesson('Prepare', 'Why isolate', 'Text');
  await addLesson('Prepare', 'Regulation', 'Link');
  await addLesson('Practise', 'Permit form', 'Document');
  await expect(page.getByText('2 modules · 3 lessons')).toBeVisible();
  await expect(moduleCard(page, 'Module 2: Practise').getByText('Needs a file')).toBeVisible();
  // From the top: at 360 px, axe's target-size rule otherwise counts whichever row the sticky top bar happens to cover
  // at this scroll position as "obscured" (every target's own size and spacing is still checked).
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectNoAxeViolations(page);

  // Buttons: Regulation up; focus stays on the moved lesson; announced.
  await page.getByRole('button', { name: 'Move Regulation up' }).click();
  await expect(announced(page)).toHaveText('Regulation moved to position 1 of 2.');
  await expect(page.getByRole('button', { name: 'Move Regulation down' })).toBeFocused();
  expect(await lessonsOf(page, 'Module 1: Prepare')).toEqual(['Regulation', 'Why isolate']);

  // "Move to module": Regulation to the end of Practise.
  await page.getByRole('button', { name: 'Move to module: Regulation' }).click();
  await page.getByRole('menuitem', { name: 'Move to Practise' }).click();
  await expect(announced(page)).toHaveText('Regulation moved to Practise, position 2 of 2.');
  expect(await lessonsOf(page, 'Module 2: Practise')).toEqual(['Permit form', 'Regulation']);

  // Modules: Practise up.
  await page.getByRole('button', { name: 'Move Practise up' }).click();
  await expect(page.getByRole('heading', { level: 3 }).first()).toHaveText('Module 1: Practise');

  // The order persists (spec §6 AC).
  await page.reload();
  await expect(page.getByRole('heading', { level: 3 }).first()).toHaveText('Module 1: Practise');
  expect(await lessonsOf(page, 'Module 1: Practise')).toEqual(['Permit form', 'Regulation']);

  // Drag (desktop pointer): Regulation's handle above Permit form.
  if (testInfo.project.name.startsWith('desktop')) {
    const practise = moduleCard(page, 'Module 1: Practise');
    const rows = practise.getByRole('listitem');
    const handle = rows.nth(1).locator('[aria-hidden="true"].cursor-grab');
    const target = rows.nth(0);
    const box = await target.boundingBox();
    await handle.dragTo(target, { targetPosition: { x: 20, y: 4 } });
    expect(box).not.toBeNull();
    await expect(announced(page)).toHaveText('Regulation moved to position 1 of 2.');
    expect(await lessonsOf(page, 'Module 1: Practise')).toEqual(['Regulation', 'Permit form']);
  }

  // Each type's own content: text, an address, a file.
  await page.getByRole('button', { name: 'Edit Why isolate' }).click();
  let panel = page.getByRole('dialog', { name: 'Edit lesson: Why isolate' });
  await panel
    .getByLabel(/^Lesson text/)
    .fill('## Hazards\n\nStored energy can move.\n\n- Lock\n- Tag');
  await panel.getByLabel(/^Duration/).fill('5');
  await expectNoAxeViolations(page);
  await panel.getByRole('button', { name: 'Save lesson' }).click();
  await expect(panel.getByText('Lesson saved.')).toBeVisible();
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Edit Why isolate' })).toBeFocused();

  await page.getByRole('button', { name: 'Edit Regulation' }).click();
  panel = page.getByRole('dialog', { name: 'Edit lesson: Regulation' });
  await panel.getByLabel(/^Web address/).fill('http://example.com/loto');
  await panel.getByRole('button', { name: 'Save lesson' }).click();
  await expect(panel.getByLabel(/^Web address/)).toHaveAccessibleDescription(
    /Enter an https:\/\/ address/,
  );
  await panel.getByLabel(/^Web address/).fill('https://example.com/loto');
  await panel.getByRole('button', { name: 'Save lesson' }).click();
  await expect(panel.getByText('Lesson saved.')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Edit Permit form' }).click();
  panel = page.getByRole('dialog', { name: 'Edit lesson: Permit form' });
  await panel.getByLabel('Upload a document').setInputFiles({
    name: 'permit.pdf',
    mimeType: 'application/pdf',
    buffer: PDF,
  });
  await expect(panel.getByText(/New file: permit\.pdf \(not saved yet\)/)).toBeVisible();
  await panel.getByRole('button', { name: 'Save lesson' }).click();
  await expect(panel.getByText('Lesson saved.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Needs a file')).toHaveCount(0);
  await expect(page.getByText('3 lessons · 5 min in total', { exact: false })).toBeVisible();

  // A change made elsewhere meanwhile: the next change is a 409 with a reload.
  const read = await page.evaluate(async (id) => {
    const res = await fetch(`/api/v1/courses/${id}/draft/content`);
    return (await res.json()) as { version: number };
  }, courseId);
  const elsewhere = await apiPost(page, `/courses/${courseId}/draft/modules`, {
    version: read.version,
    title: 'Verify',
  });
  expect(elsewhere.status).toBe(201);
  await page.getByRole('button', { name: 'Move Prepare up' }).click();
  await expect(page.getByText('Someone else changed this draft meanwhile')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Reload the outline' }).click();
  await expect(page.getByRole('heading', { name: 'Module 3: Verify' })).toBeVisible();

  // Deleting a module says how many lessons go with it.
  await page.getByRole('button', { name: 'Delete module Verify' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('The module is removed from this draft.');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Module 3: Verify' })).toHaveCount(0);
  // Focus moves to the neighbouring module, not to the top of a long outline (UX review 3.5b).
  await expect(page.getByRole('button', { name: 'Rename module Prepare' })).toBeFocused();

  // A Branch Admin reads the outline, without any control (D-127, D-137).
  await page.context().clearCookies();
  await activate(page, branchAdmin);
  await signIn(page, branchAdmin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  await page.goto(`/admin/courses/${courseId}/content`);
  await expect(page.getByText('Only a Tenant Admin can change the content.')).toBeVisible();
  await expect(page.getByText('Why isolate')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Move |^Edit |^Delete / })).toHaveCount(0);
  await expect(page.getByLabel(/^New module title/)).toHaveCount(0);
  await expectNoAxeViolations(page);
});
