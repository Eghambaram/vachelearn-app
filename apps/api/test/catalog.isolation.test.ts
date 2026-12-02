import type { INestApplication } from '@nestjs/common';
import {
  AssetView,
  CatalogCourseDetail,
  CatalogCoursePage,
  CatalogFilterOptions,
  CourseAdminView,
  CourseContentView,
  PublishCheckView,
} from '@vachelearn/contracts';
import type { PrismaClient } from '../generated/prisma/client';
import { AssetsService } from '../src/assets/assets.service';
import { hashPassword } from '../src/auth/passwords';
import { createTestApp } from './app';
import { resetDatabase, testPrisma } from './db';
import { realActors, TEST_PASSWORD } from './sessions';
import { buildTwoTenants, emailOf, type Person, type TwoTenants } from './two-tenants';

/*
 * The tenant course catalog (Slice 3.7; spec §6 AC "course search and filters return only catalog items the user is
 * entitled to see", "archiving a course blocks new enrollment"; phase prompt AC "filters + pagination bounded";
 * D-143–D-145) through real sessions and real Postgres.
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
function expectStatus(res: Res, status: number) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
}

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const courseUrl = (id: string) => `/api/v1/courses/${id}`;
const draftUrl = (id: string) => `${courseUrl(id)}/draft`;
const CATALOG = '/api/v1/catalog/courses';

async function view(id: string, person: Person = 'adminA') {
  const res = await (await as(person)).get(courseUrl(id));
  expectStatus(res, 200);
  return CourseAdminView.parse(res.body);
}

/** Changes the draft's basics with the current token. */
async function patch(id: string, body: object, person: Person = 'adminA') {
  const { draft } = await view(id, person);
  const res = await (await as(person)).patch(draftUrl(id), { version: draft!.version, ...body });
  expectStatus(res, 200);
  return CourseAdminView.parse(res.body);
}

const categories = new Map<string, string>();
async function category(name: string, person: Person = 'adminA') {
  const key = `${person}:${name}`;
  const known = categories.get(key);
  if (known) return known;
  const res = await (await as(person)).post('/api/v1/categories', { name });
  expectStatus(res, 201);
  const id = (res.body as { id: string }).id;
  categories.set(key, id);
  return id;
}
beforeEach(() => categories.clear());

type Basics = {
  title?: string;
  summary?: string;
  category?: string;
  level?: 'beginner' | 'intermediate' | 'advanced';
  deliveryMode?: 'online' | 'classroom' | 'blended';
  language?: string;
  durationMinutes?: number;
  tagIds?: string[];
  visibility?: 'catalog' | 'assigned_only';
  coverAssetId?: string;
};

/** A draft that passes D-140, with the given basics: one module, a text lesson and an optional link lesson. */
async function ready(basics: Basics = {}, person: Person = 'adminA') {
  const title = basics.title ?? 'Lockout tagout';
  const created = await (await as(person)).post('/api/v1/courses', { title });
  expectStatus(created, 201);
  const id = CourseAdminView.parse(created.body).id;
  // The title is set again unchanged; the category is named here and resolved to an id.
  const { category: categoryName, ...rest } = basics;
  await patch(
    id,
    {
      summary: 'Isolate hazardous energy before work',
      categoryId: await category(categoryName ?? 'Safety', person),
      objectives: ['Apply a personal lock'],
      visibility: 'catalog',
      ...rest,
    },
    person,
  );
  const s = await as(person);
  const add = async (path: string, body: object) => {
    const { version } = CourseContentView.parse((await s.get(`${draftUrl(id)}/content`)).body);
    const r = await s.post(`${draftUrl(id)}${path}`, { version, ...body });
    expectStatus(r, 201);
    return CourseContentView.parse(r.body);
  };
  const m = await add('/modules', { title: 'Prepare' });
  await add(`/modules/${m.modules[0]!.id}/lessons`, {
    title: 'Why isolate',
    type: 'text',
    body: 'SECRET-BODY stored energy can move.',
    durationMinutes: 5,
  });
  await add(`/modules/${m.modules[0]!.id}/lessons`, {
    title: 'Regulation',
    type: 'link',
    url: 'https://example.com/secret-loto',
    required: false,
  });
  return id;
}

