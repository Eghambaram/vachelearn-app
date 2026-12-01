import {
  CategoryListPage,
  CourseAdminListPage,
  CourseAdminView,
  CourseContentView,
  CourseVersionListPage,
  LessonDetailView,
  PublishCheckView,
} from '@vachelearn/contracts';
import { queryString } from './browser';
import type { CatalogKind } from './course-admin';
import { serverRead } from './server';

/*
 * First render of the course and catalog screens (Slice 3.3): reads on the server with the browser's session cookie.
 * The API decides tenant and permissions (D-127); these functions only ask.
 */

const PATH: Record<CatalogKind, string> = { category: '/categories', tag: '/tags' };

export const readCatalogItems = (
  kind: CatalogKind,
  query: Record<string, string | undefined> = {},
) => serverRead(`${PATH[kind]}${queryString(query)}`, (d) => CategoryListPage.parse(d));

export const readAdminCourses = (query: Record<string, string | undefined> = {}) =>
  serverRead(`/courses${queryString(query)}`, (d) => CourseAdminListPage.parse(d));

export const readAdminCourse = (courseId: string) =>
  serverRead(`/courses/${encodeURIComponent(courseId)}`, (d) => CourseAdminView.parse(d));

/** The draft's outline (Slice 3.5b): every course reader may read it; `canEdit` says whether changes are allowed. */
export const readCourseContent = (courseId: string) =>
  serverRead(`/courses/${encodeURIComponent(courseId)}/draft/content`, (d) =>
    CourseContentView.parse(d),
  );

/** One lesson with its text (Slice 3.5c preview): every course reader may read it (D-137). */
export const readLessonDetail = (courseId: string, lessonId: string) =>
  serverRead(
    `/courses/${encodeURIComponent(courseId)}/draft/lessons/${encodeURIComponent(lessonId)}`,
    (d) => LessonDetailView.parse(d),
  );

/** The draft's publishing problems (D-140) and the number it would get; 409 `NO_DRAFT` without a draft (3.6). */
export const readPublishCheck = (courseId: string) =>
  serverRead(`/courses/${encodeURIComponent(courseId)}/publish-check`, (d) =>
    PublishCheckView.parse(d),
  );

/** Published versions, newest first (D-141). */
export const readCourseVersions = (courseId: string) =>
  serverRead(`/courses/${encodeURIComponent(courseId)}/versions?limit=25`, (d) =>
    CourseVersionListPage.parse(d),
  );
