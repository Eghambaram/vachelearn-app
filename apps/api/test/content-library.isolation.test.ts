import type { INestApplication } from '@nestjs/common';
import {
  AssetView,
  ContentItemListPage,
  ContentItemView,
  CourseAdminView,
  CourseContentView,
} from '@vachelearn/contracts';
import type { PrismaClient } from '../generated/prisma/client';
import { hashPassword } from '../src/auth/passwords';
import { createTestApp } from './app';
import { resetDatabase, testPrisma } from './db';
import { realActors, TEST_PASSWORD } from './sessions';
import { buildTwoTenants, emailOf, type Person, type TwoTenants } from './two-tenants';

/*
 * Content library (Slice 3.9a, D-158; matrix `content.read`, `content.manage`) through real sessions, real Postgres and
 * the local RustFS test bucket: every lesson upload joins the library; titles and details are edited with optimistic
 * concurrency; archived items stay on lessons and cannot be newly attached; another tenant's item is always 404.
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
  sessions.clear();
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

type Session = Awaited<ReturnType<ReturnType<typeof realActors>['signIn']>>;
const sessions = new Map<string, Session>();
async function as(person: Person) {
  const cached = sessions.get(person);
  if (cached) return cached;
  const s = await actors.signIn(emailOf(person));
  sessions.set(person, s);
  return s;
}

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n',
);
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.from([0, 0, 2, 0]),
  Buffer.from('isomiso2'),
  Buffer.from([0, 0, 0, 8]),
  Buffer.from('free'),
]);

async function upload(person: Person, kind: string, content: Buffer, name: string) {
  const res = await (await as(person)).upload(`/api/v1/assets?kind=${kind}`, content, name);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return AssetView.parse(res.body);
}
const item = async (person: Person, id: string) =>
  (await as(person)).get(`/api/v1/content-items/${id}`);
const list = async (person: Person, query = '') =>
  (await as(person)).get(`/api/v1/content-items${query}`);

async function documentItem(person: Person = 'adminA', name = 'Lockout steps.pdf') {
  const asset = await upload(person, 'document', PDF, name);
  expect(asset.contentItemId).not.toBeNull();
  const res = await item(person, asset.contentItemId!);
  expect(res.status).toBe(200);
  return ContentItemView.parse(res.body);
}

/** A draft course with one document lesson, returned with its ids. */
async function courseWithDocLesson(person: Person = 'adminA') {
  const s = await as(person);
  const created = await s.post('/api/v1/courses', { title: 'Lockout tagout' });
  expect(created.status).toBe(201);
  const id = CourseAdminView.parse(created.body).id;
  const base = `/api/v1/courses/${id}/draft`;
  const version = async () =>
    CourseContentView.parse((await s.get(`${base}/content`)).body).version;
  const withModule = CourseContentView.parse(
    (await s.post(`${base}/modules`, { version: await version(), title: 'Prepare' })).body,
  );
  const moduleId = withModule.modules[0]!.id;
  const withLesson = CourseContentView.parse(
    (
      await s.post(`${base}/modules/${moduleId}/lessons`, {
        version: await version(),
        title: 'Read the steps',
        type: 'document',
      })
    ).body,
  );
  const lessonId = withLesson.modules[0]!.lessons[0]!.id;
  const attach = async (assetId: string) =>
    s.patch(`${base}/lessons/${lessonId}`, { version: await version(), assetId });
  return { id, lessonId, attach };
}

