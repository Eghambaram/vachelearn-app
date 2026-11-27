import { z } from 'zod';
import { AssetStatus } from './assets';
import { Cursor, IsoInstant, ListLimit, cursorPage } from './common';
import { PlainLabel, RowVersion } from './course-admin';
import { LessonType } from './course-draft';
import { LifecycleBody } from './tenancy';

/*
 * Publishing, versions and archive (Slice 3.6; spec §6; D-022, D-140–D-142). A Tenant Admin (`course.publish`)
 * publishes the course's draft as the next numbered, immutable version; there is no review step (D-022). After that
 * there is no draft until someone chooses "Edit course" (`POST /courses/:id/draft`), which copies the current version.
 * `course.archive` archives and restores a course with a reason. The publish rule below is the one the server runs;
 * the web shows the same list.
 */

/** D-140: what keeps a draft from being published. One code per problem; lesson problems name the lesson. */
export const CoursePublishIssueCode = z.enum([
  'summary_required',
  'category_required',
  'objective_required',
  'lesson_required',
  'empty_module',
  'required_lesson_needed',
  'lesson_text_missing',
  'lesson_url_missing',
  'lesson_file_missing',
  'lesson_file_processing',
  'lesson_file_failed',
  'quiz_not_available',
]);
export type CoursePublishIssueCode = z.infer<typeof CoursePublishIssueCode>;

export const CoursePublishIssue = z.object({
  code: CoursePublishIssueCode,
  /**
   * Where the problem is, also used as the 422 field name: `summary`, `categoryId`, `objectives`, `modules`,
   * `modules.<moduleId>` or `lessons.<lessonId>`.
   */
  field: z.string(),
  moduleId: z.uuid().optional(),
  lessonId: z.uuid().optional(),
});
export type CoursePublishIssue = z.infer<typeof CoursePublishIssue>;

/** What the rule needs to know about a draft: basics, and each lesson's content state (never its text). */
export type PublishCheckInput = {
  summary: string | null;
  categoryId: string | null;
  objectives: readonly string[];
  modules: readonly {
    id: string;
    lessons: readonly {
      id: string;
      type: LessonType;
      required: boolean;
      hasBody: boolean;
      url: string | null;
      assetStatus: AssetStatus | null;
    }[];
  }[];
};

/** D-140, in the order the checklist shows them: basics first, then the outline, then each lesson in course order. */
export function coursePublishIssues(draft: PublishCheckInput): CoursePublishIssue[] {
  const issues: CoursePublishIssue[] = [];
  if (!draft.summary?.trim()) issues.push({ code: 'summary_required', field: 'summary' });
  if (!draft.categoryId) issues.push({ code: 'category_required', field: 'categoryId' });
  if (!draft.objectives.some((o) => o.trim())) {
    issues.push({ code: 'objective_required', field: 'objectives' });
  }
  const lessons = draft.modules.flatMap((m) => m.lessons);
  if (lessons.length === 0) issues.push({ code: 'lesson_required', field: 'modules' });
  for (const m of draft.modules) {
    if (m.lessons.length === 0) {
      issues.push({ code: 'empty_module', field: `modules.${m.id}`, moduleId: m.id });
    }
  }
  if (lessons.length > 0 && !lessons.some((l) => l.required)) {
    issues.push({ code: 'required_lesson_needed', field: 'modules' });
  }
  for (const m of draft.modules) {
    for (const l of m.lessons) {
      const code = lessonIssue(l);
      if (code) issues.push({ code, field: `lessons.${l.id}`, moduleId: m.id, lessonId: l.id });
    }
  }
  return issues;
}

function lessonIssue(l: PublishCheckInput['modules'][number]['lessons'][number]) {
  switch (l.type) {
    case 'text':
      return l.hasBody ? null : 'lesson_text_missing';
    case 'link':
      return l.url ? null : 'lesson_url_missing';
    case 'video':
    case 'document':
      if (!l.assetStatus) return 'lesson_file_missing';
      if (l.assetStatus === 'processing') return 'lesson_file_processing';
      if (l.assetStatus === 'failed') return 'lesson_file_failed';
      return null;
    case 'assessment':
      // Connected to an assessment in Phase 4.4 (D-136); until then a quiz lesson cannot be published.
      return 'quiz_not_available';
  }
}

/** `GET /courses/:id/publish-check`: the draft's problems (empty → it can be published) and the number it would get. */
export const PublishCheckView = z.object({
  /** The draft to name in the publish call. */
  draftId: z.uuid(),
  version: RowVersion,
  nextVersionNumber: z.number().int().positive(),
  issues: z.array(CoursePublishIssue),
});
export type PublishCheckView = z.infer<typeof PublishCheckView>;

/** D-141: "What changed", frozen with the version; optional. */
export const VersionNote = PlainLabel(1, 500, { joiners: true }).nullable();

/** `POST /courses/:id/versions/:versionId/publish`: the draft's token (stale → 409) and an optional note. */
export const PublishVersionBody = z.strictObject({
  version: RowVersion,
  note: VersionNote.optional(),
});
export type PublishVersionBody = z.input<typeof PublishVersionBody>;

/** `DELETE /courses/:id/draft?version=N`: discard the draft (only when a published version exists, D-141). */
export const DiscardDraftQuery = z.strictObject({ version: z.coerce.number().int().min(1) });
export type DiscardDraftQuery = z.input<typeof DiscardDraftQuery>;

/** `POST /courses/:id/archive` and `/restore`: the reason is recorded (D-142). */
export const CourseLifecycleBody = LifecycleBody;
export type CourseLifecycleBody = z.input<typeof CourseLifecycleBody>;

/** One published version in the history (newest first). */
export const CourseVersionSummary = z.object({
  id: z.uuid(),
  versionNumber: z.number().int().positive(),
  title: z.string(),
  publishedAt: IsoInstant,
  /** Null only if the publisher's account no longer exists. */
  publishedBy: z.object({ displayName: z.string() }).nullable(),
  note: z.string().nullable(),
  /** The version learners get from now on. */
  current: z.boolean(),
});
export type CourseVersionSummary = z.infer<typeof CourseVersionSummary>;

export const CourseVersionListQuery = z.strictObject({
  cursor: Cursor.optional(),
  limit: ListLimit,
});
export type CourseVersionListQuery = z.input<typeof CourseVersionListQuery>;
export const CourseVersionListPage = cursorPage(CourseVersionSummary);
export type CourseVersionListPage = z.infer<typeof CourseVersionListPage>;
