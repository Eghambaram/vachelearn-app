import { Inject, Injectable } from '@nestjs/common';
import {
  coursePublishIssues,
  type CourseAdminView,
  type CourseLifecycleBody,
  type CoursePublishIssue,
  type CourseVersionListPage,
  type CourseVersionListQuery,
  type PublishCheckView,
  type PublishVersionBody,
} from '@vachelearn/contracts';
import type { z } from 'zod';
import { readsCourses } from '../access/reach';
import type { RequestContext } from '../access/request-context';
import { AuditService, type Tx } from '../audit/audit.service';
import { ApiException } from '../common/errors/api-exception';
import { CURSORS, Cursors, queryKey } from '../common/pagination/keyset';
import { PrismaService } from '../prisma/prisma.service';
import { conflict } from '../tenancy/tenants.service';
import { assertTenantWide, CoursesService, tenantOf } from './courses.service';

/*
 * Publishing, versions and archive (Slice 3.6; spec §6; D-022, D-140–D-142). Every change takes a row lock on the
 * course first (an UPDATE that touches it), so publishing, opening or discarding a draft and archiving one course
 * queue behind each other; version numbers are max + 1 under that lock, with the unique index as the backstop.
 * Published versions are frozen by the database (3.3/3.5 triggers); an archived course's versions and outline too
 * (3.6 trigger). Ids of another tenant or course are 404, never 403.
 */

type PublishInput = z.output<typeof PublishVersionBody>;
type LifecycleInput = z.output<typeof CourseLifecycleBody>;
type VersionListInput = z.output<typeof CourseVersionListQuery>;

/** English messages for the 422 field errors; the web shows its own wording from the codes. */
const ISSUE_MESSAGE: Record<CoursePublishIssue['code'], string> = {
  summary_required: 'Add a summary',
  category_required: 'Choose a category',
  objective_required: 'Add at least one objective',
  lesson_required: 'Add at least one lesson',
  empty_module: 'This module has no lessons',
  required_lesson_needed: 'Make at least one lesson required',
  lesson_text_missing: 'This lesson has no text',
  lesson_url_missing: 'This lesson has no web address',
  lesson_file_missing: 'This lesson has no file',
  lesson_file_processing: 'This lesson’s file is still being processed',
  lesson_file_failed: 'This lesson’s file could not be processed',
  quiz_not_available: 'Quizzes cannot be published yet',
};

const archivedError = () =>
  new ApiException(409, 'COURSE_ARCHIVED', 'An archived course cannot be changed');

