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
 * The tenant course catalog on the real API (Slice 3.7b; D-143–D-145). A Tenant Admin sets "Show in the catalog" in
 * Basic information and publishes; the confirmation says who will find the course. A learner finds it, searches and
 * filters (the filters stay in the address), and opens its page: outline, details and "ask your manager" — no Enrol
 * (D-046). An assigned-only course is never listed and its page is "not in the catalog"; archiving removes a course.
 * Runs at desktop width and at 360 px (Playwright projects).
 */

type Outline = { version: number; modules: { id: string }[] };

async function json<T>(page: Page, path: string) {
  return page.evaluate(async (p) => (await fetch(`/api/v1${p}`)).json(), path) as Promise<T>;
}

/** A complete draft (summary, category, objectives, one lesson) through the API; returns the course id. */
async function readyCourse(
  page: Page,
  title: string,
  categoryId: string,
  visibility?: 'catalog' | 'assigned_only',
) {
  const created = await apiPost(page, '/courses', { title });
  expect(created.status).toBe(201);
  const id = (created.body as { id: string }).id;
  const draft = `/courses/${id}/draft`;
  let outline = await json<Outline>(page, `${draft}/content`);
  const add = async (path: string, body: Record<string, unknown>) => {
    const res = await apiPost(page, `${draft}${path}`, { version: outline.version, ...body });
    expect(res.status, path).toBe(201);
    outline = res.body as unknown as Outline;
  };
  await add('/modules', { title: 'Prepare' });
  await add(`/modules/${outline.modules[0]!.id}/lessons`, {
    title: 'Why it matters',
    type: 'text',
    body: 'Read before starting.',
  });
  const course = await json<{ draft: { version: number } }>(page, `/courses/${id}`);
  const saved = await apiPost(
    page,
    draft,
    {
      version: course.draft.version,
      summary: `About ${title}`,
      categoryId,
      objectives: ['Work safely'],
      ...(visibility ? { visibility } : {}),
    },
    'PATCH',
  );
  expect(saved.status).toBe(200);
  return id;
}

async function publish(page: Page, id: string) {
  const check = await json<{ draftId: string; version: number }>(
    page,
    `/courses/${id}/publish-check`,
  );
  const res = await apiPost(page, `/courses/${id}/versions/${check.draftId}/publish`, {
    version: check.version,
  });
  expect(res.status).toBe(200);
}

