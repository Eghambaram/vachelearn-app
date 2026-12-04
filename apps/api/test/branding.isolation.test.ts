import type { INestApplication } from '@nestjs/common';
import { AssetView, BrandingView, CourseAdminView, CourseContentView } from '@vachelearn/contracts';
import type { PrismaClient } from '../generated/prisma/client';
import { hashPassword } from '../src/auth/passwords';
import { createTestApp } from './app';
import { resetDatabase, testPrisma } from './db';
import { realActors, TEST_PASSWORD } from './sessions';
import { buildTwoTenants, emailOf, type Person, type TwoTenants } from './two-tenants';

/*
 * Tenant branding (Slice 3.8; phase prompt AC "branding change is audited; another tenant's logo URL cannot be
 * obtained; a colour failing contrast cannot be applied"; D-146–D-149) and asset purpose (D-149), through real
 * sessions and real Postgres.
 */

let app: INestApplication;
let db: PrismaClient;
let actors: ReturnType<typeof realActors>;
let f: TwoTenants;

beforeAll(async () => {
  ({ app } = await createTestApp());
  db = testPrisma();
  actors = realActors(app, db, await hashPassword(TEST_PASSWORD));
});
beforeEach(async () => {
  await resetDatabase(db);
  f = await buildTwoTenants(db, actors);
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

type Session = Awaited<ReturnType<ReturnType<typeof realActors>['signIn']>>;
const sessions = new Map<string, Session>();
beforeEach(() => sessions.clear());
async function as(person: Person) {
  const cached = sessions.get(person);
  if (cached) return cached;
  const s = await actors.signIn(emailOf(person));
  sessions.set(person, s);
  return s;
}

type Res = { status: number; body: unknown };
const fieldsOf = (res: Res) =>
  (
    (res.body as { error?: { fieldErrors?: { field: string; code: string }[] } }).error
      ?.fieldErrors ?? []
  ).map((e) => `${e.field}:${e.code}`);
const messageOf = (res: Res) =>
  (res.body as { error?: { fieldErrors?: { message: string }[] } }).error?.fieldErrors?.[0]
    ?.message ?? '';
function expectStatus(res: Res, status: number) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
}

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

const BRANDING = '/api/v1/tenant/branding';

async function branding(person: Person = 'adminA') {
  const res = await (await as(person)).get(BRANDING);
  expectStatus(res, 200);
  return BrandingView.parse(res.body);
}

async function logo(person: Person = 'adminA') {
  const res = await (await as(person)).upload(`${BRANDING}/logo`, PNG, 'Logo.png');
  expectStatus(res, 201);
  return AssetView.parse(res.body);
}

async function save(body: object, person: Person = 'adminA') {
  const { version } = await branding(person);
  return (await as(person)).patch(BRANDING, { version, ...body });
}

// ── Reading and changing (D-146, D-148) ─────────────────────────────────────────────────────────────────────────────

describe('branding (D-146, D-148)', () => {
  it('starts empty for every member; a Tenant Admin sets colour and logo; the change is audited', async () => {
    expect(await branding('learnerA1')).toEqual({
      primaryColor: null,
      logo: null,
      version: 1,
      updatedAt: null,
    });
    const uploaded = await logo();
    expect(uploaded).toMatchObject({ kind: 'image', purpose: 'tenant_logo', status: 'ready' });
    const res = await save({ primaryColor: '#0F6E56', logoAssetId: uploaded.id });
    expectStatus(res, 200);
    expect(BrandingView.parse(res.body)).toMatchObject({
      primaryColor: '#0f6e56',
      logo: { assetId: uploaded.id, fileName: 'Logo.png', contentType: 'image/png' },
      version: 2,
    });
    // Every member reads it, whatever the role or branch.
    for (const person of ['baA1', 'lmA1', 'insA1', 'learnerA2', 'cvA1'] as const) {
      expect((await branding(person)).primaryColor).toBe('#0f6e56');
    }
    const events = await db.auditEvent.findMany({
      where: { tenantId: f.tenant.A, action: 'branding.updated' },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      entityType: 'tenant',
      entityId: f.tenant.A,
      after: { primaryColor: '#0f6e56', logoAssetId: uploaded.id },
    });
    // Removing both goes back to VacheLearn's own colour and no logo; audited too.
    expectStatus(await save({ primaryColor: null, logoAssetId: null }), 200);
    expect(await branding('learnerA1')).toMatchObject({
      primaryColor: null,
      logo: null,
      version: 3,
    });
    expect(
      await db.auditEvent.count({ where: { tenantId: f.tenant.A, action: 'branding.updated' } }),
    ).toBe(2);
  });

  it('a colour below 4.5:1 on white is refused with its ratio and a passing darker shade (D-146)', async () => {
    const res = await save({ primaryColor: '#1d9f73' });
    expectStatus(res, 422);
    expect(fieldsOf(res)).toEqual(['primaryColor:low_contrast']);
    expect(messageOf(res)).toMatch(
      /contrast of 3\.35:1 with white; it needs 4\.5:1\. Try #[0-9a-f]{6}\./,
    );
    // The boundary: #767676 (4.54) passes, #777777 (4.47) does not.
    expectStatus(await save({ primaryColor: '#777777' }), 422);
    expectStatus(await save({ primaryColor: '#767676' }), 200);
    // Not a colour, or not #rrggbb: 422 before anything is read.
    for (const bad of ['green', '#12345', 'rgb(0,0,0)']) {
      expect(fieldsOf(await save({ primaryColor: bad }))[0]).toMatch(/^primaryColor:/);
    }
    expect((await branding()).primaryColor).toBe('#767676');
  });

  it('only a Tenant Admin changes branding or uploads a logo; everyone else is refused', async () => {
    for (const person of ['baA1', 'lmA', 'insA1', 'learnerA1', 'cvA'] as const) {
      const s = await as(person);
      expectStatus(await s.patch(BRANDING, { version: 1, primaryColor: '#0f6e56' }), 403);
      expectStatus(await s.upload(`${BRANDING}/logo`, PNG, 'Logo.png'), 403);
    }
    expect(await branding()).toMatchObject({ primaryColor: null, version: 1 });
    expect(await db.asset.count({ where: { purpose: 'tenant_logo' } })).toBe(0);
  });

  it('a stale version is refused (409), including two first changes at once', async () => {
    expectStatus(
      await (await as('adminA')).patch(BRANDING, { version: 1, primaryColor: '#0f6e56' }),
      200,
    );
    const stale = await (
      await as('adminA')
    ).patch(BRANDING, { version: 1, primaryColor: '#075743' });
    expectStatus(stale, 409);
    const both = await Promise.all(
      ['#0f6e56', '#075743'].map(async (primaryColor) =>
        (await as('adminB')).patch(BRANDING, { version: 1, primaryColor }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('a PATCH that changes nothing writes nothing: same version, no row, no audit (security review 3.8a)', async () => {
    const res = await (await as('adminA')).patch(BRANDING, { version: 1 });
    expectStatus(res, 200);
    expect(BrandingView.parse(res.body).version).toBe(1);
    expect(await db.tenantBranding.count({ where: { tenantId: f.tenant.A } })).toBe(0);
    expectStatus(await save({ primaryColor: '#0f6e56' }), 200);
    const again = await save({ primaryColor: '#0F6E56' });
    expect(BrandingView.parse(again.body).version).toBe(2);
    expect(
      await db.auditEvent.count({ where: { tenantId: f.tenant.A, action: 'branding.updated' } }),
    ).toBe(1);
  });

  it('members see that there is a logo, not its file name; editors see the name', async () => {
    const uploaded = await logo();
    expectStatus(await save({ logoAssetId: uploaded.id }), 200);
    expect((await branding('learnerA1')).logo).toEqual({
      assetId: uploaded.id,
      fileName: null,
      contentType: 'image/png',
    });
    expect((await branding('adminA')).logo?.fileName).toBe('Logo.png');
  });

  it('unknown fields, a tenant id included, are refused (422)', async () => {
    const res = await (
      await as('adminA')
    ).patch(BRANDING, {
      version: 1,
      primaryColor: '#0f6e56',
      tenantId: f.tenant.B,
    });
    expectStatus(res, 422);
  });
});

// ── Other tenants and sessions ──────────────────────────────────────────────────────────────────────────────────────

describe('other tenants and sessions (D-148)', () => {
  it("another tenant's logo cannot be read, linked or saved; each tenant sees only its own", async () => {
    const theirs = await logo('adminB');
    expectStatus(await save({ logoAssetId: theirs.id }, 'adminB'), 200);
    // Tenant A cannot save B's logo as its own (reads as unknown), nor reach it through any route.
    const res = await save({ logoAssetId: theirs.id });
    expectStatus(res, 422);
    expect(fieldsOf(res)).toEqual(['logoAssetId:not_found']);
    expect(await branding('learnerA1')).toMatchObject({ logo: null });
    expectStatus(await (await as('learnerA1')).get(`${BRANDING}/logo`), 404);
    expectStatus(await (await as('adminA')).get(`/api/v1/assets/${theirs.id}`), 404);
    // B's members get B's logo.
    const b = await (await as('learnerB1')).get(`${BRANDING}/logo`);
    expectStatus(b, 302);
    const key = (await db.asset.findUniqueOrThrow({ where: { id: theirs.id } })).storageKey;
    expect(String(b.headers.location)).toContain(key);
    // The database refuses a cross-tenant logo even if the service had a bug (composite FK).
    await expect(
      db.tenantBranding.create({ data: { tenantId: f.tenant.A, logoAssetId: theirs.id } }),
    ).rejects.toThrow();
  });

  it('the person in both tenants sees the active tenant’s branding only', async () => {
    expectStatus(await save({ primaryColor: '#0f6e56' }), 200);
    expectStatus(await save({ primaryColor: '#075743' }, 'adminB'), 200);
    const s = await as('both');
    for (const [tenant, color] of [
      ['A', '#0f6e56'],
      ['B', '#075743'],
    ] as const) {
      const membershipId =
        tenant === 'A'
          ? (
              await db.membership.findFirstOrThrow({
                where: { tenantId: f.tenant.A, user: { email: emailOf('both') } },
              })
            ).id
          : (
              await db.membership.findFirstOrThrow({
                where: { tenantId: f.tenant.B, user: { email: emailOf('both') } },
              })
            ).id;
      expectStatus(await s.post('/api/v1/auth/session/tenant', { membershipId }), 200);
      const view = BrandingView.parse((await s.get(BRANDING)).body);
      expect(view.primaryColor).toBe(color);
    }
  });

  it('a support session reads branding and the logo but changes nothing', async () => {
    const uploaded = await logo();
    expectStatus(await save({ logoAssetId: uploaded.id }), 200);
    const staff = await actors.signIn(emailOf('staff'));
    expectStatus(
      await staff.post('/api/v1/platform/support-sessions', {
        tenantId: f.tenant.A,
        reason: 'Ticket 38: branding',
      }),
      201,
    );
    expectStatus(await staff.get(BRANDING), 200);
    expectStatus(await staff.get(`${BRANDING}/logo`), 302);
    expectStatus(await staff.patch(BRANDING, { version: 2, primaryColor: '#0f6e56' }), 403);
    expectStatus(await staff.upload(`${BRANDING}/logo`, PNG, 'Logo.png'), 403);
  });

  it('members of a suspended tenant are refused (403 TENANT_SUSPENDED); the logo too', async () => {
    const s = await as('learnerA1');
    expectStatus(await s.get(BRANDING), 200);
    await db.tenant.update({
      where: { id: f.tenant.A },
      data: { status: 'suspended', suspendedAt: new Date(), suspendedReason: 'test' },
    });
    for (const path of [BRANDING, `${BRANDING}/logo`]) {
      const res = await s.get(path);
      expectStatus(res, 403);
      expect((res.body as { error: { code: string } }).error.code).toBe('TENANT_SUSPENDED');
    }
  });

  it('the logo link is a no-store redirect to the current logo; none → 404', async () => {
    expectStatus(await (await as('learnerA1')).get(`${BRANDING}/logo`), 404);
    const first = await logo();
    expectStatus(await save({ logoAssetId: first.id }), 200);
    const second = await logo();
    // An uploaded but unsaved logo is not shown.
    const res = await (await as('learnerA1')).get(`${BRANDING}/logo`);
    expectStatus(res, 302);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    const keyOf = async (id: string) =>
      (await db.asset.findUniqueOrThrow({ where: { id } })).storageKey;
    expect(String(res.headers.location)).toContain(await keyOf(first.id));
    expect(String(res.headers.location)).not.toContain(await keyOf(second.id));
    // A branch-scoped member gets the same logo.
    const ba = await (await as('baA1')).get(`${BRANDING}/logo`);
    expectStatus(ba, 302);
    expect(String(ba.headers.location)).toContain(await keyOf(first.id));
  });

  it('a saved logo is never reachable through the asset routes by anyone but a Tenant Admin (D-133, D-149)', async () => {
    const uploaded = await logo();
    expectStatus(await save({ logoAssetId: uploaded.id }), 200);
    for (const person of ['lmA', 'lmA1', 'baA1', 'insA1', 'learnerA1', 'cvA'] as const) {
      const s = await as(person);
      for (const suffix of ['', '/access', '/content']) {
        const status = (await s.get(`/api/v1/assets/${uploaded.id}${suffix}`)).status;
        // Course readers: 404 (a logo is neither a cover nor a lesson file); others: 403 at the route.
        expect([403, 404], `${person} ${suffix}`).toContain(status);
      }
    }
    expectStatus(await (await as('lmA')).get(`/api/v1/assets/${uploaded.id}`), 404);
  });
});

// ── Asset purpose (D-149) ───────────────────────────────────────────────────────────────────────────────────────────

describe('asset purpose (D-149)', () => {
  async function draft() {
    const created = await (await as('adminA')).post('/api/v1/courses', { title: 'Lockout tagout' });
    expectStatus(created, 201);
    return CourseAdminView.parse(created.body);
  }

  it('POST /assets makes covers and lesson files; the logo route makes logos', async () => {
    const s = await as('adminA');
    const image = AssetView.parse((await s.upload('/api/v1/assets?kind=image', PNG, 'c.png')).body);
    const doc = AssetView.parse(
      (await s.upload('/api/v1/assets?kind=document', PDF, 'Manual.pdf')).body,
    );
    expect([image.purpose, doc.purpose, (await logo()).purpose]).toEqual([
      'course_cover',
      'lesson_file',
      'tenant_logo',
    ]);
    // The logo route takes images only.
    expectStatus(await s.upload(`${BRANDING}/logo`, PDF, 'Manual.pdf'), 422);
  });

  it('a logo cannot be a course cover or a lesson file, and a cover cannot be a logo', async () => {
    const course = await draft();
    const theLogo = await logo();
    const s = await as('adminA');
    const cover = await s.patch(`/api/v1/courses/${course.id}/draft`, {
      version: course.draft!.version,
      coverAssetId: theLogo.id,
    });
    expectStatus(cover, 422);
    expect(fieldsOf(cover)).toEqual(['coverAssetId:not_found']);
    // A lesson file needs a lesson_file document; a course cover image is refused as a logo.
    const content = CourseContentView.parse(
      (await s.get(`/api/v1/courses/${course.id}/draft/content`)).body,
    );
    const mod = await s.post(`/api/v1/courses/${course.id}/draft/modules`, {
      version: content.version,
      title: 'Prepare',
    });
    expectStatus(mod, 201);
    const afterModule = CourseContentView.parse(mod.body);
    const coverImage = AssetView.parse(
      (await s.upload('/api/v1/assets?kind=image', PNG, 'c.png')).body,
    );
    const asLogo = await save({ logoAssetId: coverImage.id });
    expectStatus(asLogo, 422);
    expect(fieldsOf(asLogo)).toEqual(['logoAssetId:not_found']);
    const lesson = await s.post(
      `/api/v1/courses/${course.id}/draft/modules/${afterModule.modules[0]!.id}/lessons`,
      { version: afterModule.version, title: 'Manual', type: 'document', assetId: theLogo.id },
    );
    expectStatus(lesson, 422);
    // A logo is an image: refused by kind first (the purpose check backs it up in the service and the database).
    expect(fieldsOf(lesson)).toEqual(['assetId:wrong_kind']);
  });

  it('the database keeps purpose fixed and fitting: no purpose change, no logo as cover, no cover as logo', async () => {
    const course = await draft();
    const theLogo = await logo();
    const coverImage = AssetView.parse(
      (await (await as('adminA')).upload('/api/v1/assets?kind=image', PNG, 'c.png')).body,
    );
    await expect(
      db.asset.update({ where: { id: theLogo.id }, data: { purpose: 'course_cover' } }),
    ).rejects.toThrow(/assets_immutable/);
    await expect(
      db.courseVersion.update({
        where: { id: course.draft!.id },
        data: { coverAssetId: theLogo.id },
      }),
    ).rejects.toThrow(/not uploaded as a course cover/);
    await expect(
      db.tenantBranding.create({ data: { tenantId: f.tenant.A, logoAssetId: coverImage.id } }),
    ).rejects.toThrow(/tenant_brandings_logo_fits/);
    await expect(
      db.tenantBranding.create({ data: { tenantId: f.tenant.A, primaryColor: '#ABCDEF' } }),
    ).rejects.toThrow(/tenant_brandings_primary_color_check/);
    // A purpose fits its kind: a document is never a logo or a cover.
    await expect(
      db.asset.create({
        data: {
          tenantId: f.tenant.A,
          kind: 'document',
          purpose: 'tenant_logo',
          status: 'ready',
          readyAt: new Date(),
          storageKey: `tenants/${f.tenant.A}/document/0f8fad5b-d9cb-469f-a165-70867728950e`,
          contentType: 'application/pdf',
          sizeBytes: 10,
          sha256: 'b'.repeat(64),
          fileName: 'x.pdf',
          provider: 'storage',
          scanStatus: 'not_scanned',
        },
      }),
    ).rejects.toThrow(/assets_purpose_kind_check/);
  });
});