async function publish(id: string, person: Person = 'adminA') {
  const c = await (await as(person)).get(`${courseUrl(id)}/publish-check`);
  expectStatus(c, 200);
  const { draftId, version } = PublishCheckView.parse(c.body);
  const res = await (
    await as(person)
  ).post(`${courseUrl(id)}/versions/${draftId}/publish`, { version });
  expectStatus(res, 200);
}

/** A published, catalog-visible course. */
async function listed(basics: Basics = {}, person: Person = 'adminA') {
  const id = await ready(basics, person);
  await publish(id, person);
  return id;
}

async function list(person: Person = 'learnerA1', query = '') {
  const res = await (await as(person)).get(`${CATALOG}${query}`);
  expectStatus(res, 200);
  return CatalogCoursePage.parse(res.body);
}
const titles = async (person: Person = 'learnerA1', query = '') =>
  (await list(person, query)).data.map((c) => c.title);

async function cover(person: Person = 'adminA') {
  const res = await (await as(person)).upload('/api/v1/assets?kind=image', PNG, 'cover.png');
  expectStatus(res, 201);
  return AssetView.parse(res.body).id;
}

// ── What is visible (D-143) ─────────────────────────────────────────────────────────────────────────────────────────

describe('what the catalog shows (D-143)', () => {
  it('only the current published version of active courses shown in the catalog: no drafts, assigned-only or archived', async () => {
    await listed({ title: 'Listed course' });
    await ready({ title: 'Draft only' });
    await listed({ title: 'Assigned only', visibility: 'assigned_only' });
    const archived = await listed({ title: 'Archived course' });
    expectStatus(
      await (await as('adminA')).post(`${courseUrl(archived)}/archive`, { reason: 'Retired' }),
      200,
    );
    expect(await titles()).toEqual(['Listed course']);
    // Restoring brings it back (D-142).
    expectStatus(
      await (await as('adminA')).post(`${courseUrl(archived)}/restore`, { reason: 'Needed' }),
      200,
    );
    expect(await titles()).toEqual(['Archived course', 'Listed course']);
  });

  it('a new draft changes nothing until published; then only the new version shows, once', async () => {
    const id = await listed({ title: 'Lockout tagout' });
    expectStatus(await (await as('adminA')).post(draftUrl(id), {}), 201);
    await patch(id, { title: 'Lockout tagout 2027', summary: 'Draft summary' });
    expect(await titles()).toEqual(['Lockout tagout']);
    await publish(id);
    const page = await list();
    expect(page.data.map((c) => c.title)).toEqual(['Lockout tagout 2027']);
    expect(page.data[0]!.id).toBe(id);
    const detail = CatalogCourseDetail.parse(
      (await (await as('learnerA1')).get(`${CATALOG}/${id}`)).body,
    );
    expect(detail).toMatchObject({ versionNumber: 2, summary: 'Draft summary' });
  });

  it('visibility is part of the version (D-144): hiding a course takes a new published version', async () => {
    const id = await listed({ title: 'Lockout tagout' });
    expect((await view(id)).publishedVersion).toBe(1);
    expectStatus(await (await as('adminA')).post(draftUrl(id), {}), 201);
    // "Edit course" copies the visibility; the draft is still visible to admins, not yet to learners.
    expect((await view(id)).draft!.visibility).toBe('catalog');
    await patch(id, { visibility: 'assigned_only' });
    expect(await titles()).toEqual(['Lockout tagout']);
    await publish(id);
    expect(await titles()).toEqual([]);
    expectStatus(await (await as('learnerA1')).get(`${CATALOG}/${id}`), 404);
  });

  it('a new course is assigned-only by default; visibility is audited and validated', async () => {
    const created = await (await as('adminA')).post('/api/v1/courses', { title: 'New course' });
    const course = CourseAdminView.parse(created.body);
    expect(course.draft!.visibility).toBe('assigned_only');
    const bad = await (
      await as('adminA')
    ).patch(draftUrl(course.id), { version: course.draft!.version, visibility: 'public' });
    expectStatus(bad, 422);
    expect(fieldsOf(bad)[0]).toMatch(/^visibility:/);
    await patch(course.id, { visibility: 'catalog' });
    const audit = await db.auditEvent.findFirstOrThrow({
      where: { entityId: course.id, action: 'course.draft_updated' },
      orderBy: { occurredAt: 'desc' },
    });
    expect(audit.before).toMatchObject({ visibility: 'assigned_only' });
    expect(audit.after).toMatchObject({ visibility: 'catalog' });
  });

  it('every catalog.browse holder sees the same set; Compliance Viewers and Platform staff are refused', async () => {
    await listed({ title: 'Listed course' });
    await listed({ title: 'Assigned only', visibility: 'assigned_only' });
    for (const person of [
      'adminA',
      'baA1',
      'lmA',
      'lmA1',
      'insA1',
      'learnerA1',
      'learnerA2',
    ] as const) {
      expect(await titles(person), person).toEqual(['Listed course']);
    }
    for (const person of ['cvA', 'cvA1'] as const) {
      expectStatus(await (await as(person)).get(CATALOG), 403);
    }
    const staff = await actors.signIn(emailOf('staff'));
    expectStatus(await staff.get(CATALOG), 403);
  });

  it('a support session is refused (the matrix grants Platform staff no catalog.browse)', async () => {
    await listed();
    const staff = await actors.signIn(emailOf('staff'));
    expectStatus(
      await staff.post('/api/v1/platform/support-sessions', {
        tenantId: f.tenant.A,
        reason: 'Ticket 37: catalog',
      }),
      201,
    );
    expectStatus(await staff.get(CATALOG), 403);
    expectStatus(await staff.get(`${CATALOG}/filters`), 403);
  });

  it('members of a suspended tenant cannot browse the catalog (403 TENANT_SUSPENDED)', async () => {
    await listed();
    // Signed in before the suspension: the next request is refused.
    const s = await as('learnerA1');
    expectStatus(await s.get(CATALOG), 200);
    await db.tenant.update({
      where: { id: f.tenant.A },
      data: { status: 'suspended', suspendedAt: new Date(), suspendedReason: 'test' },
    });
    for (const path of [CATALOG, `${CATALOG}/filters`]) {
      const res = await s.get(path);
      expectStatus(res, 403);
      expect((res.body as { error: { code: string } }).error.code).toBe('TENANT_SUSPENDED');
    }
  });

  it('a member whose membership was deactivated is refused', async () => {
    await listed();
    const s = await as('learnerA1');
    expectStatus(await s.get(CATALOG), 200);
    await db.membership.update({
      where: { id: f.member.learnerA1 },
      data: { status: 'deactivated', deactivatedAt: new Date(), deactivatedReason: 'test' },
    });
    expect([401, 403]).toContain((await s.get(CATALOG)).status);
  });
});

