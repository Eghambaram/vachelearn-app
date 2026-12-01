import type { INestApplication } from '@nestjs/common';
import {
  AssetView,
  CourseAdminView,
  CourseContentView,
  CourseVersionListPage,
  PublishCheckView,
} from '@vachelearn/contracts';
import type { PrismaClient } from '../generated/prisma/client';
import { hashPassword } from '../src/auth/passwords';
import { createTestApp } from './app';
import { resetDatabase, testPrisma } from './db';
import { realActors, TEST_PASSWORD } from './sessions';
import { buildTwoTenants, emailOf, type Person, type TwoTenants } from './two-tenants';

/*
 * Publishing, versions and archive (Slice 3.6; spec §6 AC "publishing creates a stable version number and records
 * publisher/time", "archiving blocks new enrollment"; phase prompt AC "published version cannot be mutated by any
 * endpoint (API test tries each)"; D-022, D-140–D-142) through real sessions and real Postgres.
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
const codeOf = (res: Res) => (res.body as { error?: { code?: string } }).error?.code;
const fieldsOf = (res: Res) =>
  (
    (res.body as { error?: { fieldErrors?: { field: string; code: string }[] } }).error
      ?.fieldErrors ?? []
  ).map((e) => `${e.field}:${e.code}`);

function expectStatus(res: Res, status: number) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
}

const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.from([0, 0, 2, 0]),
  Buffer.from('isomiso2'),
  Buffer.from([0, 0, 0, 8]),
  Buffer.from('free'),
]);

const courseUrl = (id: string) => `/api/v1/courses/${id}`;
const draftUrl = (id: string) => `${courseUrl(id)}/draft`;

async function view(id: string, person: Person = 'adminA') {
  const res = await (await as(person)).get(courseUrl(id));
  expectStatus(res, 200);
  return CourseAdminView.parse(res.body);
}

async function outline(id: string, person: Person = 'adminA') {
  const res = await (await as(person)).get(`${draftUrl(id)}/content`);
  expectStatus(res, 200);
  return CourseContentView.parse(res.body);
}

async function check(id: string, person: Person = 'adminA') {
  const res = await (await as(person)).get(`${courseUrl(id)}/publish-check`);
  expectStatus(res, 200);
  return PublishCheckView.parse(res.body);
}

async function history(id: string, person: Person = 'adminA', query = '') {
  const res = await (await as(person)).get(`${courseUrl(id)}/versions${query}`);
  expectStatus(res, 200);
  return CourseVersionListPage.parse(res.body);
}

/** Runs an outline change with the current token. */
async function change(id: string, method: 'post' | 'patch', path: string, body: object) {
  const { version } = await outline(id);
  const res = await (await as('adminA'))[method](`${draftUrl(id)}${path}`, { version, ...body });
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  return CourseContentView.parse(res.body);
}

async function category(person: Person = 'adminA', name = 'Safety') {
  const res = await (await as(person)).post('/api/v1/categories', { name });
  expectStatus(res, 201);
  return (res.body as { id: string }).id;
}

async function tag(person: Person = 'adminA', name = 'Energy') {
  const res = await (await as(person)).post('/api/v1/tags', { name });
  expectStatus(res, 201);
  return (res.body as { id: string }).id;
}

/** A new, empty course (a draft that fails every check). */
async function bare(person: Person = 'adminA', title = 'Lockout tagout') {
  const res = await (await as(person)).post('/api/v1/courses', { title });
  expectStatus(res, 201);
  return CourseAdminView.parse(res.body).id;
}

/** A draft that passes D-140: basics, one module with a text and a link lesson. */
async function ready(person: Person = 'adminA', title = 'Lockout tagout') {
  const id = await bare(person, title);
  const categoryId = await category(person, `Safety ${title}`);
  const tagId = await tag(person, `Energy ${title}`);
  const { draft } = await view(id, person);
  const res = await (
    await as(person)
  ).patch(draftUrl(id), {
    version: draft!.version,
    summary: 'Isolate hazardous energy before work',
    categoryId,
    tagIds: [tagId],
    objectives: ['Apply a personal lock'],
  });
  expectStatus(res, 200);
  const s = await as(person);
  const add = async (path: string, body: object) => {
    const { version } = CourseContentView.parse((await s.get(`${draftUrl(id)}/content`)).body);
    const r = await s.post(`${draftUrl(id)}${path}`, { version, ...body });
    expectStatus(r, 201);
    return CourseContentView.parse(r.body);
  };
  const withModule = await add('/modules', { title: 'Prepare' });
  const moduleId = withModule.modules[0]!.id;
  await add(`/modules/${moduleId}/lessons`, {
    title: 'Why isolate',
    type: 'text',
    body: 'Stored energy can move.',
  });
  const last = await add(`/modules/${moduleId}/lessons`, {
    title: 'Regulation',
    type: 'link',
    url: 'https://example.com/loto',
    required: false,
  });
  return { id, moduleId, lessons: last.modules[0]!.lessons.map((l) => l.id) };
}

