import {
  AssetView,
  type AssetKind,
  CategoryListPage,
  CategoryView,
  CourseAdminListPage,
  CourseAdminView,
  CourseVersionListPage,
  type CatalogItemListQuery,
  type CourseAdminListQuery,
  type CreateCourseBody,
  type UpdateCourseDraftBody,
} from '@vachelearn/contracts';
import { call, queryString } from './browser';

/*
 * Categories, tags and course drafts from the browser (Slice 3.3) through the same-origin `/api/v1` proxy. The tenant
 * is always the session's — no call names one; every change carries the CSRF token the caller read fresh, and edits
 * name the version they read. Categories and tags share one shape (`kind`).
 */

export type CatalogKind = 'category' | 'tag';
const PATH: Record<CatalogKind, string> = { category: '/categories', tag: '/tags' };
const id = (value: string) => encodeURIComponent(value);
const limitOf = (limit: unknown) => (limit === undefined ? undefined : Number(limit));
const item = (d: unknown) => CategoryView.parse(d);
const course = (d: unknown) => CourseAdminView.parse(d);

export const listCatalogItems = (kind: CatalogKind, query: CatalogItemListQuery) =>
  call(
    `${PATH[kind]}${queryString({ ...query, limit: limitOf(query.limit) })}`,
    { method: 'GET' },
    (d) => CategoryListPage.parse(d),
  );

export const createCatalogItem = (kind: CatalogKind, name: string, csrfToken: string) =>
  call(PATH[kind], { method: 'POST', body: { name }, csrfToken }, item);

export const renameCatalogItem = (
  kind: CatalogKind,
  itemId: string,
  version: number,
  name: string,
  csrfToken: string,
) =>
  call(
    `${PATH[kind]}/${id(itemId)}`,
    { method: 'PATCH', body: { version, name }, csrfToken },
    item,
  );

export const setCatalogItemArchived = (
  kind: CatalogKind,
  itemId: string,
  archived: boolean,
  reason: string,
  csrfToken: string,
) =>
  call(
    `${PATH[kind]}/${id(itemId)}/${archived ? 'archive' : 'reactivate'}`,
    { method: 'POST', body: { reason }, csrfToken },
    item,
  );

export const listAdminCourses = (query: CourseAdminListQuery) =>
  call(
    `/courses${queryString({ ...query, limit: limitOf(query.limit) })}`,
    { method: 'GET' },
    (d) => CourseAdminListPage.parse(d),
  );

export const createCourse = (body: CreateCourseBody, csrfToken: string) =>
  call('/courses', { method: 'POST', body, csrfToken }, course);

export const saveCourseDraft = (courseId: string, body: UpdateCourseDraftBody, csrfToken: string) =>
  call(`/courses/${id(courseId)}/draft`, { method: 'PATCH', body, csrfToken }, course);

// ── Publishing, versions, archive (Slice 3.6; D-140–D-142) ─────────────────────────────────────────────────────────

/** Publishes the draft (`versionId`) as the next version; the API re-checks D-140 and answers 422 with each problem. */
export const publishCourseVersion = (
  courseId: string,
  versionId: string,
  body: { version: number; note?: string | null },
  csrfToken: string,
) =>
  call(
    `/courses/${id(courseId)}/versions/${id(versionId)}/publish`,
    { method: 'POST', body, csrfToken },
    course,
  );

/** "Edit course": a new draft copied from the current published version (D-141). */
export const startCourseDraft = (courseId: string, csrfToken: string) =>
  call(`/courses/${id(courseId)}/draft`, { method: 'POST', body: {}, csrfToken }, course);

/** "Discard changes": only when a published version exists (D-141). */
export const discardCourseDraft = (courseId: string, version: number, csrfToken: string) =>
  call(
    `/courses/${id(courseId)}/draft${queryString({ version })}`,
    { method: 'DELETE', csrfToken },
    course,
  );

/** Archive or restore with a reason (D-142). */
export const setCourseArchived = (
  courseId: string,
  archived: boolean,
  reason: string,
  csrfToken: string,
) =>
  call(
    `/courses/${id(courseId)}/${archived ? 'archive' : 'restore'}`,
    { method: 'POST', body: { reason }, csrfToken },
    course,
  );

/** Older versions for the history ("Show older versions"). */
export const listCourseVersions = (courseId: string, cursor: string, limit = 25) =>
  call(
    `/courses/${id(courseId)}/versions${queryString({ cursor, limit })}`,
    { method: 'GET' },
    (d) => CourseVersionListPage.parse(d),
  );

/** Uploads one file (D-131); the API checks its type from the contents and the kind's size limit (D-132). */
export function uploadAsset(kind: AssetKind, file: File, csrfToken: string) {
  const form = new FormData();
  form.append('file', file, file.name);
  return call(`/assets${queryString({ kind })}`, { method: 'POST', body: form, csrfToken }, (d) =>
    AssetView.parse(d),
  );
}

/** Where an image asset is displayed from: the API checks access and redirects to a 5-minute link (D-133, D-135). */
export const assetContentUrl = (assetId: string) => `/api/v1/assets/${id(assetId)}/content`;
