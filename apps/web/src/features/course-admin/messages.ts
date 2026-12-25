import { authErrorMessage } from '@/features/auth/messages';
import type { ApiResult } from '@/lib/api/client';
import type { CatalogKind } from '@/lib/api/course-admin';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

type Failure = Extract<ApiResult<unknown>, { ok: false }>;

/** Our sentences for refused category and tag changes (Slice 3.3). Never the server's text. */
export function catalogErrorMessage(kind: CatalogKind) {
  const k = t.catalogAdmin.kinds[kind];
  const e = t.catalogAdmin.errors;
  return (result: Failure): string => {
    const field = result.error.fieldErrors?.[0];
    if (field?.field === 'name' && field.code === 'taken') return k.nameTaken;
    if (field?.field === 'name') return k.nameInvalid;
    switch (result.error.code) {
      case 'CONFLICT':
        return e.conflict;
      case 'INVALID_STATE':
        return e.invalidState;
      case 'SUPPORT_READ_ONLY':
        return e.supportReadOnly;
      case 'NOT_FOUND':
        return k.notFound;
      case 'FORBIDDEN':
        return e.forbidden;
    }
    if (result.status === 422) return e.invalid;
    return result.status === 404 ? k.notFound : authErrorMessage(result);
  };
}

/** Our sentences for a refused cover upload (Slice 3.4, D-132). */
export function coverUploadMessage(result: Failure): string {
  const e = t.courseAdmin.errors;
  const field = result.error.fieldErrors?.[0];
  if (field?.field === 'file') {
    if (field.code === 'type_not_allowed') return e.coverType;
    if (field.code === 'too_large') return e.coverTooLarge;
    if (field.code === 'empty') return e.coverEmpty;
    return e.coverFailed;
  }
  if (result.error.code === 'SUPPORT_READ_ONLY') return e.supportReadOnly;
  if (result.error.code === 'FORBIDDEN') return e.forbidden;
  return result.status === 422 ? e.coverFailed : authErrorMessage(result);
}

/** Our sentences for refused course changes (Slice 3.3). Conflicts are shown by the editor itself. */
export function courseErrorMessage(result: Failure): string {
  const e = t.courseAdmin.errors;
  const field = result.error.fieldErrors?.[0];
  if (field?.field === 'title') return e.titleInvalid;
  if (field?.field === 'categoryId') {
    return field.code === 'archived' ? e.categoryArchived : e.categoryUnavailable;
  }
  if (field?.field === 'tagIds')
    return field.code === 'archived' ? e.tagsArchived : e.tagsUnavailable;
  if (field?.field === 'durationMinutes') return e.durationInvalid;
  if (field?.field?.startsWith('objectives')) return e.objectivesInvalid;
  if (field?.field === 'coverAssetId') return e.coverUnavailable;
  switch (result.error.code) {
    case 'CONFLICT':
      return t.courseAdmin.conflictBody;
    case 'COURSE_ARCHIVED':
      return e.archived;
    case 'NO_DRAFT':
      return e.noDraft;
    case 'SUPPORT_READ_ONLY':
      return e.supportReadOnly;
    case 'NOT_FOUND':
      return e.notFound;
    case 'FORBIDDEN':
      return e.forbidden;
  }
  if (result.status === 422) return e.invalid;
  return result.status === 404 ? e.notFound : authErrorMessage(result);
}

/** Our sentences for refused outline changes (Slice 3.5b). Conflicts (409 `CONFLICT`) are shown by the editor itself. */
export function contentErrorMessage(result: Failure): string {
  const e = t.courseContent.errors;
  const field = result.error.fieldErrors?.[0];
  if (field?.field === 'title') return e.titleInvalid;
  if (field?.field === 'durationMinutes') return e.durationInvalid;
  if (field?.field === 'body') return e.bodyInvalid;
  if (field?.field === 'url') return e.urlInvalid;
  if (field?.field === 'assetId') {
    if (field.code === 'wrong_kind') return e.fileWrongKind;
    if (field.code === 'failed') return e.fileProcessingFailed;
    if (field.code === 'archived') return t.contentLibrary.errors.archivedFile;
    return e.fileUnavailable;
  }
  switch (result.error.code) {
    case 'CONTENT_LIMIT':
      return e.limit;
    case 'COURSE_ARCHIVED':
      return e.archived;
    case 'NO_DRAFT':
      return e.noDraft;
    case 'SUPPORT_READ_ONLY':
      return e.supportReadOnly;
    case 'NOT_FOUND':
      return e.gone;
    case 'FORBIDDEN':
      return e.forbidden;
  }
  if (result.status === 422) return e.invalid;
  return result.status === 404 ? e.gone : authErrorMessage(result);
}

/** Our sentences for a refused lesson file upload (Slice 3.5b, D-132). */
export function lessonFileMessage(kind: 'video' | 'document') {
  const e = t.courseContent.errors;
  return (result: Failure): string => {
    const field = result.error.fieldErrors?.[0];
    if (field?.field === 'file') {
      if (field.code === 'type_not_allowed') return e.fileType(kind);
      if (field.code === 'too_large') return e.fileTooLarge(kind);
      if (field.code === 'empty') return e.fileEmpty;
      return e.fileFailed;
    }
    if (result.error.code === 'SUPPORT_READ_ONLY') return e.supportReadOnly;
    if (result.error.code === 'FORBIDDEN') return e.forbidden;
    return result.status === 422 ? e.fileFailed : authErrorMessage(result);
  };
}