async function publish(id: string, person: Person = 'adminA', note?: string) {
  const c = await check(id, person);
  const res = await (
    await as(person)
  ).post(`${courseUrl(id)}/versions/${c.draftId}/publish`, {
    version: c.version,
    ...(note ? { note } : {}),
  });
  expectStatus(res, 200);
  return { course: CourseAdminView.parse(res.body), versionId: c.draftId };
}

async function startDraft(id: string, person: Person = 'adminA') {
  const res = await (await as(person)).post(draftUrl(id), {});
  expectStatus(res, 201);
  return CourseAdminView.parse(res.body);
}

/** Everything stored for a version, to prove nothing changed. */
async function snapshot(versionId: string) {
  return {
    version: await db.courseVersion.findUniqueOrThrow({ where: { id: versionId } }),
    tags: await db.courseVersionTag.findMany({
      where: { courseVersionId: versionId },
      orderBy: { tagId: 'asc' },
    }),
    modules: await db.courseModule.findMany({
      where: { courseVersionId: versionId },
      orderBy: { position: 'asc' },
    }),
    lessons: await db.lesson.findMany({
      where: { courseVersionId: versionId },
      orderBy: [{ moduleId: 'asc' }, { position: 'asc' }],
    }),
  };
}

// ── Publishing ──────────────────────────────────────────────────────────────────────────────────────────────────────