// ── What the detail shows (D-145) ───────────────────────────────────────────────────────────────────────────────────

describe('the course detail (D-145)', () => {
  it('marketing fields and an outline of titles: no lesson text, addresses or file ids', async () => {
    const tagRes = await (await as('adminA')).post('/api/v1/tags', { name: 'Energy' });
    const id = await listed({
      title: 'Lockout tagout',
      level: 'beginner',
      deliveryMode: 'online',
      durationMinutes: 45,
      tagIds: [(tagRes.body as { id: string }).id],
    });
    const res = await (await as('learnerA1')).get(`${CATALOG}/${id}`);
    expectStatus(res, 200);
    const detail = CatalogCourseDetail.parse(res.body);
    expect(detail).toMatchObject({
      id,
      title: 'Lockout tagout',
      category: { name: 'Safety' },
      tags: [{ name: 'Energy' }],
      level: 'beginner',
      deliveryMode: 'online',
      durationMinutes: 45,
      objectives: ['Apply a personal lock'],
      versionNumber: 1,
      hasCover: false,
      totals: { modules: 1, lessons: 2 },
      modules: [
        {
          title: 'Prepare',
          lessons: [
            { title: 'Why isolate', type: 'text', required: true, durationMinutes: 5 },
            { title: 'Regulation', type: 'link', required: false, durationMinutes: null },
          ],
        },
      ],
    });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('SECRET-BODY');
    expect(raw).not.toContain('secret-loto');
    expect(raw).not.toMatch(/"(body|url|assetId|asset)"/);
  });

  it('a course that is not visible is 404 — draft only, assigned only, archived, unknown', async () => {
    const draftOnly = await ready({ title: 'Draft only' });
    const assigned = await listed({ title: 'Assigned only', visibility: 'assigned_only' });
    const archived = await listed({ title: 'Archived' });
    await (await as('adminA')).post(`${courseUrl(archived)}/archive`, { reason: 'Retired' });
    for (const id of [draftOnly, assigned, archived, '0190f0a0-0000-7000-8000-000000000999']) {
      expectStatus(await (await as('learnerA1')).get(`${CATALOG}/${id}`), 404);
      expectStatus(await (await as('adminA')).get(`${CATALOG}/${id}`), 404);
    }
    // A malformed id is the same 404 (UuidParamPipe), never a hint.
    expectStatus(await (await as('learnerA1')).get(`${CATALOG}/not-a-uuid`), 404);
  });
});

