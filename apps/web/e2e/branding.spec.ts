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
 * Tenant branding on the real API (Slice 3.8; spec AC "branding change is audited; another tenant's logo URL cannot
 * be obtained; a colour failing contrast cannot be applied to text/buttons"; D-146–D-149): a Tenant Admin sees a
 * failing colour's ratio and the suggested shade, cannot save it, saves the suggestion; uploads a logo (a wrong type is
 * refused) and saves it; the logo shows in the sidebar for every member; a Branch Admin sees the page read-only; after
 * removing it, the logo route answers 404. Runs at desktop width and at 360 px (Playwright projects).
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 0x90)]);

const loaded = (img: Locator) =>
  img.evaluate(
    (el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0,
  );

/** The sidebar's logo: in the drawer below `lg` (360 px), in the sidebar on desktop. */
async function sidebarLogo(page: Page) {
  const menu = page.getByRole('button', { name: 'Open navigation menu' });
  if (await menu.isVisible()) await menu.click();
  return page.getByTestId('tenant-logo').locator('visible=true');
}

test('a Tenant Admin sets an accessible colour and a logo; members see the logo; a Branch Admin reads it', async ({
  page,
}) => {
  test.slow();
  const { slug, admin } = await tenantWithAdmin(page, 'brand');
  await activate(page, admin);
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  expect(
    (await apiPost(page, '/branches', { code: 'PUN', name: 'Pune', timezone: 'Asia/Kolkata' }))
      .status,
  ).toBe(201);
  const branchAdmin = createAccount(uniqueEmail('ba'), 'Pune Admin (Demo)');
  grantRole(branchAdmin, 'branch_admin', slug, 'PUN');

  // From the settings tabs.
  await page.goto('/admin/settings');
  await page
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: 'Branding' })
    .click();
  await expect(page).toHaveURL(/\/admin\/settings\/branding$/);
  await expect(page.getByText('No logo')).toBeVisible();
  await expect(page.getByText('VacheLearn’s colour', { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);

  // A colour that fails 4.5:1 shows its ratio and a shade that passes; it cannot be saved.
  const color = page.getByLabel('Primary colour', { exact: true });
  await color.fill('#1d9f73');
  await expect(page.getByText(/Too low: it needs at least 4\.5:1/)).toBeVisible();
  await page.getByRole('button', { name: 'Save branding' }).click();
  await expect(color).toBeFocused();
  await expect(color).toHaveAccessibleDescription(
    /needs at least 4\.5:1\. Use the suggested shade #[0-9a-f]{6}/,
  );
  await expectNoAxeViolations(page);

  // The suggestion passes and is saved.
  await page.getByRole('button', { name: /^Use #[0-9a-f]{6}$/ }).click();
  const suggested = await color.inputValue();
  await expect(page.getByText(/Passes: readable as text/)).toBeVisible();
  await page.getByRole('button', { name: 'Save branding' }).click();
  await expect(page.getByText('Branding saved.')).toBeVisible();

  // A wrong file type is refused; a PNG is uploaded, previewed, and saved as the logo.
  const picker = page.getByLabel('Upload a logo');
  await picker.setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: EXE });
  await expect(picker).toHaveAccessibleDescription(/This file is not a PNG, JPEG or WebP image\./);
  await picker.setInputFiles({ name: 'acme.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText(/New logo: acme\.png \(not saved yet\)/)).toBeVisible();
  const preview = page.getByRole('img', { name: /^Logo of / });
  await expect.poll(() => loaded(preview)).toBe(true);
  await page.getByRole('button', { name: 'Save branding' }).click();
  await expect(page.getByText('Branding saved.')).toBeVisible();

  // After a reload: both saved (the colour as lower-case #rrggbb), the logo through the branding route.
  await page.reload();
  await expect(page.getByLabel('Primary colour', { exact: true })).toHaveValue(suggested);
  await expect(page.getByText('Current logo: acme.png')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Logo of / })).toHaveAttribute(
    'src',
    /^\/api\/v1\/tenant\/branding\/logo\?v=/,
  );
  await expectNoAxeViolations(page);

  // The logo shows in the sidebar next to the organisation's name.
  const logo = await sidebarLogo(page);
  await expect.poll(() => loaded(logo)).toBe(true);
  await expect(logo).toHaveAttribute('alt', '');
  await page.keyboard.press('Escape');

  // A Branch Admin sees the logo too, and the branding page read-only.
  await page.context().clearCookies();
  await activate(page, branchAdmin);
  await signIn(page, branchAdmin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  const theirs = await sidebarLogo(page);
  await expect.poll(() => loaded(theirs)).toBe(true);
  await page.keyboard.press('Escape');
  await page.goto('/admin/settings/branding');
  await expect(page.getByText('Only a Tenant Admin can change branding.')).toBeVisible();
  await expect(page.getByText(suggested)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save branding' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Back as the Tenant Admin: removing the logo; then the logo route has nothing to show.
  await page.context().clearCookies();
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  await page.goto('/admin/settings/branding');
  await page.getByRole('button', { name: 'Remove logo' }).click();
  await page.getByRole('button', { name: 'Save branding' }).click();
  await expect(page.getByText('Branding saved.')).toBeVisible();
  expect(
    (await page.request.get('/api/v1/tenant/branding/logo', { maxRedirects: 0 })).status(),
  ).toBe(404);
  await expect(page.getByTestId('tenant-logo')).toHaveCount(0);
});