/**
 * Our sentences for refused publishing, draft and archive actions (Slice 3.6b, D-140–D-142). The page re-renders
 * from the API afterwards, so each message says the page now shows the latest state.
 */
export function publishingErrorMessage(result: Failure): string {
  const e = t.coursePublishing.errors;
  // A 422 with D-140 codes: the draft changed after the list was read.
  if (result.status === 422 && result.error.fieldErrors?.some((f) => f.field !== 'note')) {
    return e.issues;
  }
  switch (result.error.code) {
    case 'VERSION_PUBLISHED':
      return e.versionPublished;
    case 'DRAFT_EXISTS':
      return e.draftExists;
    case 'NEVER_PUBLISHED':
      return e.neverPublished;
    case 'INVALID_STATE':
      return e.invalidState;
    case 'CONFLICT':
      return e.conflict;
  }
  return courseErrorMessage(result);
}

/** A publishing refusal that changes what the page shows: the page reloads with `?refused=` and says why (3.6b). */
export type PublishingRefusal =
  | 'issues'
  | 'version-published'
  | 'draft-exists'
  | 'never-published'
  | 'invalid-state'
  | 'conflict'
  | 'archived';

const REFUSALS: Record<string, PublishingRefusal> = {
  VERSION_PUBLISHED: 'version-published',
  DRAFT_EXISTS: 'draft-exists',
  NEVER_PUBLISHED: 'never-published',
  INVALID_STATE: 'invalid-state',
  CONFLICT: 'conflict',
  COURSE_ARCHIVED: 'archived',
};

/** Null for refusals the page state does not explain (permission, support read-only, network): shown in place. */
export function publishingRefusal(result: Failure): PublishingRefusal | null {
  if (result.status === 422 && result.error.fieldErrors?.some((f) => f.field !== 'note')) {
    return 'issues';
  }
  return REFUSALS[result.error.code] ?? null;
}

const refusalText = (key: string): string | null => {
  const e = t.coursePublishing.errors;
  const byKey: Record<PublishingRefusal, string> = {
    issues: e.issues,
    'version-published': e.versionPublished,
    'draft-exists': e.draftExists,
    'never-published': e.neverPublished,
    'invalid-state': e.invalidState,
    conflict: e.conflict,
    archived: t.courseAdmin.errors.archived,
  };
  return (byKey as Record<string, string>)[key] ?? null;
};

/** Adds `name=value` to a course page address that may already carry a query (e.g. the preview's `?lesson=`). */
export function withParam(path: string, name: string, value: string) {
  return `${path}${path.includes('?') ? '&' : '?'}${name}=${encodeURIComponent(value)}`;
}

type NoticeCourse = {
  status: 'draft' | 'published' | 'archived';
  publishedVersion: number | null;
  draft: unknown;
};

/**
 * The message a course page shows on arrival from `?notice=` (a publishing action's result) or `?refused=`. A notice
 * is shown only while it is still true of the course, so a reload, the back button or a shared link never shows a
 * stale success (UX review 3.6b).
 */
export function courseArrivalNotice(
  params: { notice?: string | string[]; refused?: string | string[] },
  course: NoticeCourse,
): { message: string; tone: 'success' | 'danger' } | null {
  const p = t.coursePublishing;
  const refused = typeof params.refused === 'string' ? refusalText(params.refused) : null;
  if (refused) return { message: refused, tone: 'danger' };
  const archived = course.status === 'archived';
  const n = course.publishedVersion;
  const success = (message: string) => ({ message, tone: 'success' as const });
  switch (typeof params.notice === 'string' ? params.notice : undefined) {
    case 'published':
      return !archived && n !== null && !course.draft ? success(p.published(n)) : null;
    case 'discarded':
      return !archived && n !== null && !course.draft ? success(p.discarded(n)) : null;
    case 'archived':
      return archived ? success(p.archived) : null;
    case 'restored':
      return archived ? null : success(p.restored);
    case 'draft-started':
      return !archived && course.draft ? success(p.draftStarted) : null;
    default:
      return null;
  }
}

/** Our sentences for refused Content library changes (Slice 3.9b, D-158). Never the server's text. */
export function libraryErrorMessage(result: Failure): string {
  const e = t.contentLibrary.errors;
  const field = result.error.fieldErrors?.[0]?.field;
  if (field === 'title') return e.title;
  if (field === 'description') return e.description;
  if (field === 'durationMinutes') return e.duration;
  if (field === 'language') return e.language;
  switch (result.error.code) {
    case 'CONFLICT':
      return e.conflict;
    case 'INVALID_STATE':
      return e.state;
    case 'SUPPORT_READ_ONLY':
      return e.supportReadOnly;
    case 'FORBIDDEN':
      return e.forbidden;
    case 'NOT_FOUND':
      return e.gone;
  }
  if (result.status === 422) return e.invalid;
  return result.status === 404 ? e.gone : authErrorMessage(result);
}