// ── Isolation ───────────────────────────────────────────────────────────────────────────────────────────────────────

describe('other tenants (isolation)', () => {
  it('tenant B never sees tenant A’s courses: list, detail and cover are empty or 404', async () => {
    const a = await listed({ title: 'Tenant A course', coverAssetId: await cover() });
    await listed({ title: 'Tenant B course' }, 'adminB');
    expect(await titles('learnerA1')).toEqual(['Tenant A course']);
    for (const person of ['learnerB1', 'adminB', 'baB1'] as const) {
      expect(await titles(person), person).not.toContain('Tenant A course');
      expectStatus(await (await as(person)).get(`${CATALOG}/${a}`), 404);
      expectStatus(await (await as(person)).get(`${CATALOG}/${a}/cover`), 404);
    }
    expect(await titles('learnerB1')).toEqual(['Tenant B course']);
    // One person in both tenants: no catalog until they choose one, then only that tenant's.
    const both = await as('both');
    expectStatus(await both.get(CATALOG), 403);
    expectStatus(
      await both.post('/api/v1/auth/session/tenant', { membershipId: f.member.bothB }),
      200,
    );
    expect(
      CatalogCoursePage.parse((await both.get(CATALOG)).body).data.map((c) => c.title),
    ).toEqual(['Tenant B course']);
    expectStatus(await both.get(`${CATALOG}/${a}`), 404);
    expectStatus(
      await both.post('/api/v1/auth/session/tenant', { membershipId: f.member.bothA }),
      200,
    );
    expect(
      CatalogCoursePage.parse((await both.get(CATALOG)).body).data.map((c) => c.title),
    ).toEqual(['Tenant A course']);
  });

  it('filters naming another tenant’s category or tag never return that tenant’s matching course', async () => {
    const ourTag = (
      (await (await as('adminA')).post('/api/v1/tags', { name: 'Energy' })).body as { id: string }
    ).id;
    await listed({ title: 'Tenant A course', tagIds: [ourTag] });
    const theirCategory = await category('Safety', 'adminB');
    const theirTag = (
      (await (await as('adminB')).post('/api/v1/tags', { name: 'Energy' })).body as { id: string }
    ).id;
    // Tenant B's course matches both of B's ids: only tenancy keeps it out of A's results.
    await listed({ title: 'Tenant B course', category: 'Safety', tagIds: [theirTag] }, 'adminB');
    expect(await titles('learnerB1', `?tagId=${theirTag}`)).toEqual(['Tenant B course']);
    expect(await titles('learnerA1', `?categoryId=${theirCategory}`)).toEqual([]);
    expect(await titles('learnerA1', `?tagId=${theirTag}`)).toEqual([]);
    expect(await titles('learnerA1', `?tagId=${ourTag}`)).toEqual(['Tenant A course']);
  });

  it('a cursor from tenant B’s catalog is refused in tenant A (422), and never widens the list', async () => {
    for (const title of ['B one', 'B two']) await listed({ title }, 'adminB');
    const theirs = await list('learnerB1', '?limit=1');
    expect(theirs.page.nextCursor).not.toBeNull();
    const res = await (
      await as('learnerA1')
    ).get(`${CATALOG}?limit=1&cursor=${encodeURIComponent(theirs.page.nextCursor!)}`);
    expectStatus(res, 422);
    expect(fieldsOf(res)).toEqual(['cursor:invalid']);
  });
});

