import { CatalogCoursePage, type CatalogCourseQuery } from '@vachelearn/contracts';
import { call, queryString } from './browser';

/*
 * The tenant course catalog from the browser (Slice 3.7b; D-143–D-145) through the same-origin `/api/v1` proxy. The
 * tenant is the session's; no call names one. The demo catalog (D-110) stays in `catalog.ts`.
 */

const id = (value: string) => encodeURIComponent(value);

/** The catalog query as the page keeps it: every value a string (from the address bar), the limit a number. */
export type CatalogQuery = Omit<CatalogCourseQuery, 'limit'> & { limit?: number };

export const listCatalogCourses = (query: CatalogQuery) =>
  call(`/catalog/courses${queryString(query)}`, { method: 'GET' }, (d) =>
    CatalogCoursePage.parse(d),
  );

/** The cover, through a redirect to a short-lived signed link (D-145); every load is authorized again. */
export const catalogCoverUrl = (courseId: string) =>
  `/api/v1/catalog/courses/${id(courseId)}/cover`;