describe('publishing (D-140, D-141)', () => {
  it('a new course lists every problem; publishing it is a 422 naming each one, and nothing changes', async () => {
    const id = await bare();
    const c = await check(id);
    expect(c.nextVersionNumber).toBe(1);
    expect(c.issues.map((i) => i.code)).toEqual([
      'summary_required',
      'category_required',
      'objective_required',
      'lesson_required',
    ]);
    const res = await (
      await as('adminA')
    ).post(`${courseUrl(id)}/versions/${c.draftId}/publish`, {
      version: c.version,
    });
    expectStatus(res, 422);
    expect(fieldsOf(res)).toEqual([
      'summary:summary_required',
      'categoryId:category_required',
      'objectives:objective_required',
      'modules:lesson_required',
    ]);
    const after = await view(id);
    expect(after).toMatchObject({ status: 'draft', publishedVersion: null });
    expect(await db.auditEvent.count({ where: { action: 'course.published' } })).toBe(0);
  });

  it('lesson problems name the lesson: empty text, processing or failed files, quizzes, empty modules', async () => {
    const { id, moduleId } = await ready();
    const video = AssetView.parse(
      (await (await as('adminA')).upload('/api/v1/assets?kind=video', MP4, 'Demo.mp4')).body,
    );
    expect(video.status).toBe('processing');
    let o = await change(id, 'post', `/modules/${moduleId}/lessons`, {
      title: 'Demo',
      type: 'video',
      assetId: video.id,
    });
    o = await change(id, 'post', `/modules/${moduleId}/lessons`, {
      title: 'Quiz',
      type: 'assessment',
    });
    o = await change(id, 'post', `/modules/${moduleId}/lessons`, { title: 'Notes', type: 'text' });
    o = await change(id, 'post', '/modules', { title: 'Later' });
    const [, , demo, quiz, notes] = o.modules[0]!.lessons.map((l) => l.id);
    const later = o.modules[1]!.id;
    expect((await check(id)).issues.map((i) => i.field)).toEqual([
      `modules.${later}`,
      `lessons.${demo}`,
      `lessons.${quiz}`,
      `lessons.${notes}`,
    ]);
    expect((await check(id)).issues.map((i) => i.code)).toEqual([
      'empty_module',
      'lesson_file_processing',
      'quiz_not_available',
      'lesson_text_missing',
    ]);
    // A file that fails later blocks the lesson (the video job sets it; here directly).
    await db.asset.update({
      where: { id: video.id },
      data: { status: 'failed', failedAt: new Date(), failureReason: 'test' },
    });
    expect((await check(id)).issues.find((i) => i.lessonId === demo)?.code).toBe(
      'lesson_file_failed',
    );
  });

  it('a complete draft becomes version 1: number, publisher, time and note recorded, audited, and the course points at it', async () => {
    const { id } = await ready();
    const before = Date.now();
    const { course, versionId } = await publish(id, 'adminA', 'First release');
    expect(course).toMatchObject({
      status: 'published',
      publishedVersion: 1,
      draft: null,
      canEdit: false,
      canStartDraft: true,
      canPublish: false,
    });
    const v = await db.courseVersion.findUniqueOrThrow({ where: { id: versionId } });
    expect(v).toMatchObject({
      status: 'published',
      versionNumber: 1,
      publishedById: f.user.adminA,
      versionNote: 'First release',
    });
    expect(v.publishedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect((await db.course.findUniqueOrThrow({ where: { id } })).currentPublishedVersionId).toBe(
      versionId,
    );
    const audit = await db.auditEvent.findFirstOrThrow({ where: { action: 'course.published' } });
    expect(audit).toMatchObject({ actorUserId: f.user.adminA, entityType: 'course', entityId: id });
    expect(audit.after).toEqual({ versionId, versionNumber: 1, note: '[set]' });
    const h = await history(id);
    expect(h.data).toEqual([
      expect.objectContaining({
        id: versionId,
        versionNumber: 1,
        title: 'Lockout tagout',
        note: 'First release',
        current: true,
        publishedBy: { displayName: expect.any(String) },
      }),
    ]);
  });

  it('a stale token is 409; a published version cannot be published again; another course’s version is 404', async () => {
    const { id } = await ready();
    const other = await bare('adminA', 'Forklift basics');
    const c = await check(id);
    const s = await as('adminA');
    const stale = await s.post(`${courseUrl(id)}/versions/${c.draftId}/publish`, {
      version: c.version + 1,
    });
    expectStatus(stale, 409);
    expect(codeOf(stale)).toBe('CONFLICT');
    const otherDraft = (await check(other)).draftId;
    expectStatus(
      await s.post(`${courseUrl(id)}/versions/${otherDraft}/publish`, { version: 1 }),
      404,
    );
    await publish(id);
    const again = await s.post(`${courseUrl(id)}/versions/${c.draftId}/publish`, {
      version: c.version + 1,
    });
    expectStatus(again, 409);
    expect(codeOf(again)).toBe('VERSION_PUBLISHED');
    expect(await db.courseVersion.count({ where: { courseId: id, status: 'published' } })).toBe(1);
  });

  it('two publishes of the same draft at once: one wins, one version exists', async () => {
    const { id } = await ready();
    const c = await check(id);
    const s = await as('adminA');
    const results = await Promise.all(
      [0, 1].map(() =>
        s.post(`${courseUrl(id)}/versions/${c.draftId}/publish`, { version: c.version }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await db.courseVersion.findMany({
        where: { courseId: id, status: 'published' },
        select: { versionNumber: true },
      }),
    ).toEqual([{ versionNumber: 1 }]);
  });
});

describe('editing after publish (D-141)', () => {
  it('"Edit course" copies the current version into a new draft; the copy changes, version 1 does not', async () => {
    const { id } = await ready();
    const { versionId: v1 } = await publish(id);
    const v1Before = await snapshot(v1);
    const started = await startDraft(id);
    expect(started).toMatchObject({
      status: 'published',
      publishedVersion: 1,
      canEdit: true,
      canStartDraft: false,
      canPublish: true,
    });
    const draft = started.draft!;
    expect(draft.id).not.toBe(v1);
    expect(draft).toMatchObject({
      title: 'Lockout tagout',
      summary: 'Isolate hazardous energy before work',
      objectives: ['Apply a personal lock'],
    });
    expect(draft.tags.map((t) => t.id)).toEqual(v1Before.tags.map((t) => t.tagId));
    const copy = await snapshot(draft.id);
    expect(copy.modules.map((m) => [m.position, m.title])).toEqual(
      v1Before.modules.map((m) => [m.position, m.title]),
    );
    expect(
      copy.lessons.map((l) => [
        l.position,
        l.title,
        l.type,
        l.required,
        l.completionRule,
        l.body,
        l.url,
      ]),
    ).toEqual(
      v1Before.lessons.map((l) => [
        l.position,
        l.title,
        l.type,
        l.required,
        l.completionRule,
        l.body,
        l.url,
      ]),
    );
    expect(copy.lessons.some((l) => v1Before.lessons.some((o) => o.id === l.id))).toBe(false);
    const audit = await db.auditEvent.findFirstOrThrow({
      where: { action: 'course.draft_created' },
    });
    expect(audit.after).toEqual({ draftId: draft.id, fromVersionNumber: 1 });

    // Change the draft: rename the course and a lesson; version 1 stays as it was.
    const res = await (
      await as('adminA')
    ).patch(draftUrl(id), {
      version: draft.version,
      title: 'Lockout tagout (2027)',
    });
    expectStatus(res, 200);
    const o = await outline(id);
    expect(o.source).toEqual({ status: 'draft', versionNumber: null });
    await change(id, 'patch', `/lessons/${o.modules[0]!.lessons[0]!.id}`, {
      title: 'Why we isolate',
    });
    expect(await snapshot(v1)).toEqual(v1Before);

    const { course } = await publish(id, 'adminA');
    expect(course.publishedVersion).toBe(2);
    const h = await history(id);
    expect(h.data.map((v) => [v.versionNumber, v.title, v.current])).toEqual([
      [2, 'Lockout tagout (2027)', true],
      [1, 'Lockout tagout', false],
    ]);
    expect((await view(id)).draft).toBeNull();
  });

  it('a second draft is refused (409 DRAFT_EXISTS); a course never published cannot start one', async () => {
    const { id } = await ready();
    const res = await (await as('adminA')).post(draftUrl(id), {});
    expectStatus(res, 409);
    expect(codeOf(res)).toBe('DRAFT_EXISTS');
    await publish(id);
    await startDraft(id);
    expect(codeOf(await (await as('adminA')).post(draftUrl(id), {}))).toBe('DRAFT_EXISTS');
  });

  it('"Discard changes" deletes the draft and its outline and restores the published title; audited', async () => {
    const { id } = await ready();
    await publish(id);
    const { draft } = await startDraft(id);
    await (
      await as('adminA')
    ).patch(draftUrl(id), { version: draft!.version, title: 'Renamed draft' });
    const current = await view(id);
    const stale = await (
      await as('adminA')
    ).delete(`${draftUrl(id)}?version=${current.draft!.version - 1}`);
    expectStatus(stale, 409);
    const res = await (
      await as('adminA')
    ).delete(`${draftUrl(id)}?version=${current.draft!.version}`);
    expectStatus(res, 200);
    const after = CourseAdminView.parse(res.body);
    expect(after).toMatchObject({ draft: null, canStartDraft: true, publishedVersion: 1 });
    expect(await db.courseVersion.count({ where: { id: draft!.id } })).toBe(0);
    expect(await db.courseModule.count({ where: { courseVersionId: draft!.id } })).toBe(0);
    expect((await db.course.findUniqueOrThrow({ where: { id } })).title).toBe('Lockout tagout');
    expect(after.title).toBe('Lockout tagout');
    const list = await (await as('adminA')).get('/api/v1/courses');
    expect((list.body as { data: { id: string; title: string }[] }).data[0]!.title).toBe(
      'Lockout tagout',
    );
    expect(await db.auditEvent.count({ where: { action: 'course.draft_discarded' } })).toBe(1);
  });

  it('a never-published course keeps its only draft (409 NEVER_PUBLISHED)', async () => {
    const id = await bare();
    const { draft } = await view(id);
    const res = await (await as('adminA')).delete(`${draftUrl(id)}?version=${draft!.version}`);
    expectStatus(res, 409);
    expect(codeOf(res)).toBe('NEVER_PUBLISHED');
    expect(await db.courseVersion.count({ where: { courseId: id } })).toBe(1);
  });

  it('with no draft, the outline and its lessons read from the current published version, read-only', async () => {
    const { id, lessons } = await ready();
    await publish(id);
    const o = await outline(id);
    expect(o).toMatchObject({ canEdit: false, source: { status: 'published', versionNumber: 1 } });
    expect(o.modules[0]!.lessons.map((l) => l.id)).toEqual(lessons);
    const lesson = await (await as('lmA')).get(`${draftUrl(id)}/lessons/${lessons[0]}`);
    expectStatus(lesson, 200);
    expect((lesson.body as { body: string }).body).toBe('Stored energy can move.');
  });
});

// ── Immutability (phase prompt AC: "API test tries each") ───────────────────────────────────────────────────────────

describe('a published version cannot be changed through any endpoint', () => {
  /** Every endpoint that changes a course draft, aimed at what belongs to version 1. */
  function attempts(id: string, moduleId: string, lessonId: string, version: number) {
    return [
      ['PATCH draft', 'patch', draftUrl(id), { version, title: 'Changed' }],
      ['PATCH draft cover', 'patch', draftUrl(id), { version, coverAssetId: null }],
      ['PATCH draft tags', 'patch', draftUrl(id), { version, tagIds: [] }],
      ['POST module', 'post', `${draftUrl(id)}/modules`, { version, title: 'New' }],
      ['PATCH module', 'patch', `${draftUrl(id)}/modules/${moduleId}`, { version, title: 'X' }],
      ['DELETE module', 'delete', `${draftUrl(id)}/modules/${moduleId}?version=${version}`, null],
      ['PUT module order', 'put', `${draftUrl(id)}/modules/order`, { version, ids: [moduleId] }],
      [
        'POST lesson',
        'post',
        `${draftUrl(id)}/modules/${moduleId}/lessons`,
        { version, title: 'New', type: 'text' },
      ],
      ['PATCH lesson', 'patch', `${draftUrl(id)}/lessons/${lessonId}`, { version, title: 'X' }],
      [
        'POST lesson move',
        'post',
        `${draftUrl(id)}/lessons/${lessonId}/move`,
        { version, moduleId, position: 1 },
      ],
      [
        'PUT lesson order',
        'put',
        `${draftUrl(id)}/modules/${moduleId}/lessons/order`,
        { version, ids: [lessonId] },
      ],
      ['DELETE lesson', 'delete', `${draftUrl(id)}/lessons/${lessonId}?version=${version}`, null],
    ] as const;
  }

  async function run(person: Person, [, method, path, body]: ReturnType<typeof attempts>[number]) {
    const s = await as(person);
    return method === 'delete' ? s.delete(path) : s[method](path, body);
  }

  it('with no draft open, every change is 409 NO_DRAFT and version 1 is unchanged', async () => {
    const { id, moduleId, lessons } = await ready();
    const { versionId } = await publish(id);
    const before = await snapshot(versionId);
    const { version } = before.version;
    for (const attempt of attempts(id, moduleId, lessons[0]!, version)) {
      const res = await run('adminA', attempt);
      expect(res.status, attempt[0]).toBe(409);
      expect(codeOf(res), attempt[0]).toBe('NO_DRAFT');
    }
    expect(await snapshot(versionId)).toEqual(before);
  });

  it('with a new draft open, version 1’s modules and lessons are 404 on every route; the draft token does not reach them', async () => {
    const { id, moduleId, lessons } = await ready();
    const { versionId } = await publish(id);
    const before = await snapshot(versionId);
    const { draft } = await startDraft(id);
    for (const attempt of attempts(id, moduleId, lessons[0]!, draft!.version)) {
      if (attempt[0].startsWith('PATCH draft') || attempt[0] === 'POST module') continue;
      const res = await run('adminA', attempt);
      // The module order lists v1's module as a stranger to the draft (422); everything that looks it up is 404.
      expect([404, 422], attempt[0]).toContain(res.status);
    }
    expect(await snapshot(versionId)).toEqual(before);
    // Publishing names a version: version 1 again is refused.
    const res = await (
      await as('adminA')
    ).post(`${courseUrl(id)}/versions/${versionId}/publish`, {
      version: before.version.version,
    });
    expect(codeOf(res)).toBe('VERSION_PUBLISHED');
  });

  it('the database refuses changes to a published version, its tags and outline, and to the current-version pointer', async () => {
    const { id, moduleId, lessons } = await ready();
    const { versionId: v1 } = await publish(id);
    await expect(
      db.courseVersion.update({ where: { id: v1 }, data: { title: 'Changed' } }),
    ).rejects.toThrow(/published course version cannot change/);
    await expect(db.courseVersion.delete({ where: { id: v1 } })).rejects.toThrow(
      /published course version cannot change/,
    );
    await expect(
      db.courseVersionTag.deleteMany({ where: { courseVersionId: v1 } }),
    ).rejects.toThrow(/tags cannot change/);
    await expect(
      db.courseModule.update({ where: { id: moduleId }, data: { title: 'X' } }),
    ).rejects.toThrow(/outline cannot change/);
    await expect(db.lesson.delete({ where: { id: lessons[0]! } })).rejects.toThrow(
      /outline cannot change/,
    );
    // The pointer: never cleared, never to a draft, never to another course's version, never backwards.
    await expect(
      db.course.update({ where: { id }, data: { currentPublishedVersionId: null } }),
    ).rejects.toThrow(/never cleared/);
    const { draft } = await startDraft(id);
    await expect(
      db.course.update({ where: { id }, data: { currentPublishedVersionId: draft!.id } }),
    ).rejects.toThrow(/published version of this course/);
    const other = await ready('adminA', 'Forklift basics');
    const { versionId: otherV1 } = await publish(other.id);
    await expect(
      db.course.update({ where: { id }, data: { currentPublishedVersionId: otherV1 } }),
    ).rejects.toThrow(/published version of this course/);
    await publish(id);
    await expect(
      db.course.update({ where: { id }, data: { currentPublishedVersionId: v1 } }),
    ).rejects.toThrow(/only moves forward/);
    // A note belongs to a published version.
    const { draft: d3 } = await startDraft(id);
    await expect(
      db.courseVersion.update({ where: { id: d3!.id }, data: { versionNote: 'Early' } }),
    ).rejects.toThrow(/course_versions_note_at_publish/);
  });
});

// ── Archive ─────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('archive and restore (D-142)', () => {
  it('archiving needs a reason, is audited, freezes the draft and keeps the history readable; restoring reverses it', async () => {
    const { id, moduleId } = await ready();
    await publish(id);
    const { draft } = await startDraft(id);
    const s = await as('adminA');
    expectStatus(await s.post(`${courseUrl(id)}/archive`, {}), 422);
    expectStatus(await s.post(`${courseUrl(id)}/archive`, { reason: 'x' }), 422);
    const res = await s.post(`${courseUrl(id)}/archive`, { reason: 'Replaced by the 2027 course' });
    expectStatus(res, 200);
    const archived = CourseAdminView.parse(res.body);
    expect(archived).toMatchObject({
      status: 'archived',
      canEdit: false,
      canPublish: false,
      canStartDraft: false,
      archived: { reason: 'Replaced by the 2027 course' },
    });
    // Readers see that it is archived, not why (free text).
    expect((await view(id, 'lmA')).archived).toEqual({ at: archived.archived!.at, reason: null });
    const audit = await db.auditEvent.findFirstOrThrow({ where: { action: 'course.archived' } });
    expect(audit).toMatchObject({
      reason: 'Replaced by the 2027 course',
      after: { status: 'archived' },
    });

    const d = (await db.courseVersion.findUniqueOrThrow({ where: { id: draft!.id } })).version;
    for (const [name, attempt] of [
      ['edit basics', () => s.patch(draftUrl(id), { version: d, title: 'Changed' })],
      ['add module', () => s.post(`${draftUrl(id)}/modules`, { version: d, title: 'X' })],
      [
        'rename module',
        () => s.patch(`${draftUrl(id)}/modules/${moduleId}`, { version: d, title: 'X' }),
      ],
      ['publish', () => s.post(`${courseUrl(id)}/versions/${draft!.id}/publish`, { version: d })],
      ['discard', () => s.delete(`${draftUrl(id)}?version=${d}`)],
    ] as const) {
      const r = await attempt();
      expect(r.status, name).toBe(409);
      expect(codeOf(r), name).toBe('COURSE_ARCHIVED');
    }
    expect((await history(id)).data).toHaveLength(1);
    expect((await outline(id)).canEdit).toBe(false);
    const again = await s.post(`${courseUrl(id)}/archive`, { reason: 'Again' });
    expect(codeOf(again)).toBe('INVALID_STATE');

    const restored = await s.post(`${courseUrl(id)}/restore`, { reason: 'Archived by mistake' });
    expectStatus(restored, 200);
    expect(CourseAdminView.parse(restored.body)).toMatchObject({
      status: 'published',
      archived: null,
      canEdit: true,
      canPublish: true,
    });
    expect(codeOf(await s.post(`${courseUrl(id)}/restore`, { reason: 'Again' }))).toBe(
      'INVALID_STATE',
    );
    const restoredAudit = await db.auditEvent.findFirstOrThrow({
      where: { action: 'course.restored' },
    });
    expect(restoredAudit).toMatchObject({
      reason: 'Archived by mistake',
      after: { status: 'active' },
    });
  });

  it('an archived course cannot start a draft; the list filters archived courses by status', async () => {
    const { id } = await ready();
    await publish(id);
    await (await as('adminA')).post(`${courseUrl(id)}/archive`, { reason: 'Retired' });
    const res = await (await as('adminA')).post(draftUrl(id), {});
    expect(codeOf(res)).toBe('COURSE_ARCHIVED');
    const list = async (q: string) =>
      (
        (await (await as('adminA')).get(`/api/v1/courses${q}`)).body as { data: { id: string }[] }
      ).data.map((c) => c.id);
    expect(await list('?status=archived')).toEqual([id]);
    expect(await list('?status=published')).toEqual([]);
  });

  it('the database freezes an archived course’s draft: no update, no new outline rows, no new draft, no delete', async () => {
    const { id, moduleId } = await ready();
    const draftId = (await view(id)).draft!.id;
    await (await as('adminA')).post(`${courseUrl(id)}/archive`, { reason: 'Retired' });
    await expect(
      db.courseVersion.update({ where: { id: draftId }, data: { title: 'Changed' } }),
    ).rejects.toThrow(/archived course/);
    await expect(db.courseVersion.delete({ where: { id: draftId } })).rejects.toThrow(
      /archived course/,
    );
    await expect(
      db.courseModule.create({
        data: { tenantId: f.tenant.A, courseVersionId: draftId, position: 9, title: 'X' },
      }),
    ).rejects.toThrow(/archived course/);
    await expect(
      db.courseModule.update({ where: { id: moduleId }, data: { title: 'X' } }),
    ).rejects.toThrow(/archived course/);
    await expect(
      db.courseVersionTag.deleteMany({ where: { courseVersionId: draftId } }),
    ).rejects.toThrow(/archived course/);
  });
});

// ── Who may ─────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('who may publish, edit and archive (matrix course.publish / course.archive: Tenant Admin)', () => {
  it('course readers see the check and the history; every change is 403 and changes nothing', async () => {
    const { id } = await ready();
    const { versionId } = await publish(id);
    const { draft } = await startDraft(id);
    for (const person of ['baA1', 'lmA', 'lmA1', 'cvA', 'cvA1'] as const) {
      const v = await view(id, person);
      expect(v, person).toMatchObject({
        canPublish: false,
        canArchive: false,
        canStartDraft: false,
      });
      expect((await check(id, person)).draftId).toBe(draft!.id);
      expect((await history(id, person)).data.map((x) => x.id)).toEqual([versionId]);
      const s = await as(person);
      for (const res of [
        await s.post(`${courseUrl(id)}/versions/${draft!.id}/publish`, { version: draft!.version }),
        await s.delete(`${draftUrl(id)}?version=${draft!.version}`),
        await s.post(draftUrl(id), {}),
        await s.post(`${courseUrl(id)}/archive`, { reason: 'Not mine' }),
        await s.post(`${courseUrl(id)}/restore`, { reason: 'Not mine' }),
      ]) {
        expect(res.status, person).toBe(403);
      }
    }
    expect((await view(id)).draft!.id).toBe(draft!.id);
    expect(await db.courseVersion.count({ where: { courseId: id } })).toBe(2);
  });

  it('a learner is refused (403); an instructor has no course reach (404)', async () => {
    const { id } = await ready();
    expectStatus(await (await as('learnerA1')).get(`${courseUrl(id)}/publish-check`), 403);
    expectStatus(await (await as('learnerA1')).get(`${courseUrl(id)}/versions`), 403);
    expectStatus(await (await as('insA1')).get(`${courseUrl(id)}/publish-check`), 404);
    expectStatus(await (await as('insA1')).get(`${courseUrl(id)}/versions`), 404);
  });

  it('a support session reads the check and history; publishing and archiving are 403 SUPPORT_READ_ONLY', async () => {
    const { id } = await ready();
    const staff = await actors.signIn(emailOf('staff'));
    await staff.post('/api/v1/platform/support-sessions', {
      tenantId: f.tenant.A,
      reason: 'Ticket 36: publishing',
    });
    const c = await staff.get(`${courseUrl(id)}/publish-check`);
    expectStatus(c, 200);
    expectStatus(await staff.get(`${courseUrl(id)}/versions`), 200);
    const { draftId, version } = PublishCheckView.parse(c.body);
    for (const res of [
      await staff.post(`${courseUrl(id)}/versions/${draftId}/publish`, { version }),
      await staff.post(`${courseUrl(id)}/archive`, { reason: 'Support' }),
    ]) {
      expectStatus(res, 403);
      expect(codeOf(res)).toBe('SUPPORT_READ_ONLY');
    }
  });

  it('live revocation: a Tenant Admin whose role was removed cannot publish', async () => {
    const { id } = await ready();
    const c = await check(id);
    await db.roleAssignment.updateMany({
      where: { membershipId: f.member.adminA },
      data: { revokedAt: new Date(), revokedReason: 'test' },
    });
    const res = await (
      await as('adminA')
    ).post(`${courseUrl(id)}/versions/${c.draftId}/publish`, {
      version: c.version,
    });
    expect([401, 403]).toContain(res.status);
    expect(await db.courseVersion.count({ where: { courseId: id, status: 'published' } })).toBe(0);
  });
});