test('a catalog course is found, filtered and opened by a learner; assigned-only stays hidden; archive removes it', async ({
  page,
}) => {
  test.slow();
  const { slug, admin } = await tenantWithAdmin(page, 'catalog');
  await activate(page, admin);
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  expect(
    (await apiPost(page, '/branches', { code: 'PUN', name: 'Pune', timezone: 'Asia/Kolkata' }))
      .status,
  ).toBe(201);
  const category = async (name: string) =>
    ((await apiPost(page, '/categories', { name })).body as { id: string }).id;
  const safety = await category('Safety (Demo)');
  const vehicles = await category('Vehicles (Demo)');

  // Lockout tagout: "Show in the catalog" is chosen in Basic information, then published from the Publishing page.
  const lockout = await readyCourse(page, 'Lockout tagout (Demo)', safety);
  await page.goto(`/admin/courses/${lockout}`);
  const who = page.getByRole('group', { name: 'Who can find this course' });
  await expect(who.getByRole('radio', { name: 'Assigned learners only' })).toBeChecked();
  await who.getByRole('radio', { name: 'Show in the catalog' }).check();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await page.goto(`/admin/courses/${lockout}/publishing`);
  await page.getByRole('button', { name: 'Publish version 1' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Publish version 1?' });
  await expect(confirm).toContainText(
    'shown in the course catalog to everyone in the organisation',
  );
  await confirm.getByRole('button', { name: 'Publish version 1' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Version 1 is published.' }),
  ).toBeVisible();

  // Forklift basics: in the catalog; Confined space entry: assigned learners only (the default).
  const forklift = await readyCourse(page, 'Forklift basics (Demo)', vehicles, 'catalog');
  await publish(page, forklift);
  const confined = await readyCourse(page, 'Confined space entry (Demo)', safety);
  await publish(page, confined);

  // A learner of Pune.
  const learner = createAccount(uniqueEmail('learner'), 'Asha Patel (Demo)');
  grantRole(learner, 'learner', slug, 'PUN');
  await page.context().clearCookies();
  await activate(page, learner);
  await signIn(page, learner);
  await expect(page).toHaveURL(/\/learn/, { timeout: 20_000 });

  await page.goto('/learn/catalog');
  await expect(page.getByRole('heading', { level: 1, name: 'Course catalog' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '2 courses.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lockout tagout (Demo)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Forklift basics (Demo)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Confined space entry (Demo)' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Search: the address keeps it, and a reload shows the same list.
  await page.getByRole('searchbox', { name: 'Search courses' }).fill('forklift');
  await expect(page).toHaveURL(/[?&]q=forklift/);
  await expect(page.getByRole('link', { name: 'Lockout tagout (Demo)' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search courses' })).toHaveValue('forklift');
  await expect(page.getByRole('link', { name: 'Forklift basics (Demo)' })).toBeVisible();
  await page.getByRole('button', { name: /Clear filters/ }).click();
  await expect(page.getByRole('searchbox', { name: 'Search courses' })).toBeFocused();
  await expect(page).toHaveURL(/\/learn\/catalog$/);

  // Category filter: only categories on visible courses are offered. At 360 px the menus sit behind "Filters".
  const toggle = page.getByRole('button', { name: /^Filters/ });
  if (await toggle.isVisible()) {
    await expect(page.getByRole('combobox', { name: 'Category' })).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  await page.getByRole('combobox', { name: 'Category' }).click();
  await expect(page.getByRole('option')).toHaveText(['Any', 'Safety (Demo)', 'Vehicles (Demo)']);
  await page.getByRole('option', { name: 'Safety (Demo)' }).click();
  await expect(page).toHaveURL(new RegExp(`categoryId=${safety}`));
  await expect(page.getByRole('status').filter({ hasText: '1 course.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Forklift basics (Demo)' })).toHaveCount(0);

  // The course page: outline and details, and how to get it — no Enrol.
  await page.getByRole('link', { name: 'Lockout tagout (Demo)' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Lockout tagout (Demo)' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Module 1: Prepare' })).toBeVisible();
  await expect(page.getByText('1.1 Why it matters')).toBeVisible();
  await expect(page.getByText(/ask your manager to assign it to you/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Enrol/ })).toHaveCount(0);
  await expect(page.getByText('Read before starting.')).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Back to the catalog returns to the same filtered list.
  await page.getByRole('link', { name: 'Back to the catalog' }).click();
  await expect(page).toHaveURL(new RegExp(`/learn/catalog\\?categoryId=${safety}$`));
  await expect(page.getByRole('status').filter({ hasText: '1 course.' })).toBeVisible();

  // An assigned-only course, reached by a typed address: not in the catalog (no hint that it exists).
  await page.goto(`/learn/catalog/${confined}`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'This course is not in the catalog' }),
  ).toBeVisible();
  await expect(page.getByText('Confined space entry')).toHaveCount(0);

  // The admin archives Forklift basics: it leaves the catalog.
  await page.context().clearCookies();
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  expect((await apiPost(page, `/courses/${forklift}/archive`, { reason: 'Replaced' })).status).toBe(
    200,
  );
  await page.context().clearCookies();
  await signIn(page, learner);
  await expect(page).toHaveURL(/\/learn/, { timeout: 20_000 });
  await page.goto('/learn/catalog');
  await expect(page.getByRole('status').filter({ hasText: '1 course.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Forklift basics (Demo)' })).toHaveCount(0);
  await page.goto(`/learn/catalog/${forklift}`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'This course is not in the catalog' }),
  ).toBeVisible();
});