// ── Search, filters, sort, pagination ───────────────────────────────────────────────────────────────────────────────

describe('search, filters and pages (phase AC "bounded")', () => {
  it('search matches title or summary; filters narrow by category, tag, level, format, language and duration', async () => {
    const tagRes = await (await as('adminA')).post('/api/v1/tags', { name: 'Cranes' });
    const tagId = (tagRes.body as { id: string }).id;
    await listed({
      title: 'Lockout tagout',
      level: 'beginner',
      deliveryMode: 'online',
      durationMinutes: 15,
    });
    await listed({
      title: 'Crane signals',
      summary: 'Hand signals for overhead lifting',
      category: 'Lifting',
      tagIds: [tagId],
      level: 'advanced',
      deliveryMode: 'classroom',
      language: 'hi',
      durationMinutes: 300,
    });
    await listed({ title: 'Forklift basics', durationMinutes: 60 });
    expect(await titles('learnerA1', '?q=crane')).toEqual(['Crane signals']);
    expect(await titles('learnerA1', '?q=OVERHEAD')).toEqual(['Crane signals']);
    expect(await titles('learnerA1', `?categoryId=${await category('Lifting')}`)).toEqual([
      'Crane signals',
    ]);
    expect(await titles('learnerA1', `?tagId=${tagId}`)).toEqual(['Crane signals']);
    expect(await titles('learnerA1', '?level=beginner')).toEqual(['Lockout tagout']);
    expect(await titles('learnerA1', '?deliveryMode=classroom')).toEqual(['Crane signals']);
    expect(await titles('learnerA1', '?language=hi')).toEqual(['Crane signals']);
    expect(await titles('learnerA1', '?duration=max15')).toEqual(['Lockout tagout']);
    expect(await titles('learnerA1', '?duration=max60')).toEqual(['Forklift basics']);
    expect(await titles('learnerA1', '?duration=max240')).toEqual([]);
    expect(await titles('learnerA1', '?duration=over240')).toEqual(['Crane signals']);
    expect(await titles('learnerA1', '?q=lockout&level=advanced')).toEqual([]);
  });

  it('sorts by title or newest, pages with a cursor bound to the query', async () => {
    for (const title of ['Bravo', 'Alpha', 'Charlie']) await listed({ title });
    expect(await titles()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(await titles('learnerA1', '?sort=newest')).toEqual(['Charlie', 'Alpha', 'Bravo']);
    const first = await list('learnerA1', '?limit=2');
    expect(first.data.map((c) => c.title)).toEqual(['Alpha', 'Bravo']);
    const second = await list(
      'learnerA1',
      `?limit=2&cursor=${encodeURIComponent(first.page.nextCursor!)}`,
    );
    expect(second.data.map((c) => c.title)).toEqual(['Charlie']);
    expect(second.page.nextCursor).toBeNull();
    // The same cursor with another filter or sort is refused.
    for (const query of ['?limit=2&sort=newest', '?limit=2&q=a', '?limit=3']) {
      const res = await (
        await as('learnerA1')
      ).get(`${CATALOG}${query}&cursor=${encodeURIComponent(first.page.nextCursor!)}`);
      expectStatus(res, 422);
    }
  });

  it('refuses unbounded or unknown input (422)', async () => {
    const s = await as('learnerA1');
    for (const query of [
      '?limit=101',
      '?limit=0',
      `?q=${'a'.repeat(101)}`,
      '?duration=forever',
      '?sort=popular',
      '?categoryId=nope',
      '?tenantId=00000000-0000-4000-8000-000000000000',
      '?cursor=forged',
    ]) {
      expectStatus(await s.get(`${CATALOG}${query}`), 422);
    }
  });
});

// ── Filter options ──────────────────────────────────────────────────────────────────────────────────────────────────

describe('filter options (3.7b)', () => {
  it('lists only categories and tags on visible courses — never one only a hidden course or another tenant uses', async () => {
    const tag = async (name: string, person: Person = 'adminA') =>
      ((await (await as(person)).post('/api/v1/tags', { name })).body as { id: string }).id;
    await listed({ title: 'Visible', category: 'Safety', tagIds: [await tag('Energy')] });
    await listed({
      title: 'Hidden',
      category: 'Secret category',
      tagIds: [await tag('Secret tag')],
      visibility: 'assigned_only',
    });
    await ready({
      title: 'Draft only',
      category: 'Draft category',
      tagIds: [await tag('Draft tag')],
    });
    const archived = await listed({
      title: 'Archived',
      category: 'Archived category',
      tagIds: [await tag('Archived tag')],
    });
    await (await as('adminA')).post(`${courseUrl(archived)}/archive`, { reason: 'Retired' });
    await listed(
      { title: 'Theirs', category: 'Their category', tagIds: [await tag('Their tag', 'adminB')] },
      'adminB',
    );
    await category('Unused');

    const res = await (await as('learnerA1')).get(`${CATALOG}/filters`);
    expectStatus(res, 200);
    const options = CatalogFilterOptions.parse(res.body);
    expect(options.categories.map((c) => c.name)).toEqual(['Safety']);
    expect(options.tags.map((t) => t.name)).toEqual(['Energy']);
    const theirs = CatalogFilterOptions.parse(
      (await (await as('learnerB1')).get(`${CATALOG}/filters`)).body,
    );
    expect(theirs.categories.map((c) => c.name)).toEqual(['Their category']);
    expect(theirs.tags.map((t) => t.name)).toEqual(['Their tag']);
    expectStatus(await (await as('cvA')).get(`${CATALOG}/filters`), 403);
  });
});

// (3.7b audit) Only the current published version counts: never a superseded one, never the open draft.
describe('filter options follow the current version', () => {
  it('a category or tag only on a superseded version, or only on the open draft, is not listed', async () => {
    const tag = async (name: string) =>
      ((await (await as('adminA')).post('/api/v1/tags', { name })).body as { id: string }).id;
    const id = await listed({
      title: 'Lockout tagout',
      category: 'Old',
      tagIds: [await tag('Old tag')],
    });
    expectStatus(await (await as('adminA')).post(draftUrl(id), {}), 201);
    await patch(id, { categoryId: await category('New'), tagIds: [await tag('New tag')] });
    await publish(id);
    // Version 2 is current; version 3's draft names a category and tag no published version has.
    expectStatus(await (await as('adminA')).post(draftUrl(id), {}), 201);
    await patch(id, { categoryId: await category('Next'), tagIds: [await tag('Next tag')] });
    const options = CatalogFilterOptions.parse(
      (await (await as('learnerA1')).get(`${CATALOG}/filters`)).body,
    );
    expect(options.categories.map((c) => c.name)).toEqual(['New']);
    expect(options.tags.map((t) => t.name)).toEqual(['New tag']);
  });
});

// ── Covers (D-145) ──────────────────────────────────────────────────────────────────────────────────────────────────

describe('covers (D-145)', () => {
  it('a learner gets the cover of a visible course through the catalog, and nothing else', async () => {
    const assetId = await cover();
    const id = await listed({ title: 'With cover', coverAssetId: assetId });
    const plain = await listed({ title: 'Without cover' });
    const hidden = await listed({
      title: 'Assigned only',
      visibility: 'assigned_only',
      coverAssetId: await cover(),
    });
    const page = await list();
    expect(page.data.find((c) => c.id === id)?.hasCover).toBe(true);
    expect(page.data.find((c) => c.id === plain)?.hasCover).toBe(false);
    const res = await (await as('learnerA1')).get(`${CATALOG}/${id}/cover`);
    expectStatus(res, 302);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers.location).toMatch(/^https?:\/\//);
    expectStatus(await (await as('learnerA1')).get(`${CATALOG}/${plain}/cover`), 404);
    expectStatus(await (await as('learnerA1')).get(`${CATALOG}/${hidden}/cover`), 404);
    // The asset routes stay course readers' (D-133): a learner holds no course.read.
    expectStatus(await (await as('learnerA1')).get(`/api/v1/assets/${assetId}/content`), 403);
  });

  it('the cover is the current published version’s, never the draft’s; a version without one is 404', async () => {
    const first = await cover();
    const id = await listed({ title: 'With cover', coverAssetId: first });
    const keyOf = async (assetId: string) =>
      (await db.asset.findUniqueOrThrow({ where: { id: assetId } })).storageKey;
    const location = async () => {
      const res = await (await as('learnerA1')).get(`${CATALOG}/${id}/cover`);
      expectStatus(res, 302);
      return String(res.headers.location);
    };
    expect(await location()).toContain(await keyOf(first));
    expectStatus(await (await as('adminA')).post(draftUrl(id), {}), 201);
    const second = await cover();
    await patch(id, { coverAssetId: second });
    expect(await location()).toContain(await keyOf(first));
    expect(await location()).not.toContain(await keyOf(second));
    await patch(id, { coverAssetId: null });
    await publish(id);
    expectStatus(await (await as('learnerA1')).get(`${CATALOG}/${id}/cover`), 404);
  });

  it('the cover of an archived or never-published course is 404', async () => {
    const archived = await listed({ title: 'Archived', coverAssetId: await cover() });
    await (await as('adminA')).post(`${courseUrl(archived)}/archive`, { reason: 'Retired' });
    const draftOnly = await ready({ title: 'Draft only', coverAssetId: await cover() });
    for (const id of [archived, draftOnly]) {
      expectStatus(await (await as('learnerA1')).get(`${CATALOG}/${id}/cover`), 404);
    }
  });

  it('coverAccess signs only an image that is the cover of a matching version — never another asset', async () => {
    const id = await listed({ title: 'No cover' });
    const loose = await cover(); // a ready image of the tenant, attached to nothing
    const assets = app.get(AssetsService);
    await expect(
      assets.coverAccess(f.tenant.A, { courseId: id, status: 'published' }),
    ).rejects.toMatchObject({ status: 404 });
    // Naming the loose image's id in the version filter cannot reach it either: it covers no version.
    await expect(assets.coverAccess(f.tenant.A, { coverAssetId: loose })).rejects.toMatchObject({
      status: 404,
    });
    // Another tenant's id never matches.
    await expect(assets.coverAccess(f.tenant.B, { courseId: id })).rejects.toMatchObject({
      status: 404,
    });
  });
});