// ── Isolation ───────────────────────────────────────────────────────────────────────────────────────────────────────

describe('ids from elsewhere (isolation)', () => {
  it('another tenant gets 404 on every publishing route for tenant A’s course, and nothing changes', async () => {
    const { id } = await ready();
    const { versionId } = await publish(id);
    const { draft } = await startDraft(id);
    for (const person of ['adminB', 'baB1', 'both'] as const) {
      const s = await as(person);
      for (const [name, res] of [
        ['check', await s.get(`${courseUrl(id)}/publish-check`)],
        ['versions', await s.get(`${courseUrl(id)}/versions`)],
        [
          'publish',
          await s.post(`${courseUrl(id)}/versions/${draft!.id}/publish`, {
            version: draft!.version,
          }),
        ],
        ['start draft', await s.post(draftUrl(id), {})],
        ['discard', await s.delete(`${draftUrl(id)}?version=${draft!.version}`)],
        ['archive', await s.post(`${courseUrl(id)}/archive`, { reason: 'Theirs' })],
        ['restore', await s.post(`${courseUrl(id)}/restore`, { reason: 'Theirs' })],
      ] as const) {
        // `both` is a learner in A and a Learning Manager in B; signed into B its course reach is B's only.
        expect([403, 404], `${person} ${name}`).toContain(res.status);
        if (person === 'adminB') expect(res.status, name).toBe(404);
      }
    }
    expect((await view(id)).draft!.id).toBe(draft!.id);
    expect((await history(id)).data.map((v) => v.id)).toEqual([versionId]);
    expect(
      await db.auditEvent.count({ where: { tenantId: f.tenant.B, entityType: 'course' } }),
    ).toBe(0);
  });

  it('tenant A’s draft named under tenant B’s own course is 404; B publishes only its own', async () => {
    const a = await ready();
    const b = await ready('adminB', 'Crane signals');
    const aDraft = (await check(a.id)).draftId;
    const res = await (
      await as('adminB')
    ).post(`${courseUrl(b.id)}/versions/${aDraft}/publish`, {
      version: 1,
    });
    expectStatus(res, 404);
    expect(await db.courseVersion.count({ where: { id: aDraft, status: 'published' } })).toBe(0);
    await publish(b.id, 'adminB');
    expect((await view(a.id)).publishedVersion).toBeNull();
  });

  it('a history cursor is bound to its course: reused on another course it is 422', async () => {
    const { id } = await ready();
    await publish(id);
    await startDraft(id);
    await publish(id);
    const first = await history(id, 'adminA', '?limit=1');
    expect(first.data.map((v) => v.versionNumber)).toEqual([2]);
    const next = await history(id, 'adminA', `?limit=1&cursor=${first.page.nextCursor}`);
    expect(next.data.map((v) => v.versionNumber)).toEqual([1]);
    expect(next.page.nextCursor).toBeNull();
    const other = await ready('adminA', 'Forklift basics');
    const res = await (
      await as('adminA')
    ).get(`${courseUrl(other.id)}/versions?limit=1&cursor=${first.page.nextCursor}`);
    expectStatus(res, 422);
  });
});