describe('the library (D-158)', () => {
  it('every lesson upload joins the library, titled from the file name; covers never do', async () => {
    const doc = await documentItem('adminA', 'Lockout steps.pdf');
    expect(doc).toMatchObject({
      title: 'Lockout steps',
      kind: 'document',
      status: 'active',
      usedInLessons: 0,
      usage: [],
      createdBy: { displayName: expect.any(String) },
    });
    expect(doc.file).toMatchObject({
      contentType: 'application/pdf',
      fileName: 'Lockout steps.pdf',
    });
    const video = await upload('adminA', 'video', MP4, 'Demo.mp4');
    expect(video.contentItemId).not.toBeNull();
    const cover = await upload('adminA', 'image', PNG, 'cover.png');
    expect(cover.contentItemId).toBeNull();
    expect(await db.contentItem.count({ where: { tenantId: f.tenant.A } })).toBe(2);
    expect(
      await db.auditEvent.count({
        where: { action: 'content_item.created', tenantId: f.tenant.A },
      }),
    ).toBe(2);
  });

  it('lists newest first or by title, filters by type and search, pages with a cursor', async () => {
    await documentItem('adminA', 'Beta.pdf');
    await documentItem('adminA', 'Alpha.pdf');
    await upload('adminA', 'video', MP4, 'Gamma.mp4');
    const newest = ContentItemListPage.parse((await list('adminA')).body);
    expect(newest.data.map((i) => i.title)).toEqual(['Gamma', 'Alpha', 'Beta']);
    const byTitle = ContentItemListPage.parse((await list('adminA', '?sort=title&limit=2')).body);
    expect(byTitle.data.map((i) => i.title)).toEqual(['Alpha', 'Beta']);
    const next = ContentItemListPage.parse(
      (await list('adminA', `?sort=title&limit=2&cursor=${byTitle.page.nextCursor}`)).body,
    );
    expect(next.data.map((i) => i.title)).toEqual(['Gamma']);
    const videos = ContentItemListPage.parse((await list('adminA', '?kind=video')).body);
    expect(videos.data.map((i) => i.title)).toEqual(['Gamma']);
    const search = ContentItemListPage.parse((await list('adminA', '?search=alp')).body);
    expect(search.data.map((i) => i.title)).toEqual(['Alpha']);
    // A cursor is bound to its query.
    expect(
      (await list('adminA', `?sort=newest&limit=2&cursor=${byTitle.page.nextCursor}`)).status,
    ).toBe(422);
    expect((await list('adminA', '?limit=500')).status).toBe(422);
    expect((await list('adminA', '?tenantId=x')).status).toBe(422);
  });

  it('edits title and details with a version; a stale version is 409; audited without the description text', async () => {
    const doc = await documentItem();
    const s = await as('adminA');
    const res = await s.patch(`/api/v1/content-items/${doc.id}`, {
      version: doc.version,
      title: 'Lockout steps (Pune)',
      description: 'Read before the practical.',
      language: 'en',
      durationMinutes: 10,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(ContentItemView.parse(res.body)).toMatchObject({
      title: 'Lockout steps (Pune)',
      description: 'Read before the practical.',
      language: 'en',
      durationMinutes: 10,
      version: doc.version + 1,
    });
    const stale = await s.patch(`/api/v1/content-items/${doc.id}`, {
      version: doc.version,
      title: 'Again',
    });
    expect(stale.status).toBe(409);
    const audit = await db.auditEvent.findFirstOrThrow({
      where: { action: 'content_item.updated', entityId: doc.id },
    });
    expect(JSON.stringify(audit.after)).not.toContain('Read before');
    for (const body of [
      { version: doc.version + 1 },
      { version: doc.version + 1, title: '' },
      { version: doc.version + 1, title: 'Bad‮Title' },
      { version: doc.version + 1, durationMinutes: 0 },
      { version: doc.version + 1, language: 'English!' },
      { version: doc.version + 1, title: 'x', assetId: doc.file.assetId },
    ]) {
      expect(
        (await s.patch(`/api/v1/content-items/${doc.id}`, body)).status,
        JSON.stringify(body),
      ).toBe(422);
    }
  });

  it('shows where a file is used, and an archived file stays on its lesson but cannot be newly attached', async () => {
    const doc = await documentItem();
    const c = await courseWithDocLesson();
    expect((await c.attach(doc.file.assetId)).status).toBe(200);
    const used = ContentItemView.parse((await item('adminA', doc.id)).body);
    expect(used.usedInLessons).toBe(1);
    expect(used.usage).toEqual([
      {
        courseId: c.id,
        courseTitle: 'Lockout tagout',
        versionNumber: null,
        versionStatus: 'draft',
        lessonId: c.lessonId,
        lessonTitle: 'Read the steps',
      },
    ]);

    const s = await as('adminA');
    expect((await s.post(`/api/v1/content-items/${doc.id}/archive`, {})).status).toBe(422);
    const archived = await s.post(`/api/v1/content-items/${doc.id}/archive`, {
      reason: 'Replaced',
    });
    expect(archived.status).toBe(200);
    expect(ContentItemView.parse(archived.body)).toMatchObject({
      status: 'archived',
      archivedReason: 'Replaced',
      usedInLessons: 1,
    });
    expect(
      (await s.post(`/api/v1/content-items/${doc.id}/archive`, { reason: 'Again' })).status,
    ).toBe(409);
    // Still on its lesson.
    expect((await db.lesson.findUniqueOrThrow({ where: { id: c.lessonId } })).assetId).toBe(
      doc.file.assetId,
    );
    // Not newly attached elsewhere.
    const other = await courseWithDocLesson();
    const refused = await other.attach(doc.file.assetId);
    expect(refused.status).toBe(422);
    expect(refused.body.error.fieldErrors[0]).toMatchObject({ field: 'assetId', code: 'archived' });
    // Archived items leave the default list and show under status=archived.
    expect(ContentItemListPage.parse((await list('adminA')).body).data).toHaveLength(0);
    expect(
      ContentItemListPage.parse((await list('adminA', '?status=archived')).body).data,
    ).toHaveLength(1);
    const restored = await s.post(`/api/v1/content-items/${doc.id}/restore`, { reason: 'Back' });
    expect(restored.status).toBe(200);
    expect((await other.attach(doc.file.assetId)).status).toBe(200);
    expect(
      await db.auditEvent.count({
        where: {
          entityId: doc.id,
          action: { in: ['content_item.archived', 'content_item.restored'] },
        },
      }),
    ).toBe(2);
  });

  it('an archive waits for a lesson save that holds the item, so an archived item is never newly attached', async () => {
    const doc = await documentItem();
    const s = await as('adminA');
    let archive: Promise<{ status: number }> | undefined;
    let settledEarly = false;
    await db.$transaction(async (tx) => {
      // What a lesson save's attach check holds until it commits (course-content assertAsset).
      await tx.$queryRaw`SELECT 1 FROM content_items WHERE id = ${doc.id}::uuid FOR SHARE`;
      archive = s.post(`/api/v1/content-items/${doc.id}/archive`, { reason: 'Replaced' });
      void archive.then(() => (settledEarly = true));
      await new Promise((r) => setTimeout(r, 500));
      expect(settledEarly).toBe(false);
    });
    expect((await archive!).status).toBe(200);
  });

  it('a lesson save reads the item under a lock: it waits for an archive in flight, then refuses it', async () => {
    const doc = await documentItem();
    const c = await courseWithDocLesson();
    let attach:
      Promise<{ status: number; body: { error?: { fieldErrors?: unknown[] } } }> | undefined;
    let settledEarly = false;
    await db.$transaction(async (tx) => {
      // An archive in flight: the row is locked and changed, not yet committed.
      await tx.$executeRaw`UPDATE content_items SET status = 'archived', archived_at = now(),
        archived_reason = 'Replaced', archived_by_id = created_by_id WHERE id = ${doc.id}::uuid`;
      attach = c.attach(doc.file.assetId);
      void attach.then(() => (settledEarly = true));
      await new Promise((r) => setTimeout(r, 1500));
      expect(settledEarly).toBe(false);
    });
    const refused = await attach!;
    expect(refused.status).toBe(422);
    expect(refused.body.error?.fieldErrors?.[0]).toMatchObject({
      field: 'assetId',
      code: 'archived',
    });
  });

  it('a lesson file without a library item reads as unknown when attached', async () => {
    const doc = await documentItem();
    await db.contentItem.delete({ where: { id: doc.id } });
    const refused = await (await courseWithDocLesson()).attach(doc.file.assetId);
    expect(refused.status).toBe(422);
    expect(refused.body.error.fieldErrors[0]).toMatchObject({
      field: 'assetId',
      code: 'not_found',
    });
  });

  it('the database refuses a library item for a cover image or another tenant’s file', async () => {
    const cover = await upload('adminA', 'image', PNG, 'cover.png');
    await expect(
      db.contentItem.create({ data: { tenantId: f.tenant.A, assetId: cover.id, title: 'Cover' } }),
    ).rejects.toThrow();
    const doc = await upload('adminA', 'document', PDF, 'a.pdf');
    await expect(
      db.contentItem.create({ data: { tenantId: f.tenant.B, assetId: doc.id, title: 'Stolen' } }),
    ).rejects.toThrow();
  });
});

describe('isolation and permissions', () => {
  it('tenant B never sees, reads, edits, archives or attaches tenant A items (404, nothing changes)', async () => {
    const doc = await documentItem('adminA');
    expect(ContentItemListPage.parse((await list('adminB')).body).data).toHaveLength(0);
    expect((await list('adminB', `?search=Lockout`)).body.data).toHaveLength(0);
    const b = await as('adminB');
    expect((await b.get(`/api/v1/content-items/${doc.id}`)).status).toBe(404);
    expect(
      (await b.patch(`/api/v1/content-items/${doc.id}`, { version: doc.version, title: 'Mine' }))
        .status,
    ).toBe(404);
    expect(
      (await b.post(`/api/v1/content-items/${doc.id}/archive`, { reason: 'Not needed any more' }))
        .status,
    ).toBe(404);
    expect(
      (await b.post(`/api/v1/content-items/${doc.id}/restore`, { reason: 'Not needed any more' }))
        .status,
    ).toBe(404);
    const bCourse = await courseWithDocLesson('adminB');
    const attach = await bCourse.attach(doc.file.assetId);
    expect(attach.status).toBe(422);
    expect(attach.body.error.fieldErrors[0]).toMatchObject({ field: 'assetId', code: 'not_found' });
    const row = await db.contentItem.findUniqueOrThrow({ where: { id: doc.id } });
    expect(row).toMatchObject({ title: doc.title, status: 'active', version: doc.version });
  });

  it('a cursor from tenant A is refused for tenant B', async () => {
    await documentItem('adminA', 'One.pdf');
    await documentItem('adminA', 'Two.pdf');
    const page = ContentItemListPage.parse((await list('adminA', '?limit=1')).body);
    expect(page.page.nextCursor).not.toBeNull();
    expect((await list('adminB', `?limit=1&cursor=${page.page.nextCursor}`)).status).toBe(422);
  });

  it('only Tenant Admins read or manage the library; branch-scoped and other roles are refused (403)', async () => {
    const doc = await documentItem('adminA');
    for (const person of ['baA1', 'lmA', 'cvA', 'insA1', 'learnerA1'] as const) {
      const s = await as(person);
      expect((await s.get('/api/v1/content-items')).status, person).toBe(403);
      expect((await s.get(`/api/v1/content-items/${doc.id}`)).status, person).toBe(403);
      expect(
        (await s.patch(`/api/v1/content-items/${doc.id}`, { version: doc.version, title: 'x' }))
          .status,
        person,
      ).toBe(403);
      expect(
        (await s.post(`/api/v1/content-items/${doc.id}/archive`, { reason: 'Not needed any more' }))
          .status,
      ).toBe(403);
    }
    expect((await db.contentItem.findUniqueOrThrow({ where: { id: doc.id } })).status).toBe(
      'active',
    );
  });
});
