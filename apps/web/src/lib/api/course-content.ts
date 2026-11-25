import {
  CourseContentView,
  LessonDetailView,
  type CreateLessonBody,
  type LessonType,
  type UpdateLessonBody,
} from '@vachelearn/contracts';
import { call, queryString } from './browser';

/*
 * A course draft's outline from the browser (Slice 3.5b; D-136, D-137, D-139) through the same-origin `/api/v1` proxy.
 * Every change names the draft `version` it read and answers with the whole outline and the new token, so the editor
 * shows the API's state, never a local guess. The tenant is always the session's; each change carries a fresh CSRF
 * token.
 */

const id = (value: string) => encodeURIComponent(value);
const base = (courseId: string) => `/courses/${id(courseId)}/draft`;
const outline = (d: unknown) => CourseContentView.parse(d);

export const readCourseContent = (courseId: string) =>
  call(`${base(courseId)}/content`, { method: 'GET' }, outline);

export const readLesson = (courseId: string, lessonId: string) =>
  call(`${base(courseId)}/lessons/${id(lessonId)}`, { method: 'GET' }, (d) =>
    LessonDetailView.parse(d),
  );

export const addModule = (courseId: string, version: number, title: string, csrfToken: string) =>
  call(
    `${base(courseId)}/modules`,
    { method: 'POST', body: { version, title }, csrfToken },
    outline,
  );

export const renameModule = (
  courseId: string,
  moduleId: string,
  version: number,
  title: string,
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/modules/${id(moduleId)}`,
    { method: 'PATCH', body: { version, title }, csrfToken },
    outline,
  );

export const deleteModule = (
  courseId: string,
  moduleId: string,
  version: number,
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/modules/${id(moduleId)}${queryString({ version })}`,
    { method: 'DELETE', csrfToken },
    outline,
  );

/** The complete new order of the modules. */
export const reorderModules = (
  courseId: string,
  version: number,
  ids: readonly string[],
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/modules/order`,
    { method: 'PUT', body: { version, ids }, csrfToken },
    outline,
  );

/** The complete new order of one module's lessons. */
export const reorderLessons = (
  courseId: string,
  moduleId: string,
  version: number,
  ids: readonly string[],
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/modules/${id(moduleId)}/lessons/order`,
    { method: 'PUT', body: { version, ids }, csrfToken },
    outline,
  );

export const addLesson = (
  courseId: string,
  moduleId: string,
  body: { version: number; title: string; type: LessonType } & Omit<
    CreateLessonBody,
    'version' | 'title' | 'type'
  >,
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/modules/${id(moduleId)}/lessons`,
    { method: 'POST', body, csrfToken },
    outline,
  );

export const updateLesson = (
  courseId: string,
  lessonId: string,
  body: UpdateLessonBody,
  csrfToken: string,
) =>
  call(`${base(courseId)}/lessons/${id(lessonId)}`, { method: 'PATCH', body, csrfToken }, outline);

/** Moves a lesson to a 0-based position in a module of the same draft (its own or another). */
export const moveLesson = (
  courseId: string,
  lessonId: string,
  body: { version: number; moduleId: string; position: number },
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/lessons/${id(lessonId)}/move`,
    { method: 'POST', body, csrfToken },
    outline,
  );

export const deleteLesson = (
  courseId: string,
  lessonId: string,
  version: number,
  csrfToken: string,
) =>
  call(
    `${base(courseId)}/lessons/${id(lessonId)}${queryString({ version })}`,
    { method: 'DELETE', csrfToken },
    outline,
  );