describe('review fixes (isolation audit 3.6a)', () => {
  it('tenant A’s history cursor used by tenant B on its own course is 422', async () => {
    const a = await ready();
    await publish(a.id);
    await startDraft(a.id);
    await publish(a.id);
    const cursor = (await history(a.id, 'adminA', '?limit=1')).page.nextCursor;
    const b = await ready('adminB', 'Crane signals');
    await publish(b.id, 'adminB');
    const res = await (
      await as('adminB')
    ).get(`${courseUrl(b.id)}/versions?limit=1&cursor=${cursor}`);
    expectStatus(res, 422);
  });

  it('another tenant cannot read a published course’s outline or lessons through the no-draft fallback (404)', async () => {
    const { id, lessons } = await ready();
    await publish(id);
    for (const person of ['adminB', 'baB1'] as const) {
      const s = await as(person);
      expectStatus(await s.get(`${draftUrl(id)}/content`), 404);
      expectStatus(await s.get(`${draftUrl(id)}/lessons/${lessons[0]}`), 404);
    }
  });

  it('"Edit course" copies only tenant A’s own rows: tags, category, cover and lesson files stay in the tenant', async () => {
    const { id } = await ready();
    await publish(id);
    const { draft } = await startDraft(id);
    const copy = await snapshot(draft!.id);
    expect(copy.version.tenantId).toBe(f.tenant.A);
    const tagTenants = await db.tag.findMany({
      where: { id: { in: copy.tags.map((t) => t.tagId) } },
      select: { tenantId: true },
    });
    expect(tagTenants.map((t) => t.tenantId)).toEqual([f.tenant.A]);
    const cat = await db.category.findUniqueOrThrow({ where: { id: copy.version.categoryId! } });
    expect(cat.tenantId).toBe(f.tenant.A);
    expect(
      [...copy.tags, ...copy.modules, ...copy.lessons].every((r) => r.tenantId === f.tenant.A),
    ).toBe(true);
  });

  it('a draft change waiting behind an uncommitted archive is refused once the archive commits (FOR SHARE)', async () => {
    const { id } = await ready();
    const draftId = (await view(id)).draft!.id;
    let late: Promise<unknown> | undefined;
    await db.$transaction(async (tx) => {
      await tx.course.update({
        where: { id },
        data: {
          status: 'archived',
          archivedAt: new Date(),
          archivedReason: 'Retired',
          archivedById: f.user.adminA,
        },
      });
      // Another connection changes the draft while the archive is uncommitted: it must wait on the course row.
      late = db.courseVersion.update({ where: { id: draftId }, data: { title: 'Changed late' } });
      late.catch(() => undefined);
      await new Promise((r) => setTimeout(r, 300));
    });
    await expect(late).rejects.toThrow(/archived course/);
    expect((await db.courseVersion.findUniqueOrThrow({ where: { id: draftId } })).title).toBe(
      'Lockout tagout',
    );
  });
});

describe('the course list follows the current published version (3.3 known issue)', () => {
  it('with no draft, metadata filters match the current version, not an older one', async () => {
    const { id } = await ready();
    const s = await as('adminA');
    const draft1 = (await view(id)).draft!;
    await s.patch(draftUrl(id), { version: draft1.version, level: 'beginner' });
    await publish(id);
    const { draft } = await startDraft(id);
    await s.patch(draftUrl(id), { version: draft!.version, level: 'advanced' });
    await publish(id);
    const ids = async (q: string) =>
      ((await s.get(`/api/v1/courses${q}`)).body as { data: { id: string }[] }).data.map(
        (c) => c.id,
      );
    expect(await ids('?level=advanced')).toEqual([id]);
    expect(await ids('?level=beginner')).toEqual([]);
    expect(await ids('?status=published')).toEqual([id]);
    expect(await ids('?status=draft')).toEqual([]);
  });
});
