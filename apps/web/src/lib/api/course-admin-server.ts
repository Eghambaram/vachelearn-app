import {
  CategoryListPage,
  CourseAdminListPage,
  CourseAdminView,
  CourseContentView,
  LessonDetailView,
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