@Injectable()
export class CoursePublishingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly courses: CoursesService,
    @Inject(CURSORS) private readonly cursors: Cursors,
  ) {}

  // ── Reads ─────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** D-140 for the course's draft: every problem, and the number publishing would give. Any course reader. */
  async check(ctx: RequestContext, courseId: string): Promise<PublishCheckView> {
    const tenantId = tenantOf(ctx);
    if (!readsCourses(ctx)) throw ApiException.notFound();
    return this.prisma.$transaction(async (tx) => {
      await this.findCourse(tx, tenantId, courseId);
      const draft = await tx.courseVersion.findFirst({
        where: { tenantId, courseId, status: 'draft' },
        select: { id: true, version: true },
      });
      if (!draft) throw new ApiException(409, 'NO_DRAFT', 'This course has no draft to publish');
      return {
        draftId: draft.id,
        version: draft.version,
        nextVersionNumber: await this.nextNumber(tx, tenantId, courseId),
        issues: await this.issues(tx, tenantId, draft.id),
      };
    });
  }

  /** Published versions, newest first (D-141). Any course reader. */
  async versions(
    ctx: RequestContext,
    courseId: string,
    input: VersionListInput,
  ): Promise<CourseVersionListPage> {
    const tenantId = tenantOf(ctx);
    if (!readsCourses(ctx)) throw ApiException.notFound();
    const key = queryKey(['course-versions', tenantId, courseId, input.limit]);
    const position = input.cursor ? this.cursors.decode(input.cursor, key, 'string') : null;
    const before = position ? Number.parseInt(position.value as string, 10) : null;
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      select: { currentPublishedVersionId: true },
    });
    if (!course) throw ApiException.notFound();
    const rows = await this.prisma.courseVersion.findMany({
      where: {
        tenantId,
        courseId,
        status: 'published',
        ...(before !== null && Number.isSafeInteger(before)
          ? { versionNumber: { lt: before } }
          : {}),
      },
      orderBy: { versionNumber: 'desc' },
      take: input.limit + 1,
      select: {
        id: true,
        versionNumber: true,
        title: true,
        publishedAt: true,
        publishedById: true,
        versionNote: true,
      },
    });
    const page = rows.slice(0, input.limit);
    // Publishers are users; their display names, never their e-mail addresses.
    const publisherIds = [...new Set(page.map((r) => r.publishedById).filter((id) => id !== null))];
    const publishers = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: publisherIds } },
          select: { id: true, displayName: true },
        })
      ).map((u) => [u.id, u.displayName]),
    );
    const last = page.at(-1);
    return {
      data: page.map((r) => {
        const name = r.publishedById ? publishers.get(r.publishedById) : undefined;
        return {
          id: r.id,
          versionNumber: r.versionNumber ?? 0,
          title: r.title,
          publishedAt: (r.publishedAt ?? new Date(0)).toISOString(),
          publishedBy: name ? { displayName: name } : null,
          note: r.versionNote,
          current: r.id === course.currentPublishedVersionId,
        };
      }),
      page: {
        limit: input.limit,
        nextCursor:
          rows.length > input.limit && last
            ? this.cursors.encode(String(last.versionNumber), last.id, key)
            : null,
      },
    };
  }

  // ── Changes ───────────────────────────────────────────────────────────────────────────────────────────────────────

  /** D-140/D-141: the draft becomes the next numbered, immutable version and the course's current one. */
  async publish(
    ctx: RequestContext,
    courseId: string,
    versionId: string,
    input: PublishInput,
  ): Promise<CourseAdminView> {
    const tenantId = tenantOf(ctx);
    await this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'course.publish');
      const course = await this.lockCourse(tx, tenantId, courseId);
      const target = await tx.courseVersion.findFirst({
        where: { id: versionId, tenantId, courseId },
        select: { id: true, status: true, version: true, title: true },
      });
      if (!target) throw ApiException.notFound();
      if (target.status !== 'draft') {
        throw new ApiException(409, 'VERSION_PUBLISHED', 'This version is already published');
      }
      if (course.status !== 'active') throw archivedError();
      if (target.version !== input.version) throw conflict();
      const issues = await this.issues(tx, tenantId, target.id);
      if (issues.length > 0) {
        throw ApiException.validation(
          issues.map((i) => ({ field: i.field, code: i.code, message: ISSUE_MESSAGE[i.code] })),
        );
      }
      const versionNumber = await this.nextNumber(tx, tenantId, courseId);
      const published = await tx.courseVersion.updateMany({
        where: { id: target.id, tenantId, status: 'draft', version: input.version },
        data: {
          status: 'published',
          versionNumber,
          publishedAt: new Date(),
          publishedById: ctx.userId,
          versionNote: input.note ?? null,
          updatedById: ctx.userId,
          version: { increment: 1 },
        },
      });
      if (published.count === 0) throw conflict();
      await tx.course.updateMany({
        where: { id: courseId, tenantId },
        data: { currentPublishedVersionId: target.id, title: target.title },
      });
      await this.audit.record(tx, {
        actorUserId: ctx.userId,
        tenantId,
        action: 'course.published',
        entityType: 'course',
        entityId: courseId,
        requestId: ctx.requestId,
        before: course.currentNumber === null ? {} : { versionNumber: course.currentNumber },
        // The note is free text: recorded as given, never by value.
        after: {
          versionId: target.id,
          versionNumber,
          ...(input.note ? { note: '[set]' } : {}),
        },
      });
    });
    return this.courses.get(ctx, courseId);
  }

  /** D-141 "Edit course": a new draft copied from the current published version (basics, tags, cover, outline). */
  async startDraft(ctx: RequestContext, courseId: string): Promise<CourseAdminView> {
    const tenantId = tenantOf(ctx);
    await this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'course.update');
      const course = await this.lockCourse(tx, tenantId, courseId);
      if (course.status !== 'active') throw archivedError();
      const existing = await tx.courseVersion.findFirst({
        where: { tenantId, courseId, status: 'draft' },
        select: { id: true },
      });
      if (existing) throw new ApiException(409, 'DRAFT_EXISTS', 'This course already has a draft');
      if (!course.currentPublishedVersionId) {
        throw new ApiException(409, 'NOT_PUBLISHED', 'This course has no published version');
      }
      const from = await tx.courseVersion.findFirstOrThrow({
        where: { id: course.currentPublishedVersionId, tenantId },
        select: {
          versionNumber: true,
          title: true,
          summary: true,
          description: true,
          categoryId: true,
          level: true,
          deliveryMode: true,
          language: true,
          durationMinutes: true,
          objectives: true,
          audience: true,
          prerequisites: true,
          visibility: true,
          coverAssetId: true,
          tags: { select: { tagId: true } },
          modules: {
            orderBy: { position: 'asc' },
            select: {
              position: true,
              title: true,
              lessons: {
                orderBy: { position: 'asc' },
                select: {
                  position: true,
                  title: true,
                  type: true,
                  required: true,
                  durationMinutes: true,
                  completionRule: true,
                  body: true,
                  url: true,
                  assetId: true,
                },
              },
            },
          },
        },
      });
      const { tags, modules, versionNumber, ...basics } = from;
      const draft = await tx.courseVersion.create({
        data: { ...basics, tenantId, courseId, createdById: ctx.userId, updatedById: ctx.userId },
        select: { id: true },
      });
      if (tags.length > 0) {
        await tx.courseVersionTag.createMany({
          data: tags.map((t) => ({ tenantId, courseVersionId: draft.id, tagId: t.tagId })),
        });
      }
      if (modules.length > 0) {
        const created = await tx.courseModule.createManyAndReturn({
          data: modules.map((m) => ({
            tenantId,
            courseVersionId: draft.id,
            position: m.position,
            title: m.title,
          })),
          select: { id: true, position: true },
        });
        const moduleAt = new Map(created.map((m) => [m.position, m.id]));
        const lessons = modules.flatMap((m) =>
          m.lessons.map((l) => ({
            ...l,
            tenantId,
            courseVersionId: draft.id,
            moduleId: moduleAt.get(m.position) as string,
          })),
        );
        if (lessons.length > 0) await tx.lesson.createMany({ data: lessons });
      }
      await this.audit.record(tx, {
        actorUserId: ctx.userId,
        tenantId,
        action: 'course.draft_created',
        entityType: 'course',
        entityId: courseId,
        requestId: ctx.requestId,
        after: { draftId: draft.id, fromVersionNumber: versionNumber },
      });
    });
    return this.courses.get(ctx, courseId);
  }

  /** D-141 "Discard changes": only when a published version exists; a never-published course is archived instead. */
  async discardDraft(
    ctx: RequestContext,
    courseId: string,
    version: number,
  ): Promise<CourseAdminView> {
    const tenantId = tenantOf(ctx);
    await this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'course.update');
      const course = await this.lockCourse(tx, tenantId, courseId);
      if (course.status !== 'active') throw archivedError();
      const draft = await tx.courseVersion.findFirst({
        where: { tenantId, courseId, status: 'draft' },
        select: { id: true, version: true },
      });
      if (!draft) throw new ApiException(409, 'NO_DRAFT', 'This course has no draft to discard');
      if (!course.currentPublishedVersionId) {
        throw new ApiException(
          409,
          'NEVER_PUBLISHED',
          'A course that was never published cannot lose its only draft; archive it instead',
        );
      }
      if (draft.version !== version) throw conflict();
      // Drafts are not learning evidence (D-137): the draft, its tags and its outline go.
      const removed = await tx.courseVersion.deleteMany({
        where: { id: draft.id, tenantId, status: 'draft', version },
      });
      if (removed.count === 0) throw conflict();
      const current = await tx.courseVersion.findFirstOrThrow({
        where: { id: course.currentPublishedVersionId, tenantId },
        select: { title: true },
      });
      // The listing title goes back to the published version's.
      await tx.course.updateMany({
        where: { id: courseId, tenantId },
        data: { title: current.title },
      });
      await this.audit.record(tx, {
        actorUserId: ctx.userId,
        tenantId,
        action: 'course.draft_discarded',
        entityType: 'course',
        entityId: courseId,
        requestId: ctx.requestId,
        before: { draftId: draft.id },
      });
    });
    return this.courses.get(ctx, courseId);
  }

  /** D-142: no new enrolments from now on (enforced by enrolment in Phase 4); history stays. */
  archive(ctx: RequestContext, courseId: string, input: LifecycleInput) {
    return this.lifecycle(ctx, courseId, input, 'archived');
  }

  /** D-142: back to active; nothing else changes. */
  restore(ctx: RequestContext, courseId: string, input: LifecycleInput) {
    return this.lifecycle(ctx, courseId, input, 'active');
  }

  private async lifecycle(
    ctx: RequestContext,
    courseId: string,
    input: LifecycleInput,
    to: 'active' | 'archived',
  ): Promise<CourseAdminView> {
    const tenantId = tenantOf(ctx);
    await this.prisma.$transaction(async (tx) => {
      await assertTenantWide(tx, ctx, tenantId, 'course.archive');
      const course = await this.lockCourse(tx, tenantId, courseId);
      if (course.status === to) {
        throw new ApiException(
          409,
          'INVALID_STATE',
          to === 'archived' ? 'This course is already archived' : 'This course is not archived',
        );
      }
      await tx.course.updateMany({
        where: { id: courseId, tenantId, status: course.status },
        data:
          to === 'archived'
            ? {
                status: 'archived',
                archivedAt: new Date(),
                archivedReason: input.reason,
                archivedById: ctx.userId,
              }
            : { status: 'active', archivedAt: null, archivedReason: null, archivedById: null },
      });
      await this.audit.record(tx, {
        actorUserId: ctx.userId,
        tenantId,
        action: to === 'archived' ? 'course.archived' : 'course.restored',
        entityType: 'course',
        entityId: courseId,
        requestId: ctx.requestId,
        reason: input.reason,
        before: { status: course.status },
        after: { status: to },
      });
    });
    return this.courses.get(ctx, courseId);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────

  private async findCourse(tx: Tx, tenantId: string, courseId: string) {
    const course = await tx.course.findFirst({
      where: { id: courseId, tenantId },
      select: { id: true },
    });
    if (!course) throw ApiException.notFound();
    return course;
  }

  /**
   * Locks the course row (an UPDATE that changes nothing visible but `updated_at`, which also moves the course up
   * "recently updated") and reads it. Another tenant's or unknown id → 404.
   */
  private async lockCourse(tx: Tx, tenantId: string, courseId: string) {
    const touched = await tx.course.updateMany({
      where: { id: courseId, tenantId },
      data: { updatedAt: new Date() },
    });
    if (touched.count === 0) throw ApiException.notFound();
    const course = await tx.course.findFirstOrThrow({
      where: { id: courseId, tenantId },
      select: {
        status: true,
        currentPublishedVersionId: true,
        currentPublishedVersion: { select: { versionNumber: true } },
      },
    });
    return { ...course, currentNumber: course.currentPublishedVersion?.versionNumber ?? null };
  }

  /** Version numbers never reuse a number (D-141): one above the highest ever published. */
  private async nextNumber(tx: Tx, tenantId: string, courseId: string) {
    const max = await tx.courseVersion.aggregate({
      where: { tenantId, courseId, status: 'published' },
      _max: { versionNumber: true },
    });
    return (max._max.versionNumber ?? 0) + 1;
  }

  /** D-140 on the stored draft (lesson text is checked for presence only, never loaded). */
  private async issues(tx: Tx, tenantId: string, versionId: string) {
    const version = await tx.courseVersion.findFirstOrThrow({
      where: { id: versionId, tenantId },
      select: {
        summary: true,
        categoryId: true,
        objectives: true,
        modules: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            lessons: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                type: true,
                required: true,
                url: true,
                asset: { select: { status: true } },
              },
            },
          },
        },
      },
    });
    const withBody = new Set(
      (
        await tx.lesson.findMany({
          where: { tenantId, courseVersionId: versionId, type: 'text', body: { not: null } },
          select: { id: true },
        })
      ).map((l) => l.id),
    );
    return coursePublishIssues({
      summary: version.summary,
      categoryId: version.categoryId,
      objectives: version.objectives,
      modules: version.modules.map((m) => ({
        id: m.id,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          type: l.type,
          required: l.required,
          hasBody: withBody.has(l.id),
          url: l.url,
          assetStatus: l.asset?.status ?? null,
        })),
      })),
    });
  }
}
