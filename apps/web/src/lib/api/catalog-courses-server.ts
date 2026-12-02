import {
  CatalogCourseDetail,
  CatalogCoursePage,
  CatalogFilterOptions,
} from '@vachelearn/contracts';
import { queryString } from './browser';
import { serverRead } from './server';

/*
 * First render of the catalog screens (Slice 3.7b): reads on the server with the browser's session cookie. The API
 * decides tenant and visibility (D-143); these functions only ask.
 */

export const readCatalogCourses = (query: Record<string, string | number | undefined> = {}) =>
  serverRead(`/catalog/courses${queryString(query)}`, (d) => CatalogCoursePage.parse(d));

export const readCatalogCourse = (courseId: string) =>
  serverRead(`/catalog/courses/${encodeURIComponent(courseId)}`, (d) =>
    CatalogCourseDetail.parse(d),
  );

export const readCatalogFilters = () =>
  serverRead('/catalog/courses/filters', (d) => CatalogFilterOptions.parse(d));
